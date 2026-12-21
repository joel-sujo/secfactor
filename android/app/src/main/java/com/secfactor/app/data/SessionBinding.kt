package com.secfactor.app.data

import android.content.Context
import android.os.Build
import android.util.Base64
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.Locale
import java.util.TimeZone

data class SessionBinding(
    val userAgent: String,
    val timezone: String,
    val language: String,
    val bindingHash: String,
    val deviceLabel: String
)

object SessionBindingHelper {
    private const val PREFS_NAME = "secfactor_session_prefs"
    private val SESSION_ID_REGEX = Regex("^ses_[a-f0-9]{24}$")
    private val random = SecureRandom()

    fun generateSessionId(): String {
        val bytes = ByteArray(12).also { random.nextBytes(it) }
        return "ses_" + bytes.joinToString("") { "%02x".format(it) }
    }

    fun formatShortSessionId(id: String): String =
        if (id.length <= 14) id else "${id.take(8)}…${id.takeLast(4)}"

    fun captureBinding(): SessionBinding {
        val ua = "secfactor-android/1.0 (Android ${Build.VERSION.RELEASE}; ${Build.MANUFACTURER} ${Build.MODEL})".take(512)
        val tz = (TimeZone.getDefault().id.ifBlank { "UTC" }).take(100)
        val lang = (Locale.getDefault().toLanguageTag().ifBlank { "en" }).take(64)
        val hashPayload = "secfactor_bind_v1|$ua|$tz|$lang"
        val digest = MessageDigest.getInstance("SHA-256").digest(hashPayload.toByteArray(Charsets.UTF_8))
        val hash = Base64.encodeToString(digest, Base64.NO_WRAP)
        val label = "${Build.MODEL.replaceFirstChar { it.uppercase() }} · Android".take(100)
        return SessionBinding(ua, tz, lang, hash, label)
    }

    fun detectMismatch(stored: UserSession, current: SessionBinding): String? {
        val changed = mutableListOf<String>()
        if (stored.userAgent != current.userAgent) changed.add("user-agent")
        if (stored.timezone != current.timezone) changed.add("timezone")
        if (stored.language != current.language) changed.add("language")
        if (changed.isEmpty() && stored.bindingHash != current.bindingHash) changed.add("binding hash")
        return if (changed.isEmpty()) null else "Binding mismatch: ${changed.joinToString(", ")} changed".take(200)
    }

    fun formatRelativeTime(dateMs: Long?): String {
        if (dateMs == null || dateMs <= 0L) return "Just now"
        val diffSec = ((System.currentTimeMillis() - dateMs) / 1000L).coerceAtLeast(0L)
        return when {
            diffSec < 45 -> "Active now"
            diffSec < 3600 -> "${diffSec / 60}m ago"
            diffSec < 86_400 -> "${diffSec / 3600}h ago"
            diffSec < 604_800 -> "${diffSec / 86_400}d ago"
            else -> "${diffSec / 86_400}d ago"
        }
    }

    private fun prefs(ctx: Context) = ctx.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)

    fun saveSessionRecord(ctx: Context, uid: String, sessionId: String, lastSignInMs: Long) {
        prefs(ctx).edit()
            .putString("sid_$uid", sessionId)
            .putLong("sign_$uid", lastSignInMs)
            .apply()
    }

    fun getSessionRecord(ctx: Context, uid: String): Pair<String, Long>? {
        val p = prefs(ctx)
        val sid = p.getString("sid_$uid", null) ?: return null
        if (!SESSION_ID_REGEX.matches(sid)) return null
        return sid to p.getLong("sign_$uid", 0L)
    }

    fun clearSessionRecord(ctx: Context, uid: String) {
        prefs(ctx).edit().remove("sid_$uid").remove("sign_$uid").apply()
    }

    fun saveUnlockToken(ctx: Context, uid: String, token: String) {
        prefs(ctx).edit().putString("unlock_$uid", token).apply()
    }

    fun isUnlockedForToken(ctx: Context, uid: String, token: String): Boolean {
        if (token.isEmpty()) return true
        return prefs(ctx).getString("unlock_$uid", null) == token
    }

    fun clearUnlockToken(ctx: Context, uid: String) {
        prefs(ctx).edit().remove("unlock_$uid").apply()
    }
}
