package com.secfactor.app.ui

import android.app.Application
import android.graphics.Bitmap
import androidx.lifecycle.AndroidViewModel
import androidx.lifecycle.viewModelScope
import com.google.firebase.auth.FirebaseUser
import com.google.firebase.firestore.ListenerRegistration
import com.secfactor.app.crypto.TotpEngine
import com.secfactor.app.crypto.VaultCrypto
import com.secfactor.app.data.DecryptedBackupAccount
import com.secfactor.app.data.PasswordEntry
import com.secfactor.app.data.PasswordEntryInput
import com.secfactor.app.data.SecfactorRepository
import com.secfactor.app.data.SessionBindingHelper
import com.secfactor.app.data.TotpAccount
import com.secfactor.app.data.TotpAccountInput
import com.secfactor.app.data.UserProfile
import com.secfactor.app.data.UserSession
import com.secfactor.app.data.formatAutoLockDuration
import com.secfactor.app.data.sanitizeAutoLockSeconds
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.isActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext

enum class VaultTab { TOTP, PASSWORDS, ACCOUNT }
enum class AccountSubTab { SIGN_IN, SECURITY, SESSIONS, DELETE }

sealed class FullPageRoute {
    data class AccountForm(val editing: TotpAccount? = null, val initialTab: String = "manual") : FullPageRoute()
    data class PasswordForm(val editing: PasswordEntry? = null) : FullPageRoute()
    data class QrExport(val account: TotpAccount) : FullPageRoute()
    data object Backup : FullPageRoute()
}

data class FullscreenQrData(val bitmap: Bitmap, val title: String, val subtitle: String, val caption: String)

data class SecfactorUiState(
    val authReady: Boolean = false,
    val user: FirebaseUser? = null,
    val profileReady: Boolean = false,
    val profile: UserProfile = UserProfile(),
    val vaultUnlocked: Boolean = false,
    val currentSessionId: String = "",
    val sessions: List<UserSession> = emptyList(),
    val authError: String? = null,
    val signingIn: Boolean = false,

    val activeTab: VaultTab = VaultTab.TOTP,
    val accountSubTab: AccountSubTab = AccountSubTab.SIGN_IN,
    val subView: FullPageRoute? = null,
    val returnToAccount: Boolean = false,

    val accounts: List<TotpAccount> = emptyList(),
    val passwords: List<PasswordEntry> = emptyList(),
    val codes: Map<String, String> = emptyMap(),
    val nowMs: Long = System.currentTimeMillis(),

    val searchQuery: String = "",
    val selectedFilter: String = "all",
    val privacyBlur: Boolean = false,
    val expandedTotpIds: Set<String> = emptySet(),
    val expandedPwIds: Set<String> = emptySet(),
    val revealedPwIds: Set<String> = emptySet(),
    val confirmDeleteTotpId: String? = null,
    val deletingTotpId: String? = null,
    val confirmDeletePwId: String? = null,
    val deletingPwId: String? = null,

    val copiedId: String? = null,
    val copiedPwKey: String? = null,

    val lockError: String? = null,
    val lockBusy: Boolean = false,
    val lockAttempts: Int = 0,
    val lockCooldownUntilMs: Long = 0L,

    val fullscreenQr: FullscreenQrData? = null,
    val toast: String? = null
)

class SecfactorViewModel(application: Application) : AndroidViewModel(application) {
    val repo = SecfactorRepository(application.applicationContext)
    private val appCtx = application.applicationContext

    private val _state = MutableStateFlow(SecfactorUiState())
    val state: StateFlow<SecfactorUiState> = _state.asStateFlow()

    private var accountsListener: ListenerRegistration? = null
    private var passwordsListener: ListenerRegistration? = null
    private var sessionsListener: ListenerRegistration? = null
    private var currentSessionListener: ListenerRegistration? = null
    private var tickerJob: Job? = null
    private var autoLockJob: Job? = null
    private var lastActivityMs: Long = System.currentTimeMillis()
    private var lastResetMs: Long = System.currentTimeMillis()
    private var freshLoginPending = false
    private var endingSession = false
    private var lastStep30 = -1L
    private var lastStep60 = -1L

