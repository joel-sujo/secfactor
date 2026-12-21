package com.secfactor.app.crypto

import android.graphics.Bitmap
import android.graphics.Color
import android.net.Uri
import com.google.zxing.BarcodeFormat
import com.google.zxing.EncodeHintType
import com.google.zxing.qrcode.QRCodeWriter
import com.secfactor.app.data.FieldLimits
import com.secfactor.app.data.VALID_ALGORITHMS
import com.secfactor.app.data.VALID_DIGITS
import com.secfactor.app.data.VALID_PERIODS
import java.net.URLDecoder
import java.net.URLEncoder
import java.nio.ByteBuffer
import java.security.SecureRandom
import javax.crypto.Mac
import javax.crypto.spec.SecretKeySpec
import kotlin.math.ceil
import kotlin.math.floor
import kotlin.math.max
import kotlin.math.min

data class PeriodProgress(
    val remainingSeconds: Double,
    val remainingInt: Int,
    val fractionRemaining: Float,
    val stepIndex: Long
)

data class ParsedOtpAuth(
    val issuer: String,
    val accountName: String,
    val secret: String,
    val algorithm: String,
    val digits: Int,
    val period: Int
)

object TotpEngine {
    private const val BASE32_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567"
    private val BASE32_REGEX = Regex("^[A-Z2-7=]+$")
    private val secureRandom = SecureRandom()

    fun normalizeSecret(input: String): String =
        input.replace(Regex("[\\s\\-_]"), "").uppercase()

    fun isValidBase32(secret: String): Boolean {
        val cleaned = normalizeSecret(secret)
        return cleaned.length in FieldLimits.SECRET_MIN..FieldLimits.SECRET_MAX &&
            BASE32_REGEX.matches(cleaned)
    }

    fun base32ToBytes(input: String): ByteArray {
        val cleaned = normalizeSecret(input).trimEnd('=')
        require(cleaned.isNotEmpty()) { "Empty Base32 secret" }
        var bits = 0
        var value = 0
        val out = ArrayList<Byte>(cleaned.length)
        for (ch in cleaned) {
            val idx = BASE32_ALPHABET.indexOf(ch)
            require(idx >= 0) { "Invalid Base32 character: $ch" }
            value = (value shl 5) or idx
            bits += 5
            if (bits >= 8) {
                out.add(((value ushr (bits - 8)) and 0xFF).toByte())
                bits -= 8
            }
        }
        return out.toByteArray()
    }

    fun generateRandomBase32Secret(length: Int = 32): String {
        val sb = StringBuilder(length)
        repeat(length) {
            sb.append(BASE32_ALPHABET[secureRandom.nextInt(BASE32_ALPHABET.length)])
        }
        return sb.toString()
    }

    fun generateTotpCode(
        secret: String,
        algorithm: String = "SHA-1",
        digits: Int = 6,
        period: Int = 30,
        timestampMs: Long = System.currentTimeMillis()
    ): String {
        val keyBytes = base32ToBytes(secret)
        val safePeriod = if (period == 60) 60 else 30
        val safeDigits = if (digits == 8) 8 else 6
        val counter = floor(timestampMs / 1000.0 / safePeriod).toLong()
        val counterBytes = ByteBuffer.allocate(8).putLong(counter).array()

        val jcaAlgo = when (algorithm.uppercase()) {
            "SHA-256", "SHA256" -> "HmacSHA256"
            "SHA-512", "SHA512" -> "HmacSHA512"
            else -> "HmacSHA1"
        }

        val mac = Mac.getInstance(jcaAlgo)
        mac.init(SecretKeySpec(keyBytes, jcaAlgo))
        val hmac = mac.doFinal(counterBytes)

        val offset = hmac.last().toInt() and 0x0F
        val binary = ((hmac[offset].toInt() and 0x7F) shl 24) or
            ((hmac[offset + 1].toInt() and 0xFF) shl 16) or
            ((hmac[offset + 2].toInt() and 0xFF) shl 8) or
            (hmac[offset + 3].toInt() and 0xFF)

        val modulo = if (safeDigits == 8) 100_000_000 else 1_000_000
        return (binary % modulo).toString().padStart(safeDigits, '0')
    }

    fun formatTotpCode(code: String): String = when (code.length) {
        6 -> "${code.substring(0, 3)} ${code.substring(3)}"
        8 -> "${code.substring(0, 4)} ${code.substring(4)}"
        else -> code
    }

    fun formatSecretGrouped(secret: String): String =
        normalizeSecret(secret).chunked(4).joinToString(" ")

