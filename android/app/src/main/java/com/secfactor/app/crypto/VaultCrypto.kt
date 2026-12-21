package com.secfactor.app.crypto

import android.util.Base64
import com.secfactor.app.data.DecryptedBackupAccount
import com.secfactor.app.data.FieldLimits
import org.json.JSONArray
import org.json.JSONObject
import java.security.MessageDigest
import java.security.SecureRandom
import java.time.Instant
import javax.crypto.Cipher
import javax.crypto.SecretKeyFactory
import javax.crypto.spec.GCMParameterSpec
import javax.crypto.spec.PBEKeySpec
import javax.crypto.spec.SecretKeySpec

object VaultCrypto {
    private const val PIN_ITERATIONS = 120_000
    private const val BACKUP_ITERATIONS = 150_000
    private val PIN_DIGITS_REGEX = Regex("^\\d+$")
    private val TOTP_CODE_REGEX = Regex("^\\d{6}$")
    private val random = SecureRandom()

    private fun toBase64(bytes: ByteArray): String =
        Base64.encodeToString(bytes, Base64.NO_WRAP)

    private fun fromBase64(b64: String): ByteArray =
        Base64.decode(b64, Base64.DEFAULT)

    private fun constantTimeEquals(a: ByteArray, b: ByteArray): Boolean {
        if (a.size != b.size) return false
        var diff = 0
        for (i in a.indices) diff = diff or (a[i].toInt() xor b[i].toInt())
        return diff == 0
    }

    private fun constantTimeEquals(a: String, b: String): Boolean {
        if (a.length != b.length) return false
        var diff = 0
        for (i in a.indices) diff = diff or (a[i].code xor b[i].code)
        return diff == 0
    }

    fun validateSecondaryPin(pin: String): String? = when {
        pin.isEmpty() -> "Enter a password between ${FieldLimits.SECONDARY_PIN_MIN} and ${FieldLimits.SECONDARY_PIN_MAX} digits."
        !PIN_DIGITS_REGEX.matches(pin) -> "Secondary password must contain digits only (0–9)."
        pin.length < FieldLimits.SECONDARY_PIN_MIN -> "Secondary password must be at least ${FieldLimits.SECONDARY_PIN_MIN} digits."
        pin.length > FieldLimits.SECONDARY_PIN_MAX -> "Secondary password must be at most ${FieldLimits.SECONDARY_PIN_MAX} digits."
        else -> null
    }

    private fun pbkdf2(input: String, salt: ByteArray, iterations: Int): ByteArray {
        val spec = PBEKeySpec(input.toCharArray(), salt, iterations, 256)
        val factory = SecretKeyFactory.getInstance("PBKDF2WithHmacSHA256")
        return factory.generateSecret(spec).encoded
    }

    fun hashSecondaryPin(pin: String): Pair<String, String> {
        validateSecondaryPin(pin)?.let { throw IllegalArgumentException(it) }
        val salt = ByteArray(16).also { random.nextBytes(it) }
        val hash = pbkdf2(pin, salt, PIN_ITERATIONS)
        return toBase64(hash) to toBase64(salt)
    }

    fun verifySecondaryPin(pin: String, storedHash: String, storedSalt: String): Boolean {
        if (storedHash.isEmpty() || storedSalt.isEmpty()) return false
        if (!PIN_DIGITS_REGEX.matches(pin)) return false
        if (pin.length !in FieldLimits.SECONDARY_PIN_MIN..FieldLimits.SECONDARY_PIN_MAX) return false
        return try {
            val expected = fromBase64(storedHash)
            val actual = pbkdf2(pin, fromBase64(storedSalt), PIN_ITERATIONS)
            constantTimeEquals(actual, expected)
        } catch (_: Exception) {
            false
        }
    }

    fun verifySecondaryTotpCode(
        secret: String,
        code: String,
        timestampMs: Long = System.currentTimeMillis()
    ): Boolean {
        val cleaned = code.trim()
        if (secret.isEmpty() || !TOTP_CODE_REGEX.matches(cleaned)) return false
        val periodMs = FieldLimits.SECONDARY_TOTP_PERIOD * 1000L
        return try {
            for (offset in listOf(0, -1, 1)) {
                val candidate = TotpEngine.generateTotpCode(
                    secret = secret,
                    algorithm = "SHA-1",
                    digits = 6,
                    period = 30,
                    timestampMs = timestampMs + offset * periodMs
                )
                if (constantTimeEquals(cleaned, candidate)) return true
            }
            false
        } catch (_: Exception) {
            false
        }
    }

    fun computeSecondaryUnlockToken(
        uid: String,
        pinHash: String,
        pinSalt: String,
        totpSecret: String,
        totpEnabled: Boolean
    ): String {
        val hasPin = pinHash.isNotEmpty() && pinSalt.isNotEmpty()
        val hasTotp = totpEnabled && totpSecret.isNotEmpty()
        if (!hasPin && !hasTotp) return ""
        val payload = "secfactor_unlock_v2|$uid|${if (hasPin) pinHash else ""}|${if (hasTotp) totpSecret else ""}"
        val digest = MessageDigest.getInstance("SHA-256").digest(payload.toByteArray(Charsets.UTF_8))
        return toBase64(digest)
    }

    // --- Password Generator & Strength ---

    fun generateStrongPassword(length: Int = 20): String {
        val pool = "ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz23456789!@#\$%^&*()-_=+[]{}?"
        val clamped = length.coerceIn(10, 48)
        val sb = StringBuilder(clamped)
        repeat(clamped) { sb.append(pool[random.nextInt(pool.length)]) }
        return sb.toString()
    }

