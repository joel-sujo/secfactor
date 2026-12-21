package com.secfactor.app.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Canvas
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Close
import androidx.compose.material.icons.rounded.Schedule
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.geometry.Offset
import androidx.compose.ui.geometry.Size
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.StrokeCap
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.graphics.drawscope.Stroke
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.Dp
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.secfactor.app.data.AUTO_LOCK_STEPS
import com.secfactor.app.data.autoLockSecondsToStep
import com.secfactor.app.data.formatAutoLockDuration
import com.secfactor.app.ui.FullscreenQrData
import com.secfactor.app.ui.theme.SecColors
import com.secfactor.app.ui.theme.parseHexColor
import kotlinx.coroutines.launch
import kotlin.math.roundToInt

@Composable
fun CountdownRing(
    remainingSeconds: Int,
    fraction: Float,
    size: Dp = 32.dp,
    strokeWidth: Dp = 3.dp
) {
    val color = when {
        remainingSeconds <= 5 -> SecColors.Danger
        remainingSeconds <= 10 -> SecColors.Amber
        else -> SecColors.Cyan
    }
    Box(modifier = Modifier.size(size), contentAlignment = Alignment.Center) {
        Canvas(modifier = Modifier.fillMaxSize()) {
            val stroke = strokeWidth.toPx()
            val inset = stroke / 2f
            val arcSize = Size(this.size.width - stroke, this.size.height - stroke)
            drawArc(
                color = Color(0xFF1E293B),
                startAngle = 0f,
                sweepAngle = 360f,
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
            drawArc(
                color = color,
                startAngle = -90f,
                sweepAngle = 360f * fraction.coerceIn(0f, 1f),
                useCenter = false,
                topLeft = Offset(inset, inset),
                size = arcSize,
                style = Stroke(width = stroke, cap = StrokeCap.Round)
            )
        }
        Text(
            text = "$remainingSeconds",
            color = color,
            fontSize = 10.sp,
            fontWeight = FontWeight.Bold,
            fontFamily = FontFamily.Monospace
        )
    }
}

@Composable
fun MonogramBadge(label: String, hexColor: String, size: Dp = 40.dp) {
    val accent = parseHexColor(hexColor)
    val initials = label.trim().split(Regex("\\s+")).mapNotNull { it.firstOrNull()?.uppercaseChar() }
        .take(2).joinToString("").ifEmpty { "2F" }
    Box(
        modifier = Modifier
            .size(size)
            .clip(CircleShape)
            .background(accent.copy(alpha = 0.16f)),
        contentAlignment = Alignment.Center
    ) {
        Text(text = initials, color = accent, fontSize = 12.sp, fontWeight = FontWeight.Bold)
    }
}

@Composable
fun InlineConfirmRow(
    visible: Boolean,
    prompt: String,
    busy: Boolean,
    onCancel: () -> Unit,
    onConfirm: () -> Unit
) {
    AnimatedVisibility(
        visible = visible,
        enter = expandVertically() + fadeIn(),
        exit = shrinkVertically() + fadeOut()
    ) {
        Column(modifier = Modifier.fillMaxWidth().background(SecColors.Danger.copy(alpha = 0.08f))) {
            HorizontalDivider(color = SecColors.Danger.copy(alpha = 0.25f))
            Row(
                modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 10.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Text(
                    text = prompt,
                    color = SecColors.DangerLight,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.Medium,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis,
                    modifier = Modifier.weight(1f).padding(end = 10.dp)
                )
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedButton(
                        onClick = onCancel,
                        enabled = !busy,
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) { Text("Cancel", fontSize = 12.sp, color = SecColors.TextSecondary) }
                    Button(
                        onClick = onConfirm,
                        enabled = !busy,
                        colors = ButtonDefaults.buttonColors(containerColor = SecColors.Danger),
                        shape = RoundedCornerShape(10.dp),
                        contentPadding = androidx.compose.foundation.layout.PaddingValues(horizontal = 12.dp, vertical = 6.dp)
                    ) {
                        if (busy) {
                            CircularProgressIndicator(modifier = Modifier.size(13.dp), strokeWidth = 2.dp, color = Color.White)
                            Spacer(Modifier.width(6.dp))
                        }
                        Text(if (busy) "Removing…" else "Remove", fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

@Composable
fun QrFullscreenDialog(data: FullscreenQrData, onDismiss: () -> Unit) {
    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false, dismissOnBackPress = true, dismissOnClickOutside = true)
    ) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(Color(0xF5020612))
                .clickable(onClick = onDismiss)
                .safeDrawingPadding()
        ) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 18.dp, vertical = 18.dp)
                    .align(Alignment.TopCenter),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                    Text(data.title, color = Color.White, fontSize = 17.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    if (data.subtitle.isNotEmpty()) {
                        Text(data.subtitle, color = SecColors.TextMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                }
                Row(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(SecColors.SurfaceRaised)
                        .border(1.dp, SecColors.BorderStrong, RoundedCornerShape(12.dp))
                        .clickable(onClick = onDismiss)
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(6.dp)
                ) {
                    Icon(Icons.Rounded.Close, contentDescription = "Close full-screen QR", tint = Color.White, modifier = Modifier.size(18.dp))
                    Text("Close", color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }
            }

            Column(
                modifier = Modifier.align(Alignment.Center).padding(24.dp),
                horizontalAlignment = Alignment.CenterHorizontally
            ) {
                Surface(shape = RoundedCornerShape(22.dp), color = Color.White, shadowElevation = 16.dp) {
                    Image(
                        bitmap = data.bitmap.asImageBitmap(),
                        contentDescription = "Full-screen QR code",
                        contentScale = ContentScale.Fit,
                        modifier = Modifier.size(290.dp).padding(16.dp)
                    )
                }
                Spacer(Modifier.height(18.dp))
                Text(data.caption, color = SecColors.TextSecondary, fontSize = 13.sp, textAlign = TextAlign.Center)
            }
        }
    }
}

@Composable
fun AutoLockSliderCard(
    autoLockSeconds: Int,
    hasAnyProtection: Boolean,
    onSave: suspend (Int) -> Unit
) {
    var draftStep by remember { mutableIntStateOf(autoLockSecondsToStep(autoLockSeconds)) }
    var busy by remember { mutableStateOf(false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    LaunchedEffect(autoLockSeconds) {
        if (autoLockSeconds > 0) draftStep = autoLockSecondsToStep(autoLockSeconds)
    }

    val scope = androidx.compose.runtime.rememberCoroutineScope()
    val commit: (Int) -> Unit = { secs ->
        errorMsg = null
        busy = true
        scope.launch {
            runCatching { onSave(secs) }
                .onFailure { errorMsg = it.message ?: "Could not save auto-lock." }
            busy = false
        }
    }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(14.dp))
            .background(SecColors.Bg)
            .border(1.dp, SecColors.Border, RoundedCornerShape(14.dp))
            .padding(14.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.Top,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Column(modifier = Modifier.weight(1f).padding(end = 10.dp)) {
                Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                    Icon(Icons.Rounded.Schedule, contentDescription = null, tint = SecColors.Cyan, modifier = Modifier.size(16.dp))
                    Text("Auto-lock on inactivity", color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
                }
                Text(
                    if (hasAnyProtection) "Locks the vault automatically after a period of no activity."
                    else "Saved now and activates once a secondary password or 2FA code is enabled.",
                    color = SecColors.TextMuted,
                    fontSize = 12.sp,
                    modifier = Modifier.padding(top = 2.dp)
                )
            }
            Switch(
                checked = autoLockSeconds > 0,
                enabled = !busy,
                onCheckedChange = { enabled ->
                    commit(if (enabled) AUTO_LOCK_STEPS[draftStep] else 0)
                },
                colors = SwitchDefaults.colors(
                    checkedThumbColor = Color.White,
                    checkedTrackColor = SecColors.Cyan,
                    uncheckedThumbColor = SecColors.TextSecondary,
                    uncheckedTrackColor = SecColors.SurfaceRaised
                )
            )
        }

        errorMsg?.let { Text(it, color = SecColors.DangerLight, fontSize = 12.sp) }

        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text("Lock after", color = SecColors.TextSecondary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                if (busy) CircularProgressIndicator(modifier = Modifier.size(12.dp), strokeWidth = 2.dp, color = SecColors.Cyan)
                Text(
                    text = if (autoLockSeconds > 0) formatAutoLockDuration(AUTO_LOCK_STEPS[draftStep]) else "Off",
                    color = if (autoLockSeconds > 0) SecColors.CyanLight else SecColors.TextDim,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.SemiBold,
                    fontFamily = FontFamily.Monospace
                )
            }
        }

        Slider(
            value = draftStep.toFloat(),
            onValueChange = { draftStep = it.roundToInt().coerceIn(0, AUTO_LOCK_STEPS.lastIndex) },
            onValueChangeFinished = {
                val chosen = AUTO_LOCK_STEPS[draftStep]
                if (chosen != autoLockSeconds) commit(chosen)
            },
            valueRange = 0f..AUTO_LOCK_STEPS.lastIndex.toFloat(),
            steps = AUTO_LOCK_STEPS.size - 2,
            enabled = !busy,
            colors = SliderDefaults.colors(
                thumbColor = Color.White,
                activeTrackColor = SecColors.Cyan,
                inactiveTrackColor = SecColors.Border
            )
        )

        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.SpaceBetween) {
            listOf("30s", "2m", "10m", "30m", "2h").forEach {
                Text(it, color = SecColors.TextDim, fontSize = 11.sp, fontFamily = FontFamily.Monospace)
            }
        }

        if (!hasAnyProtection) {
            Text(
                "Tip: Set a secondary password or 2FA code above to enforce auto-lock.",
                color = SecColors.AmberLight,
                fontSize = 11.sp
            )
        }
    }
}