    fun getPeriodProgress(period: Int, timestampMs: Long = System.currentTimeMillis()): PeriodProgress {
        val safePeriod = if (period == 60) 60 else 30
        val totalSeconds = timestampMs / 1000.0
        val elapsed = totalSeconds % safePeriod
        val remaining = max(0.0, safePeriod - elapsed)
        return PeriodProgress(
            remainingSeconds = remaining,
            remainingInt = ceil(remaining).toInt(),
            fractionRemaining = max(0f, min(1f, (remaining / safePeriod).toFloat())),
            stepIndex = floor(totalSeconds / safePeriod).toLong()
        )
    }

    fun buildOtpAuthUri(
        issuer: String,
        accountName: String,
        secret: String,
        algorithm: String = "SHA-1",
        digits: Int = 6,
        period: Int = 30
    ): String {
        val cleanIssuer = issuer.trim()
        val cleanAccount = accountName.trim()
        val label = if (cleanIssuer.isNotEmpty()) {
            "${URLEncoder.encode(cleanIssuer, "UTF-8")}:${URLEncoder.encode(cleanAccount, "UTF-8")}"
        } else {
            URLEncoder.encode(cleanAccount, "UTF-8")
        }
        val algoParam = algorithm.replace("-", "")
        val safeSecret = normalizeSecret(secret)
        val effIssuer = URLEncoder.encode(cleanIssuer.ifEmpty { cleanAccount }, "UTF-8")
        return "otpauth://totp/$label?secret=$safeSecret&issuer=$effIssuer&algorithm=$algoParam&digits=$digits&period=$period"
    }

    fun parseOtpAuthUri(rawUri: String): ParsedOtpAuth {
        val trimmed = rawUri.trim()
        require(trimmed.lowercase().startsWith("otpauth://totp/")) {
            "URI must start with otpauth://totp/"
        }
        val uri = Uri.parse(trimmed)
        val secret = normalizeSecret(uri.getQueryParameter("secret") ?: "")
        require(secret.length >= FieldLimits.SECRET_MIN && BASE32_REGEX.matches(secret)) {
            "Missing or invalid Base32 secret in URI."
        }
        val rawPath = URLDecoder.decode((uri.encodedPath ?: "").trimStart('/'), "UTF-8")
        var labelIssuer = ""
        var accountName = rawPath
        val colonIdx = rawPath.indexOf(':')
        if (colonIdx >= 0) {
            labelIssuer = rawPath.substring(0, colonIdx).trim()
            accountName = rawPath.substring(colonIdx + 1).trim()
        }
        val issuer = (uri.getQueryParameter("issuer")?.trim()?.ifEmpty { null }
            ?: labelIssuer.ifEmpty { "Unknown Service" }).take(FieldLimits.ISSUER_MAX)
        val finalAccount = accountName.ifEmpty { issuer }.take(FieldLimits.ACCOUNT_NAME_MAX)
        val rawAlgo = (uri.getQueryParameter("algorithm") ?: "SHA1").uppercase().replace(Regex("[^A-Z0-9]"), "")
        val algorithm = when (rawAlgo) {
            "SHA256" -> "SHA-256"
            "SHA512" -> "SHA-512"
            else -> "SHA-1"
        }.let { if (VALID_ALGORITHMS.contains(it)) it else "SHA-1" }
        val digitsNum = uri.getQueryParameter("digits")?.toIntOrNull() ?: 6
        val digits = if (VALID_DIGITS.contains(digitsNum)) digitsNum else 6
        val periodNum = uri.getQueryParameter("period")?.toIntOrNull() ?: 30
        val period = if (VALID_PERIODS.contains(periodNum)) periodNum else 30
        return ParsedOtpAuth(issuer, finalAccount, secret, algorithm, digits, period)
    }

    fun generateQrBitmap(content: String, sizePx: Int = 560): Bitmap? = try {
        val hints = mapOf(
            EncodeHintType.MARGIN to 2,
            EncodeHintType.CHARACTER_SET to "UTF-8"
        )
        val matrix = QRCodeWriter().encode(content, BarcodeFormat.QR_CODE, sizePx, sizePx, hints)
        val bmp = Bitmap.createBitmap(sizePx, sizePx, Bitmap.Config.ARGB_8888)
        for (x in 0 until sizePx) {
            for (y in 0 until sizePx) {
                bmp.setPixel(x, y, if (matrix.get(x, y)) Color.BLACK else Color.WHITE)
            }
        }
        bmp
    } catch (_: Exception) {
        null
    }
}