    fun getPasswordStrength(value: String): Pair<String, Float> {
        if (value.isEmpty()) return "" to 0f
        var score = 0
        if (value.length >= 8) score++
        if (value.length >= 12) score++
        if (value.length >= 16) score++
        if (value.any { it.isLowerCase() } && value.any { it.isUpperCase() }) score++
        if (value.any { it.isDigit() }) score++
        if (value.any { !it.isLetterOrDigit() }) score++
        return when {
            score <= 2 -> "Weak" to 0.25f
            score <= 4 -> "Fair" to 0.5f
            score == 5 -> "Strong" to 0.75f
            else -> "Very strong" to 1f
        }
    }

    // --- Encrypted Backups (AES-256-GCM + PBKDF2-SHA256, web-compatible) ---

    fun encryptBackupJson(accounts: List<DecryptedBackupAccount>, passphrase: String): String {
        val salt = ByteArray(16).also { random.nextBytes(it) }
        val iv = ByteArray(12).also { random.nextBytes(it) }
        val keyBytes = pbkdf2(passphrase, salt, BACKUP_ITERATIONS)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(128, iv))
        val plaintext = JSONObject().put("accounts", accountsToJsonArray(accounts)).toString()
        val ciphertext = cipher.doFinal(plaintext.toByteArray(Charsets.UTF_8))

        return JSONObject()
            .put("app", "secfactor")
            .put("version", 1)
            .put("encrypted", true)
            .put("kdf", "PBKDF2-SHA256")
            .put("iterations", BACKUP_ITERATIONS)
            .put("cipher", "AES-256-GCM")
            .put("salt", toBase64(salt))
            .put("iv", toBase64(iv))
            .put("ciphertext", toBase64(ciphertext))
            .put("exportedAt", Instant.now().toString())
            .put("count", accounts.size)
            .toString(2)
    }

    fun plainBackupJson(accounts: List<DecryptedBackupAccount>): String = JSONObject()
        .put("app", "secfactor")
        .put("version", 1)
        .put("encrypted", false)
        .put("exportedAt", Instant.now().toString())
        .put("accounts", accountsToJsonArray(accounts))
        .toString(2)

    fun decryptBackupJson(rawJson: String, passphrase: String): List<DecryptedBackupAccount> {
        val obj = JSONObject(rawJson)
        val salt = fromBase64(obj.getString("salt"))
        val iv = fromBase64(obj.getString("iv"))
        val ciphertext = fromBase64(obj.getString("ciphertext"))
        val iterations = obj.optInt("iterations", BACKUP_ITERATIONS).coerceAtLeast(10_000)
        val keyBytes = pbkdf2(passphrase, salt, iterations)
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE, SecretKeySpec(keyBytes, "AES"), GCMParameterSpec(128, iv))
        val decrypted = try {
            String(cipher.doFinal(ciphertext), Charsets.UTF_8)
        } catch (_: Exception) {
            throw IllegalArgumentException("Incorrect passphrase or corrupted backup file.")
        }
        val parsed = JSONObject(decrypted)
        return jsonArrayToAccounts(parsed.getJSONArray("accounts"))
    }

    fun parsePlainBackupJson(rawJson: String): List<DecryptedBackupAccount> {
        val obj = JSONObject(rawJson)
        return jsonArrayToAccounts(obj.getJSONArray("accounts"))
    }

    private fun accountsToJsonArray(accounts: List<DecryptedBackupAccount>): JSONArray {
        val arr = JSONArray()
        for (a in accounts) {
            arr.put(
                JSONObject()
                    .put("issuer", a.issuer)
                    .put("accountName", a.accountName)
                    .put("secret", a.secret)
                    .put("algorithm", a.algorithm)
                    .put("digits", a.digits)
                    .put("period", a.period)
                    .put("category", a.category)
                    .put("notes", a.notes)
                    .put("accentColor", a.accentColor)
                    .put("pinned", a.pinned)
            )
        }
        return arr
    }

    private fun jsonArrayToAccounts(arr: JSONArray): List<DecryptedBackupAccount> {
        val list = ArrayList<DecryptedBackupAccount>(arr.length())
        for (i in 0 until arr.length()) {
            val o = arr.getJSONObject(i)
            val secret = TotpEngine.normalizeSecret(o.optString("secret", ""))
            if (!TotpEngine.isValidBase32(secret)) continue
            list.add(
                DecryptedBackupAccount(
                    issuer = o.optString("issuer", "Unknown").take(FieldLimits.ISSUER_MAX),
                    accountName = o.optString("accountName", "Account").take(FieldLimits.ACCOUNT_NAME_MAX),
                    secret = secret,
                    algorithm = o.optString("algorithm", "SHA-1").let {
                        if (it in listOf("SHA-1", "SHA-256", "SHA-512")) it else "SHA-1"
                    },
                    digits = if (o.optInt("digits", 6) == 8) 8 else 6,
                    period = if (o.optInt("period", 30) == 60) 60 else 30,
                    category = o.optString("category", "General").ifEmpty { "General" }.take(FieldLimits.CATEGORY_MAX),
                    notes = o.optString("notes", "").take(FieldLimits.NOTES_MAX),
                    accentColor = o.optString("accentColor", "#06b6d4").let {
                        if (Regex("^#[0-9a-fA-F]{6}$").matches(it)) it else "#06b6d4"
                    },
                    pinned = o.optBoolean("pinned", false)
                )
            )
        }
        return list
    }
}
