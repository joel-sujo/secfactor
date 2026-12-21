package com.secfactor.app.data

import com.google.firebase.Timestamp

object FieldLimits {
    const val UID_MAX = 128
    const val EMAIL_MAX = 254
    const val DISPLAY_NAME_MAX = 100
    const val PHOTO_URL_MAX = 500
    const val ISSUER_MIN = 1
    const val ISSUER_MAX = 80
    const val ACCOUNT_NAME_MIN = 1
    const val ACCOUNT_NAME_MAX = 120
    const val SECRET_MIN = 8
    const val SECRET_MAX = 256
    const val CATEGORY_MIN = 1
    const val CATEGORY_MAX = 40
    const val NOTES_MAX = 300
    const val PW_TITLE_MAX = 80
    const val PW_USERNAME_MAX = 120
    const val PW_VALUE_MAX = 256
    const val PW_WEBSITE_MAX = 300
    const val PW_NOTES_MAX = 500
    const val SECONDARY_PIN_MIN = 6
    const val SECONDARY_PIN_MAX = 100
    const val SECONDARY_TOTP_DIGITS = 6
    const val SECONDARY_TOTP_PERIOD = 30
    const val AUTO_LOCK_MIN_SECONDS = 30
    const val AUTO_LOCK_MAX_SECONDS = 7200
    const val AUTO_LOCK_DEFAULT_SECONDS = 300
}

val DEFAULT_CATEGORIES = listOf("General", "Work", "Development", "Finance", "Social")
val VALID_ALGORITHMS = listOf("SHA-1", "SHA-256", "SHA-512")
val VALID_DIGITS = listOf(6, 8)
val VALID_PERIODS = listOf(30, 60)

val AUTO_LOCK_STEPS = listOf(
    30, 45, 60, 90, 120, 180, 300, 600, 900, 1200, 1800, 2700, 3600, 5400, 7200
)

val ACCENT_COLORS = listOf(
    "#06b6d4", "#2563eb", "#10b981", "#6366f1",
    "#0ea5e9", "#14b8a6", "#f59e0b", "#ec4899"
)

data class IssuerPreset(val issuer: String, val category: String, val accentColor: String)

val ISSUER_PRESETS = listOf(
    IssuerPreset("GitHub", "Development", "#0ea5e9"),
    IssuerPreset("Google", "General", "#2563eb"),
    IssuerPreset("AWS", "Work", "#f59e0b"),
    IssuerPreset("Cloudflare", "Development", "#06b6d4"),
    IssuerPreset("Stripe", "Finance", "#6366f1"),
    IssuerPreset("Discord", "Social", "#14b8a6"),
    IssuerPreset("Slack", "Work", "#10b981"),
    IssuerPreset("Microsoft", "Work", "#2563eb")
)

data class UserProfile(
    val uid: String = "",
    val email: String = "",
    val displayName: String = "",
    val photoURL: String = "",
    val secondaryPinHash: String = "",
    val secondaryPinSalt: String = "",
    val secondaryTotpSecret: String = "",
    val secondaryTotpEnabled: Boolean = false,
    val autoLockSeconds: Int = 0
) {
    val hasSecondaryPin: Boolean get() = secondaryPinHash.isNotEmpty() && secondaryPinSalt.isNotEmpty()
    val hasSecondaryTotp: Boolean get() = secondaryTotpEnabled && secondaryTotpSecret.isNotEmpty()
    val hasAnyProtection: Boolean get() = hasSecondaryPin || hasSecondaryTotp
}

data class TotpAccount(
    val id: String = "",
    val userId: String = "",
    val issuer: String = "",
    val accountName: String = "",
    val secret: String = "",
    val algorithm: String = "SHA-1",
    val digits: Int = 6,
    val period: Int = 30,
    val category: String = "General",
    val notes: String = "",
    val accentColor: String = "#06b6d4",
    val pinned: Boolean = false,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

data class TotpAccountInput(
    val issuer: String = "",
    val accountName: String = "",
    val secret: String = "",
    val algorithm: String = "SHA-1",
    val digits: Int = 6,
    val period: Int = 30,
    val category: String = "General",
    val notes: String = "",
    val accentColor: String = "#06b6d4",
    val pinned: Boolean = false
)

data class PasswordEntry(
    val id: String = "",
    val userId: String = "",
    val title: String = "",
    val username: String = "",
    val password: String = "",
    val website: String = "",
    val category: String = "General",
    val notes: String = "",
    val accentColor: String = "#0ea5e9",
    val pinned: Boolean = false,
    val createdAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

data class PasswordEntryInput(
    val title: String = "",
    val username: String = "",
    val password: String = "",
    val website: String = "",
    val category: String = "General",
    val notes: String = "",
    val accentColor: String = "#0ea5e9",
    val pinned: Boolean = false
)

data class UserSession(
    val id: String = "",
    val userId: String = "",
    val sessionId: String = "",
    val userAgent: String = "",
    val timezone: String = "",
    val language: String = "",
    val bindingHash: String = "",
    val deviceLabel: String = "",
    val status: String = "active",
    val flagReason: String = "",
    val createdAt: Timestamp? = null,
    val lastSeenAt: Timestamp? = null,
    val updatedAt: Timestamp? = null
)

data class DecryptedBackupAccount(
    val issuer: String,
    val accountName: String,
    val secret: String,
    val algorithm: String = "SHA-1",
    val digits: Int = 6,
    val period: Int = 30,
    val category: String = "General",
    val notes: String = "",
    val accentColor: String = "#06b6d4",
    val pinned: Boolean = false
)

fun sanitizeAutoLockSeconds(value: Int): Int {
    if (value <= 0) return 0
    return value.coerceIn(FieldLimits.AUTO_LOCK_MIN_SECONDS, FieldLimits.AUTO_LOCK_MAX_SECONDS)
}

fun autoLockSecondsToStep(seconds: Int): Int {
    val safe = if (seconds > 0) sanitizeAutoLockSeconds(seconds) else FieldLimits.AUTO_LOCK_DEFAULT_SECONDS
    var bestIdx = 0
    var bestDiff = kotlin.math.abs(AUTO_LOCK_STEPS[0] - safe)
    for (i in 1 until AUTO_LOCK_STEPS.size) {
        val diff = kotlin.math.abs(AUTO_LOCK_STEPS[i] - safe)
        if (diff < bestDiff) {
            bestDiff = diff
            bestIdx = i
        }
    }
    return bestIdx
}

fun formatAutoLockDuration(seconds: Int): String {
    val safe = sanitizeAutoLockSeconds(seconds)
    if (safe == 0) return "Off"
    if (safe < 60) return "$safe sec"
    if (safe < 3600) {
        val mins = safe / 60
        val rem = safe % 60
        return if (rem > 0) "${mins}m ${rem}s" else "$mins min"
    }
    val hrs = safe / 3600
    val remMins = Math.round((safe % 3600) / 60.0).toInt()
    return if (remMins > 0) "${hrs}h ${remMins}m" else "$hrs hr"
}