    init {
        repo.auth.addAuthStateListener { firebaseAuth ->
            val u = firebaseAuth.currentUser
            clearListeners()
            cancelAutoLock()
            if (u == null) {
                endingSession = false
                _state.update {
                    it.copy(
                        authReady = true,
                        user = null,
                        profileReady = false,
                        profile = UserProfile(),
                        vaultUnlocked = false,
                        currentSessionId = "",
                        sessions = emptyList(),
                        accounts = emptyList(),
                        passwords = emptyList(),
                        codes = emptyMap(),
                        subView = null,
                        activeTab = VaultTab.TOTP
                    )
                }
            } else {
                _state.update { it.copy(authReady = true, user = u, profileReady = false, authError = null) }
                loadProfileAndSession(u)
            }
        }
        startTicker()
    }

    fun markFreshLogin() {
        freshLoginPending = true
    }

    fun setAuthError(msg: String?) {
        _state.update { it.copy(authError = msg, signingIn = false) }
    }

    fun setSigningIn(busy: Boolean) {
        _state.update { it.copy(signingIn = busy) }
    }

    fun retrySessionInit() {
        val u = _state.value.user ?: repo.auth.currentUser ?: return
        _state.update { it.copy(authError = null, profileReady = false) }
        loadProfileAndSession(u)
    }

    private fun loadProfileAndSession(user: FirebaseUser) {
        viewModelScope.launch {
            try {
                val (profile, sid) = repo.ensureProfileAndSession(user, freshLoginPending)
                freshLoginPending = false
                val token = VaultCrypto.computeSecondaryUnlockToken(
                    profile.uid,
                    profile.secondaryPinHash,
                    profile.secondaryPinSalt,
                    profile.secondaryTotpSecret,
                    profile.secondaryTotpEnabled
                )
                val unlocked = token.isEmpty() || SessionBindingHelper.isUnlockedForToken(appCtx, profile.uid, token)
                _state.update {
                    it.copy(
                        profile = profile,
                        currentSessionId = sid,
                        profileReady = true,
                        vaultUnlocked = unlocked,
                        signingIn = false,
                        authError = null
                    )
                }
                attachCurrentSessionWatcher(profile.uid, sid)
                attachSessionsListWatcher(profile.uid)
                if (unlocked) {
                    attachVaultListeners(profile.uid)
                    refreshAutoLock()
                }
            } catch (e: Exception) {
                freshLoginPending = false
                val detail = e.message?.takeIf { it.isNotBlank() } ?: e::class.java.simpleName
                _state.update {
                    it.copy(
                        authError = "Signed in as ${user.email ?: user.uid}, but session setup failed:\n$detail",
                        signingIn = false,
                        profileReady = false
                    )
                }
            }
        }
    }

    private fun attachVaultListeners(uid: String) {
        accountsListener?.remove()
        passwordsListener?.remove()
        accountsListener = repo.observeAccounts(
            uid,
            onUpdate = { list ->
                _state.update { it.copy(accounts = list) }
                recomputeCodes(list)
            },
            onError = { showToast(it) }
        )
        passwordsListener = repo.observePasswords(
            uid,
            onUpdate = { list -> _state.update { it.copy(passwords = list) } },
            onError = { showToast(it) }
        )
    }

    private fun attachSessionsListWatcher(uid: String) {
        sessionsListener?.remove()
        sessionsListener = repo.observeSessions(uid) { list ->
            _state.update { it.copy(sessions = list) }
        }
    }

    private fun attachCurrentSessionWatcher(uid: String, sessionId: String) {
        currentSessionListener?.remove()
        currentSessionListener = repo.observeCurrentSession(uid, sessionId) { reason ->
            if (!endingSession) {
                endingSession = true
                SessionBindingHelper.clearSessionRecord(appCtx, uid)
                SessionBindingHelper.clearUnlockToken(appCtx, uid)
                _state.update { it.copy(authError = reason) }
                repo.auth.signOut()
            }
        }
    }

    private fun clearListeners() {
        accountsListener?.remove(); accountsListener = null
        passwordsListener?.remove(); passwordsListener = null
        sessionsListener?.remove(); sessionsListener = null
        currentSessionListener?.remove(); currentSessionListener = null
    }

