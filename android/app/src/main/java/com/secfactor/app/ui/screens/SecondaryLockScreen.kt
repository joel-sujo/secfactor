package com.secfactor.app.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.border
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.secfactor.app.crypto.TotpEngine
import com.secfactor.app.data.FieldLimits
import com.secfactor.app.data.UserProfile
import com.secfactor.app.ui.components.CountdownRing
import com.secfactor.app.ui.theme.SecColors

@Composable
fun SecondaryLockScreen(
    profile: UserProfile,
    nowMs: Long,
    busy: Boolean,
    error: String?,
    cooldownUntilMs: Long,
    onUnlock: (pin: String, totp: String) -> Unit,
    onSignOut: () -> Unit
) {
    var pin by remember { mutableStateOf("") }
    var totp by remember { mutableStateOf("") }
    var showPin by remember { mutableStateOf(false) }

    val coolingDown = nowMs < cooldownUntilMs
    val remainingSec = if (coolingDown) ((cooldownUntilMs - nowMs) / 1000L).coerceAtLeast(1L) else 0L
    val progress = TotpEngine.getPeriodProgress(30, nowMs)
    val canSubmit = !busy && !coolingDown &&
        (!profile.hasSecondaryPin || pin.length >= FieldLimits.SECONDARY_PIN_MIN) &&
        (!profile.hasSecondaryTotp || totp.length == 6)

    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(SecColors.Bg)
            .safeDrawingPadding()
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(20.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(20.dp))
                .padding(22.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(SecColors.Cyan.copy(alpha = 0.14f)),
                contentAlignment = Alignment.Center
            ) {
                Icon(Icons.Rounded.Lock, contentDescription = null, tint = SecColors.Cyan, modifier = Modifier.size(28.dp))
            }

            Text("Vault locked", color = Color.White, fontSize = 20.sp, fontWeight = FontWeight.Bold)
            Text(
                when {
                    profile.hasSecondaryPin && profile.hasSecondaryTotp -> "Enter your secondary password and 6-digit 2FA code to unlock."
                    profile.hasSecondaryPin -> "Enter your secondary password to unlock your vault."
                    else -> "Enter your 6-digit 2FA code to unlock your vault."
                },
                color = SecColors.TextMuted,
                fontSize = 13.sp,
                textAlign = TextAlign.Center
            )

            error?.let {
                Box(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SecColors.Danger.copy(alpha = 0.12f))
                        .border(1.dp, SecColors.Danger.copy(alpha = 0.4f), RoundedCornerShape(10.dp))
                        .padding(10.dp)
                ) { Text(it, color = SecColors.DangerLight, fontSize = 12.sp) }
            }

            if (profile.hasSecondaryPin) {
                OutlinedTextField(
                    value = pin,
                    onValueChange = { s -> pin = s.filter { it.isDigit() }.take(FieldLimits.SECONDARY_PIN_MAX) },
                    label = { Text("Secondary password") },
                    singleLine = true,
                    visualTransformation = if (showPin) VisualTransformation.None else PasswordVisualTransformation(),
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                    trailingIcon = {
                        IconButton(onClick = { showPin = !showPin }) {
                            Icon(if (showPin) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, contentDescription = "Toggle password visibility")
                        }
                    },
                    modifier = Modifier.fillMaxWidth()
                )
            }

            if (profile.hasSecondaryTotp) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("30s 6-digit 2FA code", color = SecColors.TextSecondary, fontSize = 12.sp)
                    CountdownRing(progress.remainingInt, progress.fractionRemaining, size = 28.dp, strokeWidth = 2.5.dp)
                }
                OutlinedTextField(
                    value = totp,
                    onValueChange = { s -> totp = s.filter { it.isDigit() }.take(6) },
                    placeholder = { Text("000000", fontFamily = FontFamily.Monospace) },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                    textStyle = androidx.compose.ui.text.TextStyle(
                        fontFamily = FontFamily.Monospace,
                        fontSize = 20.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 6.sp,
                        textAlign = TextAlign.Center
                    ),
                    modifier = Modifier.fillMaxWidth()
                )
            }

            Button(
                onClick = { onUnlock(pin, totp) },
                enabled = canSubmit,
                colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth().height(48.dp)
            ) {
                if (busy) {
                    CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color(0xFF04131D))
                } else {
                    Text(if (coolingDown) "Wait ${remainingSec}s" else "Unlock vault", fontWeight = FontWeight.SemiBold)
                }
            }

            OutlinedButton(
                onClick = onSignOut,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) { Text("Sign out", color = SecColors.TextSecondary) }
        }
    }
}
