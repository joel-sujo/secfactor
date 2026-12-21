package com.secfactor.app.data

import android.content.Context
import com.google.firebase.FirebaseApp
import com.google.firebase.FirebaseOptions
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.ListenerRegistration
import com.google.firebase.firestore.Query
import com.secfactor.app.R
import kotlinx.coroutines.tasks.await
import java.security.SecureRandom

class SecfactorRepository(private val context: Context) {
    private val app: FirebaseApp = initFirebaseApp(context)
    val auth: FirebaseAuth = FirebaseAuth.getInstance(app)
    val db: FirebaseFirestore = FirebaseFirestore.getInstance(
        app,
        context.getString(R.string.firebase_firestore_database_id)
    )

    private val random = SecureRandom()

    private fun initFirebaseApp(ctx: Context): FirebaseApp {
        FirebaseApp.getApps(ctx).firstOrNull()?.let { return it }
        val options = FirebaseOptions.Builder()
            .setProjectId(ctx.getString(R.string.firebase_project_id))
            .setApiKey(ctx.getString(R.string.firebase_api_key))
            .setApplicationId(ctx.getString(R.string.firebase_app_id))
            .setStorageBucket(ctx.getString(R.string.firebase_storage_bucket))
            .setGcmSenderId(ctx.getString(R.string.firebase_messaging_sender_id))
            .build()
        return FirebaseApp.initializeApp(ctx, options)
    }

    private fun generateDocId(prefix: String): String {
        val bytes = ByteArray(12).also { random.nextBytes(it) }
        return "${prefix}_" + bytes.joinToString("") { "%02x".format(it) }
    }