    private fun startTicker() {
        tickerJob?.cancel()
        tickerJob = viewModelScope.launch {
            while (isActive) {
                val now = System.currentTimeMillis()
                val s30 = TotpEngine.getPeriodProgress(30, now).stepIndex
                val s60 = TotpEngine.getPeriodProgress(60, now).stepIndex
                _state.update { it.copy(nowMs = now) }
                if (s30 != lastStep30 || s60 != lastStep60) {
                    lastStep30 = s30
                    lastStep60 = s60
                    val accs = _state.value.accounts
                    if (accs.isNotEmpty() && _state.value.vaultUnlocked) recomputeCodes(accs)
                }
                delay(250)
            }
        }
    }

    private fun recomputeCodes(accounts: List<TotpAccount>) {
        viewModelScope.launch(Dispatchers.Default) {
            val now = System.currentTimeMillis()
            val map = buildMap<String, String> {
                for (a in accounts) {
                    runCatching {
                        put(a.id, TotpEngine.generateTotpCode(a.secret, a.algorithm, a.digits, a.period, now))
                    }
                }
            }
            _state.update { it.copy(codes = map) }
        }
    }

    // --- Inactivity Auto-Lock (30s to 2h) ---

    fun recordUserActivity() {
        val st = _state.value
        if (!st.vaultUnlocked || !st.profile.hasAnyProtection || st.profile.autoLockSeconds <= 0) return
        val now = System.currentTimeMillis()
        if (now - lastResetMs < 1000L) return
        lastResetMs = now
        lastActivityMs = now
        scheduleAutoLock()
    }

    fun onAppForegrounded() {
        val st = _state.value
        if (!st.vaultUnlocked || !st.profile.hasAnyProtection || st.profile.autoLockSeconds <= 0) return
        if (System.currentTimeMillis() - lastActivityMs >= st.profile.autoLockSeconds * 1000L) {
            lockVault(dueToInactivity = true)
        } else {
            scheduleAutoLock()
        }
    }

    private fun refreshAutoLock() {
        lastActivityMs = System.currentTimeMillis()
        lastResetMs = lastActivityMs
        scheduleAutoLock()
    }

    private fun cancelAutoLock() {
        autoLockJob?.cancel()
        autoLockJob = null
    }

    private fun scheduleAutoLock() {
        cancelAutoLock()
        val st = _state.value
        if (!st.profileReady || !st.vaultUnlocked || !st.profile.hasAnyProtection || st.profile.autoLockSeconds <= 0) {
            return
        }
        val timeoutMs = st.profile.autoLockSeconds * 1000L
        val remaining = timeoutMs - (System.currentTimeMillis() - lastActivityMs)
        if (remaining <= 0L) {
            lockVault(dueToInactivity = true)
            return
        }
        autoLockJob = viewModelScope.launch {
            delay(remaining)
            if (System.currentTimeMillis() - lastActivityMs >= timeoutMs) {
                lockVault(dueToInactivity = true)
            } else {
                scheduleAutoLock()
            }
        }
    }

    // --- Navigation & Filters ---

    fun selectTab(tab: VaultTab) {
        _state.update {
            it.copy(
                activeTab = tab,
                subView = null,
                confirmDeleteTotpId = null,
                confirmDeletePwId = null,
                selectedFilter = "all"
            )
        }
    }

    fun selectAccountSubTab(sub: AccountSubTab) {
        _state.update { it.copy(accountSubTab = sub) }
    }

    fun openSubView(route: FullPageRoute, fromAccount: Boolean = false) {
        _state.update { it.copy(subView = route, returnToAccount = fromAccount) }
    }

    fun closeSubView() {
        _state.update {
            val backToAccount = it.returnToAccount
            it.copy(
                subView = null,
                returnToAccount = false,
                activeTab = if (backToAccount) VaultTab.ACCOUNT else it.activeTab
            )
        }
    }

    fun setSearch(q: String) { _state.update { it.copy(searchQuery = q) } }
    fun setFilter(f: String) { _state.update { it.copy(selectedFilter = f) } }
    fun togglePrivacyBlur() { _state.update { it.copy(privacyBlur = !it.privacyBlur) } }

