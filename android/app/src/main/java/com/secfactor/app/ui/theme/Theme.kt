package com.secfactor.app.ui.theme

import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.ui.graphics.Color

object SecColors {
    val Bg = Color(0xFF08101E)
    val Surface = Color(0xFF0E192D)
    val SurfaceRaised = Color(0xFF12223D)
    val Border = Color(0xFF1E293B)
    val BorderStrong = Color(0xFF334155)
    val Cyan = Color(0xFF06B6D4)
    val CyanLight = Color(0xFF67E8F9)
    val Sky = Color(0xFF0EA5E9)
    val SkyLight = Color(0xFF7DD3FC)
    val Emerald = Color(0xFF10B981)
    val EmeraldLight = Color(0xFF34D399)
    val Amber = Color(0xFFF59E0B)
    val AmberLight = Color(0xFFFCD34D)
    val Danger = Color(0xFFEF4444)
    val DangerLight = Color(0xFFFCA5A5)
    val TextPrimary = Color(0xFFF8FAFC)
    val TextSecondary = Color(0xFFCBD5E1)
    val TextMuted = Color(0xFF94A3B8)
    val TextDim = Color(0xFF64748B)
}

private val SecfactorColorScheme = darkColorScheme(
    primary = SecColors.Cyan,
    onPrimary = Color(0xFF04131D),
    secondary = SecColors.Sky,
    onSecondary = Color(0xFF04131D),
    tertiary = SecColors.Emerald,
    background = SecColors.Bg,
    onBackground = SecColors.TextPrimary,
    surface = SecColors.Surface,
    onSurface = SecColors.TextPrimary,
    surfaceVariant = SecColors.SurfaceRaised,
    onSurfaceVariant = SecColors.TextMuted,
    outline = SecColors.BorderStrong,
    error = SecColors.Danger,
    onError = Color.White
)

@Composable
fun SecfactorTheme(content: @Composable () -> Unit) {
    MaterialTheme(
        colorScheme = SecfactorColorScheme,
        content = content
    )
}

fun parseHexColor(hex: String, fallback: Color = SecColors.Cyan): Color = try {
    Color(android.graphics.Color.parseColor(hex))
} catch (_: Exception) {
    fallback
}