    suspend fun ensureProfileAndSession(user: FirebaseUser, freshLogin: Boolean): Pair<UserProfile, String> {
        val uid = user.uid
        val ref = db.collection("users").document(uid)
        val snap = ref.get().await()
        val email = (user.email ?: "").trim().take(FieldLimits.EMAIL_MAX)
        val displayName = (user.displayName?.trim()?.ifEmpty { null }
            ?: email.substringBefore('@').ifEmpty { "Account User" }).take(FieldLimits.DISPLAY_NAME_MAX)
        val photoURL = (user.photoUrl?.toString() ?: "").trim().take(FieldLimits.PHOTO_URL_MAX)

        val profile: UserProfile
        if (!snap.exists()) {
            ref.set(
                mapOf(
                    "uid" to uid,
                    "email" to email,
                    "displayName" to displayName,
                    "photoURL" to photoURL,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            profile = UserProfile(uid, email, displayName, photoURL)
        } else {
            val pinHash = snap.getString("secondaryPinHash") ?: ""
            val pinSalt = snap.getString("secondaryPinSalt") ?: ""
            val totpSecret = snap.getString("secondaryTotpSecret") ?: ""
            val totpEnabled = snap.getBoolean("secondaryTotpEnabled") == true && totpSecret.isNotEmpty()
            val autoLock = sanitizeAutoLockSeconds((snap.getLong("autoLockSeconds") ?: 0L).toInt())
            if (snap.getString("displayName") != displayName ||
                snap.getString("photoURL") != photoURL ||
                snap.getString("email") != email
            ) {
                ref.update(
                    mapOf(
                        "email" to email,
                        "displayName" to displayName,
                        "photoURL" to photoURL,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
            profile = UserProfile(uid, email, displayName, photoURL, pinHash, pinSalt, totpSecret, totpEnabled, autoLock)
        }

        // Bind unique login session to device UA, timezone, and language
        val live = SessionBindingHelper.captureBinding()
        val lastSignInMs = user.metadata?.lastSignInTimestamp ?: 0L
        val stored = if (freshLogin) null else SessionBindingHelper.getSessionRecord(context, uid)
        var activeSessionId = ""

        if (stored != null && stored.second == lastSignInMs) {
            val sRef = ref.collection("sessions").document(stored.first)
            val sSnap = sRef.get().await()
            if (sSnap.exists()) {
                val status = sSnap.getString("status") ?: "revoked"
                val storedSess = UserSession(
                    id = sSnap.id,
                    userId = sSnap.getString("userId") ?: uid,
                    sessionId = sSnap.getString("sessionId") ?: sSnap.id,
                    userAgent = sSnap.getString("userAgent") ?: "",
                    timezone = sSnap.getString("timezone") ?: "",
                    language = sSnap.getString("language") ?: "",
                    bindingHash = sSnap.getString("bindingHash") ?: "",
                    deviceLabel = sSnap.getString("deviceLabel") ?: "",
                    status = status,
                    flagReason = sSnap.getString("flagReason") ?: ""
                )
                if (status != "active") {
                    SessionBindingHelper.clearSessionRecord(context, uid)
                    SessionBindingHelper.clearUnlockToken(context, uid)
                    auth.signOut()
                    throw IllegalStateException(
                        if (status == "flagged") "Your session was flagged and logged out: ${storedSess.flagReason}"
                        else "This session has been revoked. Please sign in again."
                    )
                }
                val mismatch = SessionBindingHelper.detectMismatch(storedSess, live)
                if (mismatch != null) {
                    runCatching {
                        sRef.update(
                            mapOf(
                                "status" to "flagged",
                                "flagReason" to mismatch,
                                "updatedAt" to FieldValue.serverTimestamp()
                            )
                        ).await()
                    }
                    SessionBindingHelper.clearSessionRecord(context, uid)
                    SessionBindingHelper.clearUnlockToken(context, uid)
                    auth.signOut()
                    throw IllegalStateException("Session flagged and logged out. $mismatch.")
                }
                activeSessionId = stored.first
                sRef.update(
                    mapOf(
                        "lastSeenAt" to FieldValue.serverTimestamp(),
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }
        }

        if (activeSessionId.isEmpty()) {
            activeSessionId = SessionBindingHelper.generateSessionId()
            ref.collection("sessions").document(activeSessionId).set(
                mapOf(
                    "userId" to uid,
                    "sessionId" to activeSessionId,
                    "userAgent" to live.userAgent,
                    "timezone" to live.timezone,
                    "language" to live.language,
                    "bindingHash" to live.bindingHash,
                    "deviceLabel" to live.deviceLabel,
                    "status" to "active",
                    "flagReason" to "",
                    "createdAt" to FieldValue.serverTimestamp(),
                    "lastSeenAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            SessionBindingHelper.saveSessionRecord(context, uid, activeSessionId, lastSignInMs)
        }

        return profile to activeSessionId
    }

    fun observeAccounts(uid: String, onUpdate: (List<TotpAccount>) -> Unit, onError: (String) -> Unit): ListenerRegistration =
        db.collection("users").document(uid).collection("accounts")
            .whereEqualTo("userId", uid)
            .limit(200)
            .addSnapshotListener { snap, err ->
                if (err != null) { onError(err.message ?: "Failed to load 2FA accounts"); return@addSnapshotListener }
                val list = snap?.documents.orEmpty().map { d ->
                    TotpAccount(
                        id = d.id,
                        userId = d.getString("userId") ?: uid,
                        issuer = d.getString("issuer") ?: "",
                        accountName = d.getString("accountName") ?: "",
                        secret = d.getString("secret") ?: "",
                        algorithm = d.getString("algorithm") ?: "SHA-1",
                        digits = (d.getLong("digits") ?: 6L).toInt(),
                        period = (d.getLong("period") ?: 30L).toInt(),
                        category = d.getString("category") ?: "General",
                        notes = d.getString("notes") ?: "",
                        accentColor = d.getString("accentColor") ?: "#06b6d4",
                        pinned = d.getBoolean("pinned") == true,
                        createdAt = d.getTimestamp("createdAt"),
                        updatedAt = d.getTimestamp("updatedAt")
                    )
                }.sortedWith(compareByDescending<TotpAccount> { it.pinned }.thenBy { it.issuer.lowercase() })
                onUpdate(list)
            }

    fun observePasswords(uid: String, onUpdate: (List<PasswordEntry>) -> Unit, onError: (String) -> Unit): ListenerRegistration =
        db.collection("users").document(uid).collection("passwords")
            .whereEqualTo("userId", uid)
            .limit(300)
            .addSnapshotListener { snap, err ->
                if (err != null) { onError(err.message ?: "Failed to load passwords"); return@addSnapshotListener }
                val list = snap?.documents.orEmpty().map { d ->
                    PasswordEntry(
                        id = d.id,
                        userId = d.getString("userId") ?: uid,
                        title = d.getString("title") ?: "",
                        username = d.getString("username") ?: "",
                        password = d.getString("password") ?: "",
                        website = d.getString("website") ?: "",
                        category = d.getString("category") ?: "General",
                        notes = d.getString("notes") ?: "",
                        accentColor = d.getString("accentColor") ?: "#0ea5e9",
                        pinned = d.getBoolean("pinned") == true,
                        createdAt = d.getTimestamp("createdAt"),
                        updatedAt = d.getTimestamp("updatedAt")
                    )
                }.sortedWith(compareByDescending<PasswordEntry> { it.pinned }.thenBy { it.title.lowercase() })
                onUpdate(list)
            }

    fun observeSessions(uid: String, onUpdate: (List<UserSession>) -> Unit): ListenerRegistration =
        db.collection("users").document(uid).collection("sessions")
            .whereEqualTo("userId", uid)
            .orderBy("lastSeenAt", Query.Direction.DESCENDING)
            .limit(50)
            .addSnapshotListener { snap, err ->
                if (err != null) return@addSnapshotListener
                val list = snap?.documents.orEmpty().map { d ->
                    UserSession(
                        id = d.id,
                        userId = d.getString("userId") ?: uid,
                        sessionId = d.getString("sessionId") ?: d.id,
                        userAgent = d.getString("userAgent") ?: "",
                        timezone = d.getString("timezone") ?: "",
                        language = d.getString("language") ?: "",
                        bindingHash = d.getString("bindingHash") ?: "",
                        deviceLabel = d.getString("deviceLabel") ?: "Android Device",
                        status = d.getString("status") ?: "active",
                        flagReason = d.getString("flagReason") ?: "",
                        createdAt = d.getTimestamp("createdAt"),
                        lastSeenAt = d.getTimestamp("lastSeenAt"),
                        updatedAt = d.getTimestamp("updatedAt")
                    )
                }
                onUpdate(list)
            }

    fun observeCurrentSession(uid: String, sessionId: String, onTerminated: (String) -> Unit): ListenerRegistration =
        db.collection("users").document(uid).collection("sessions").document(sessionId)
            .addSnapshotListener { snap, _ ->
                if (snap == null || !snap.exists()) {
                    onTerminated("Your session was ended.")
                    return@addSnapshotListener
                }
                val status = snap.getString("status") ?: "active"
                if (status != "active") {
                    val reason = snap.getString("flagReason") ?: ""
                    onTerminated(
                        if (status == "flagged") "Session flagged and logged out${if (reason.isNotEmpty()) ": $reason" else "."}"
                        else "This session was revoked."
                    )
                }
            }

    suspend fun saveAccount(uid: String, input: TotpAccountInput, editingId: String?) {
        val col = db.collection("users").document(uid).collection("accounts")
        if (editingId != null) {
            col.document(editingId).update(
                mapOf(
                    "issuer" to input.issuer.trim().take(FieldLimits.ISSUER_MAX),
                    "accountName" to input.accountName.trim().take(FieldLimits.ACCOUNT_NAME_MAX),
                    "secret" to input.secret,
                    "algorithm" to input.algorithm,
                    "digits" to input.digits,
                    "period" to input.period,
                    "category" to input.category.trim().ifEmpty { "General" }.take(FieldLimits.CATEGORY_MAX),
                    "notes" to input.notes.trim().take(FieldLimits.NOTES_MAX),
                    "accentColor" to input.accentColor,
                    "pinned" to input.pinned,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        } else {
            val id = generateDocId("acc")
            col.document(id).set(
                mapOf(
                    "userId" to uid,
                    "issuer" to input.issuer.trim().take(FieldLimits.ISSUER_MAX),
                    "accountName" to input.accountName.trim().take(FieldLimits.ACCOUNT_NAME_MAX),
                    "secret" to input.secret,
                    "algorithm" to input.algorithm,
                    "digits" to input.digits,
                    "period" to input.period,
                    "category" to input.category.trim().ifEmpty { "General" }.take(FieldLimits.CATEGORY_MAX),
                    "notes" to input.notes.trim().take(FieldLimits.NOTES_MAX),
                    "accentColor" to input.accentColor,
                    "pinned" to input.pinned,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }
    }

    suspend fun toggleAccountPin(uid: String, id: String, pinned: Boolean) {
        db.collection("users").document(uid).collection("accounts").document(id)
            .update(mapOf("pinned" to pinned, "updatedAt" to FieldValue.serverTimestamp())).await()
    }

    suspend fun deleteAccountDoc(uid: String, id: String) {
        db.collection("users").document(uid).collection("accounts").document(id).delete().await()
    }

    suspend fun savePassword(uid: String, input: PasswordEntryInput, editingId: String?) {
        val col = db.collection("users").document(uid).collection("passwords")
        if (editingId != null) {
            col.document(editingId).update(
                mapOf(
                    "title" to input.title.trim().take(FieldLimits.PW_TITLE_MAX),
                    "username" to input.username.trim().take(FieldLimits.PW_USERNAME_MAX),
                    "password" to input.password.take(FieldLimits.PW_VALUE_MAX),
                    "website" to input.website.trim().take(FieldLimits.PW_WEBSITE_MAX),
                    "category" to input.category.trim().ifEmpty { "General" }.take(FieldLimits.CATEGORY_MAX),
                    "notes" to input.notes.trim().take(FieldLimits.PW_NOTES_MAX),
                    "accentColor" to input.accentColor,
                    "pinned" to input.pinned,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        } else {
            val id = generateDocId("pw")
            col.document(id).set(
                mapOf(
                    "userId" to uid,
                    "title" to input.title.trim().take(FieldLimits.PW_TITLE_MAX),
                    "username" to input.username.trim().take(FieldLimits.PW_USERNAME_MAX),
                    "password" to input.password.take(FieldLimits.PW_VALUE_MAX),
                    "website" to input.website.trim().take(FieldLimits.PW_WEBSITE_MAX),
                    "category" to input.category.trim().ifEmpty { "General" }.take(FieldLimits.CATEGORY_MAX),
                    "notes" to input.notes.trim().take(FieldLimits.PW_NOTES_MAX),
                    "accentColor" to input.accentColor,
                    "pinned" to input.pinned,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
        }
    }

    suspend fun togglePasswordPin(uid: String, id: String, pinned: Boolean) {
        db.collection("users").document(uid).collection("passwords").document(id)
            .update(mapOf("pinned" to pinned, "updatedAt" to FieldValue.serverTimestamp())).await()
    }

    suspend fun deletePasswordDoc(uid: String, id: String) {
        db.collection("users").document(uid).collection("passwords").document(id).delete().await()
    }

    suspend fun updateSecondaryPin(uid: String, hash: String, salt: String) {
        db.collection("users").document(uid).update(
            mapOf(
                "secondaryPinHash" to hash,
                "secondaryPinSalt" to salt,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun updateSecondaryTotp(uid: String, secret: String, enabled: Boolean) {
        db.collection("users").document(uid).update(
            mapOf(
                "secondaryTotpSecret" to secret,
                "secondaryTotpEnabled" to enabled,
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun updateAutoLockSeconds(uid: String, seconds: Int) {
        db.collection("users").document(uid).update(
            mapOf(
                "autoLockSeconds" to sanitizeAutoLockSeconds(seconds),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun revokeSession(uid: String, sessionId: String, reason: String = "Revoked by user") {
        db.collection("users").document(uid).collection("sessions").document(sessionId).update(
            mapOf(
                "status" to "revoked",
                "flagReason" to reason.take(200),
                "updatedAt" to FieldValue.serverTimestamp()
            )
        ).await()
    }

    suspend fun deleteSessionRecord(uid: String, sessionId: String) {
        db.collection("users").document(uid).collection("sessions").document(sessionId).delete().await()
    }

    suspend fun deleteAllUserDataAndAccount(user: FirebaseUser) {
        val uid = user.uid
        val userRef = db.collection("users").document(uid)
        for (sub in listOf("accounts", "passwords", "sessions")) {
            val snap = userRef.collection(sub).limit(200).get().await()
            if (!snap.isEmpty) {
                val batch = db.batch()
                snap.documents.forEach { batch.delete(it.reference) }
                batch.commit().await()
            }
        }
        userRef.delete().await()
        SessionBindingHelper.clearSessionRecord(context, uid)
        SessionBindingHelper.clearUnlockToken(context, uid)
        user.delete().await()
    }
}