    fun toggleExpandTotp(id: String) {
        _state.update {
            val next = if (id in it.expandedTotpIds) it.expandedTotpIds - id else it.expandedTotpIds + id
            it.copy(expandedTotpIds = next)
        }
    }

    fun toggleExpandPw(id: String) {
        _state.update {
            val next = if (id in it.expandedPwIds) it.expandedPwIds - id else it.expandedPwIds + id
            it.copy(expandedPwIds = next)
        }
    }

    fun toggleRevealPw(id: String) {
        _state.update {
            val next = if (id in it.revealedPwIds) it.revealedPwIds - id else it.revealedPwIds + id
            it.copy(revealedPwIds = next)
        }
    }

    fun requestDeleteTotp(id: String?) { _state.update { it.copy(confirmDeleteTotpId = id) } }
    fun requestDeletePw(id: String?) { _state.update { it.copy(confirmDeletePwId = id) } }

    fun showFullscreenQr(data: FullscreenQrData?) { _state.update { it.copy(fullscreenQr = data) } }

    fun showToast(msg: String) {
        _state.update { it.copy(toast = msg) }
        viewModelScope.launch {
            delay(2200)
            _state.update { if (it.toast == msg) it.copy(toast = null) else it }
        }
    }

    fun markCodeCopied(id: String) {
        _state.update { it.copy(copiedId = id) }
        showToast("Code copied")
        viewModelScope.launch {
            delay(1600)
            _state.update { if (it.copiedId == id) it.copy(copiedId = null) else it }
        }
    }

    fun markPwCopied(id: String, field: String) {
        val key = "$id:$field"
        _state.update { it.copy(copiedPwKey = key) }
        showToast(if (field == "username") "Username copied" else "Password copied")
        viewModelScope.launch {
            delay(1600)
            _state.update { if (it.copiedPwKey == key) it.copy(copiedPwKey = null) else it }
        }
    }

    // --- Vault CRUD ---

    suspend fun saveAccount(input: TotpAccountInput, editingId: String?) {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        repo.saveAccount(uid, input, editingId)
        showToast(if (editingId != null) "Account updated" else "Account added")
        closeSubView()
    }

    fun toggleAccountPin(acc: TotpAccount) {
        val uid = _state.value.user?.uid ?: return
        viewModelScope.launch {
            runCatching { repo.toggleAccountPin(uid, acc.id, !acc.pinned) }
                .onFailure { showToast(it.message ?: "Could not update pin") }
        }
    }

    fun confirmDeleteTotp(acc: TotpAccount) {
        val uid = _state.value.user?.uid ?: return
        _state.update { it.copy(deletingTotpId = acc.id) }
        viewModelScope.launch {
            runCatching { repo.deleteAccountDoc(uid, acc.id) }
                .onSuccess { showToast("Account removed") }
                .onFailure { showToast(it.message ?: "Failed to remove") }
            _state.update { it.copy(deletingTotpId = null, confirmDeleteTotpId = null) }
        }
    }

    suspend fun savePassword(input: PasswordEntryInput, editingId: String?) {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        repo.savePassword(uid, input, editingId)
        showToast(if (editingId != null) "Password updated" else "Password saved")
        closeSubView()
    }

    fun togglePasswordPin(pw: PasswordEntry) {
        val uid = _state.value.user?.uid ?: return
        viewModelScope.launch {
            runCatching { repo.togglePasswordPin(uid, pw.id, !pw.pinned) }
                .onFailure { showToast(it.message ?: "Could not update pin") }
        }
    }

    fun confirmDeletePw(pw: PasswordEntry) {
        val uid = _state.value.user?.uid ?: return
        _state.update { it.copy(deletingPwId = pw.id) }
        viewModelScope.launch {
            runCatching { repo.deletePasswordDoc(uid, pw.id) }
                .onSuccess { showToast("Password removed") }
                .onFailure { showToast(it.message ?: "Failed to remove") }
            _state.update { it.copy(deletingPwId = null, confirmDeletePwId = null) }
        }
    }

    suspend fun importBackupAccounts(items: List<DecryptedBackupAccount>) {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        for (a in items) {
            repo.saveAccount(
                uid,
                TotpAccountInput(a.issuer, a.accountName, a.secret, a.algorithm, a.digits, a.period, a.category, a.notes, a.accentColor, a.pinned),
                editingId = null
            )
        }
        showToast("Imported ${items.size} account${if (items.size == 1) "" else "s"}")
    }

    // --- Secondary Lock & Security Settings ---

    fun unlockVault(pinInput: String, totpInput: String) {
        val st = _state.value
        val now = System.currentTimeMillis()
        if (now < st.lockCooldownUntilMs) return
        _state.update { it.copy(lockBusy = true, lockError = null) }
        viewModelScope.launch {
            val (pinOk, totpOk) = withContext(Dispatchers.Default) {
                val pOk = if (st.profile.hasSecondaryPin) {
                    VaultCrypto.verifySecondaryPin(pinInput, st.profile.secondaryPinHash, st.profile.secondaryPinSalt)
                } else true
                val tOk = if (st.profile.hasSecondaryTotp) {
                    VaultCrypto.verifySecondaryTotpCode(st.profile.secondaryTotpSecret, totpInput)
                } else true
                pOk to tOk
            }
            if (pinOk && totpOk) {
                val token = VaultCrypto.computeSecondaryUnlockToken(
                    st.profile.uid,
                    st.profile.secondaryPinHash,
                    st.profile.secondaryPinSalt,
                    st.profile.secondaryTotpSecret,
                    st.profile.secondaryTotpEnabled
                )
                if (token.isNotEmpty()) SessionBindingHelper.saveUnlockToken(appCtx, st.profile.uid, token)
                _state.update {
                    it.copy(vaultUnlocked = true, lockBusy = false, lockError = null, lockAttempts = 0, lockCooldownUntilMs = 0L)
                }
                attachVaultListeners(st.profile.uid)
                refreshAutoLock()
            } else {
                val attempts = st.lockAttempts + 1
                val cooldown = if (attempts >= 5) System.currentTimeMillis() + 30_000L else 0L
                val msg = when {
                    !pinOk && !totpOk -> "Incorrect secondary password and 2FA code."
                    !pinOk -> "Incorrect secondary password."
                    else -> "Invalid 6-digit 2FA code."
                }
                _state.update {
                    it.copy(
                        lockBusy = false,
                        lockAttempts = attempts,
                        lockCooldownUntilMs = cooldown,
                        lockError = if (cooldown > 0) "$msg Wait 30s before retrying." else msg
                    )
                }
            }
        }
    }

    suspend fun saveSecondaryPin(newPin: String) {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        val (hash, salt) = withContext(Dispatchers.Default) { VaultCrypto.hashSecondaryPin(newPin) }
        repo.updateSecondaryPin(uid, hash, salt)
        val p = _state.value.profile.copy(secondaryPinHash = hash, secondaryPinSalt = salt)
        val token = VaultCrypto.computeSecondaryUnlockToken(uid, hash, salt, p.secondaryTotpSecret, p.secondaryTotpEnabled)
        SessionBindingHelper.saveUnlockToken(appCtx, uid, token)
        _state.update { it.copy(profile = p, vaultUnlocked = true) }
        refreshAutoLock()
        showToast("Secondary password saved")
    }

    suspend fun removeSecondaryPin() {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        repo.updateSecondaryPin(uid, "", "")
        val p = _state.value.profile.copy(secondaryPinHash = "", secondaryPinSalt = "")
        val token = VaultCrypto.computeSecondaryUnlockToken(uid, "", "", p.secondaryTotpSecret, p.secondaryTotpEnabled)
        if (token.isNotEmpty()) SessionBindingHelper.saveUnlockToken(appCtx, uid, token)
        else SessionBindingHelper.clearUnlockToken(appCtx, uid)
        _state.update { it.copy(profile = p, vaultUnlocked = true) }
        refreshAutoLock()
        showToast("Secondary password removed")
    }

    suspend fun enableSecondaryTotp(secret: String) {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        repo.updateSecondaryTotp(uid, secret, true)
        val p = _state.value.profile.copy(secondaryTotpSecret = secret, secondaryTotpEnabled = true)
        val token = VaultCrypto.computeSecondaryUnlockToken(uid, p.secondaryPinHash, p.secondaryPinSalt, secret, true)
        SessionBindingHelper.saveUnlockToken(appCtx, uid, token)
        _state.update { it.copy(profile = p, vaultUnlocked = true) }
        refreshAutoLock()
        showToast("Secondary 2FA enabled")
    }

    suspend fun disableSecondaryTotp() {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        repo.updateSecondaryTotp(uid, "", false)
        val p = _state.value.profile.copy(secondaryTotpSecret = "", secondaryTotpEnabled = false)
        val token = VaultCrypto.computeSecondaryUnlockToken(uid, p.secondaryPinHash, p.secondaryPinSalt, "", false)
        if (token.isNotEmpty()) SessionBindingHelper.saveUnlockToken(appCtx, uid, token)
        else SessionBindingHelper.clearUnlockToken(appCtx, uid)
        _state.update { it.copy(profile = p, vaultUnlocked = true) }
        refreshAutoLock()
        showToast("Secondary 2FA disabled")
    }

    suspend fun saveAutoLockSeconds(seconds: Int) {
        val uid = _state.value.user?.uid ?: throw IllegalStateException("Not signed in.")
        val safe = sanitizeAutoLockSeconds(seconds)
        if (safe == _state.value.profile.autoLockSeconds) return
        repo.updateAutoLockSeconds(uid, safe)
        _state.update { it.copy(profile = it.profile.copy(autoLockSeconds = safe)) }
        refreshAutoLock()
        showToast(if (safe > 0) "Auto-lock set to ${formatAutoLockDuration(safe)}" else "Auto-lock turned off")
    }

    fun lockVault(dueToInactivity: Boolean = false) {
        val st = _state.value
        val uid = st.user?.uid ?: return
        if (!st.profile.hasAnyProtection) return
        cancelAutoLock()
        accountsListener?.remove(); accountsListener = null
        passwordsListener?.remove(); passwordsListener = null
        SessionBindingHelper.clearUnlockToken(appCtx, uid)
        _state.update {
            it.copy(
                vaultUnlocked = false,
                accounts = emptyList(),
                passwords = emptyList(),
                codes = emptyMap(),
                subView = null,
                confirmDeleteTotpId = null,
                confirmDeletePwId = null,
                lockError = null,
                activeTab = VaultTab.TOTP
            )
        }
        if (dueToInactivity) showToast("Vault locked after inactivity")
    }

    // --- Sessions & Sign-Out ---

    suspend fun revokeSession(sessionId: String) {
        val uid = _state.value.user?.uid ?: return
        repo.revokeSession(uid, sessionId)
        if (sessionId == _state.value.currentSessionId) signOut()
        else showToast("Session revoked")
    }

    suspend fun revokeOtherSessions() {
        val st = _state.value
        val uid = st.user?.uid ?: return
        val others = st.sessions.filter { it.status == "active" && it.sessionId != st.currentSessionId }
        for (s in others) repo.revokeSession(uid, s.sessionId, "Revoked from another device")
        showToast("Revoked ${others.size} other session${if (others.size == 1) "" else "s"}")
    }

    suspend fun deleteSessionRecord(sessionId: String) {
        val uid = _state.value.user?.uid ?: return
        repo.deleteSessionRecord(uid, sessionId)
    }

    fun signOut() {
        val st = _state.value
        val uid = st.user?.uid
        val sid = st.currentSessionId
        endingSession = true
        cancelAutoLock()
        viewModelScope.launch {
            if (uid != null && sid.isNotEmpty()) {
                runCatching { repo.revokeSession(uid, sid, "Signed out by user") }
                SessionBindingHelper.clearSessionRecord(appCtx, uid)
                SessionBindingHelper.clearUnlockToken(appCtx, uid)
            }
            repo.auth.signOut()
        }
    }

    suspend fun deleteAccountImmediately() {
        val user = repo.auth.currentUser ?: throw IllegalStateException("No active session.")
        endingSession = true
        cancelAutoLock()
        clearListeners()
        repo.deleteAllUserDataAndAccount(user)
    }

    override fun onCleared() {
        clearListeners()
        tickerJob?.cancel()
        cancelAutoLock()
        super.onCleared()
    }
}
