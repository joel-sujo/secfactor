package com.secfactor.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Archive
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.DeleteForever
import androidx.compose.material.icons.rounded.Devices
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.Lock
import androidx.compose.material.icons.rounded.Logout
import androidx.compose.material.icons.rounded.QrCodeScanner
import androidx.compose.material.icons.rounded.Security
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material.icons.rounded.Warning
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.asImageBitmap
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.secfactor.app.crypto.TotpEngine
import com.secfactor.app.crypto.VaultCrypto
import com.secfactor.app.data.FieldLimits
import com.secfactor.app.data.SessionBindingHelper
import com.secfactor.app.data.UserSession
import com.secfactor.app.ui.AccountSubTab
import com.secfactor.app.ui.FullPageRoute
import com.secfactor.app.ui.FullscreenQrData
import com.secfactor.app.ui.SecfactorUiState
import com.secfactor.app.ui.SecfactorViewModel
import com.secfactor.app.ui.components.AutoLockSliderCard
import com.secfactor.app.ui.components.CountdownRing
import com.secfactor.app.ui.components.MonogramBadge
import com.secfactor.app.ui.theme.SecColors
import kotlinx.coroutines.launch

private fun copyText(ctx: Context, label: String, text: String) {
    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText(label, text))
}

@Composable
fun AccountCenterInlineTab(state: SecfactorUiState, vm: SecfactorViewModel) {
    val ctx = LocalContext.current

    LazyColumn(
        contentPadding = PaddingValues(14.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        // Horizontal sub-tabs inside Account Center
        item {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                val tabs = listOf(
                    AccountSubTab.SIGN_IN to "Sign-in",
                    AccountSubTab.SECURITY to "Security",
                    AccountSubTab.SESSIONS to "Sessions",
                    AccountSubTab.DELETE to "Delete"
                )
                tabs.forEach { (tab, label) ->
                    val active = state.accountSubTab == tab
                    val activeColor = if (tab == AccountSubTab.DELETE) SecColors.Danger else SecColors.Cyan
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(12.dp))
                            .background(if (active) activeColor.copy(alpha = 0.16f) else SecColors.Surface)
                            .border(
                                1.dp,
                                if (active) activeColor.copy(alpha = 0.5f) else SecColors.Border,
                                RoundedCornerShape(12.dp)
                            )
                            .clickable { vm.selectAccountSubTab(tab) }
                            .padding(horizontal = 14.dp, vertical = 9.dp)
                    ) {
                        Text(
                            text = label,
                            color = when {
                                active && tab == AccountSubTab.DELETE -> SecColors.DangerLight
                                active -> SecColors.CyanLight
                                tab == AccountSubTab.DELETE -> SecColors.DangerLight.copy(alpha = 0.75f)
                                else -> SecColors.TextSecondary
                            },
                            fontSize = 13.sp,
                            fontWeight = if (active) FontWeight.SemiBold else FontWeight.Medium
                        )
                    }
                }
            }
        }

        when (state.accountSubTab) {
            AccountSubTab.SIGN_IN -> item { AccountSignInSection(state, vm, ctx) }
            AccountSubTab.SECURITY -> item { AccountSecuritySection(state, vm, ctx) }
            AccountSubTab.SESSIONS -> item { AccountSessionsSection(state, vm) }
            AccountSubTab.DELETE -> item { AccountDeleteSection(vm) }
        }
    }
}

@Composable
private fun AccountSignInSection(state: SecfactorUiState, vm: SecfactorViewModel, ctx: Context) {
    val profile = state.profile
    val providers = state.user?.providerData
        ?.map { it.providerId }
        ?.filter { it != "firebase" }
        ?.distinct()
        ?: emptyList()
    var uidCopied by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Profile card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(12.dp)) {
                MonogramBadge(
                    label = profile.displayName.ifEmpty { profile.email.ifEmpty { "SF" } },
                    hexColor = "#06b6d4",
                    size = 46.dp
                )
                Column(modifier = Modifier.weight(1f)) {
                    Text(
                        text = profile.displayName.ifEmpty { "secfactor user" },
                        color = Color.White,
                        fontSize = 16.sp,
                        fontWeight = FontWeight.SemiBold,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Text(
                        text = profile.email.ifEmpty { "Signed in" },
                        color = SecColors.TextMuted,
                        fontSize = 13.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            HorizontalDivider(color = SecColors.Border)

            Row(
                modifier = Modifier.fillMaxWidth(),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.SpaceBetween
            ) {
                Column(modifier = Modifier.weight(1f).padding(end = 8.dp)) {
                    Text("ACCOUNT UID", color = SecColors.TextDim, fontSize = 10.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = profile.uid.ifEmpty { "—" },
                        color = SecColors.TextSecondary,
                        fontSize = 12.sp,
                        fontFamily = FontFamily.Monospace,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
                IconButton(
                    onClick = {
                        if (profile.uid.isNotEmpty()) {
                            copyText(ctx, "UID", profile.uid)
                            uidCopied = true
                            vm.showToast("UID copied")
                        }
                    }
                ) {
                    Icon(
                        if (uidCopied) Icons.Rounded.Check else Icons.Rounded.ContentCopy,
                        contentDescription = "Copy UID",
                        tint = if (uidCopied) SecColors.EmeraldLight else SecColors.TextMuted,
                        modifier = Modifier.size(18.dp)
                    )
                }
            }

            if (providers.isNotEmpty()) {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), verticalAlignment = Alignment.CenterVertically) {
                    Text("Provider:", color = SecColors.TextDim, fontSize = 12.sp)
                    providers.forEach { p ->
                        val label = when {
                            p.contains("google") -> "Google"
                            p.contains("github") -> "GitHub"
                            else -> p
                        }
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(8.dp))
                                .background(SecColors.SurfaceRaised)
                                .border(1.dp, SecColors.BorderStrong, RoundedCornerShape(8.dp))
                                .padding(horizontal = 10.dp, vertical = 4.dp)
                        ) {
                            Text(label, color = SecColors.TextPrimary, fontSize = 12.sp, fontWeight = FontWeight.Medium)
                        }
                    }
                }
            }
        }

        // Vault tools
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
        ) {
            Text(
                "VAULT TOOLS",
                color = SecColors.TextDim,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 14.dp, top = 12.dp, bottom = 6.dp)
            )
            HorizontalDivider(color = SecColors.Border)
            AccountActionRow(
                icon = Icons.Rounded.QrCodeScanner,
                iconTint = SecColors.Cyan,
                title = "Scan QR code",
                subtitle = "Add a 2FA account with your camera",
                onClick = { vm.openSubView(FullPageRoute.AccountForm(initialTab = "qr"), fromAccount = true) }
            )
            HorizontalDivider(color = SecColors.Border)
            AccountActionRow(
                icon = Icons.Rounded.Archive,
                iconTint = SecColors.Sky,
                title = "Backup & restore",
                subtitle = "Encrypted AES-256-GCM or plain JSON",
                onClick = { vm.openSubView(FullPageRoute.Backup, fromAccount = true) }
            )
            HorizontalDivider(color = SecColors.Border)
            AccountActionRow(
                icon = if (state.privacyBlur) Icons.Rounded.Visibility else Icons.Rounded.VisibilityOff,
                iconTint = if (state.privacyBlur) SecColors.EmeraldLight else SecColors.TextSecondary,
                title = if (state.privacyBlur) "Show codes & secrets" else "Hide codes & secrets",
                subtitle = if (state.privacyBlur) "Currently hidden across vault" else "Mask sensitive values on screen",
                onClick = { vm.togglePrivacyBlur() }
            )
            if (profile.hasAnyProtection) {
                HorizontalDivider(color = SecColors.Border)
                AccountActionRow(
                    icon = Icons.Rounded.Lock,
                    iconTint = SecColors.AmberLight,
                    title = "Lock vault now",
                    subtitle = "Require secondary verification immediately",
                    onClick = { vm.lockVault(dueToInactivity = false) }
                )
            }
        }

        // Sign out
        OutlinedButton(
            onClick = { vm.signOut() },
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth().height(48.dp)
        ) {
            Icon(Icons.Rounded.Logout, contentDescription = null, tint = SecColors.TextSecondary, modifier = Modifier.size(18.dp))
            Spacer(Modifier.width(8.dp))
            Text("Sign out", color = SecColors.TextSecondary, fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
        }
    }
}

@Composable
private fun AccountActionRow(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    iconTint: Color,
    title: String,
    subtitle: String,
    onClick: () -> Unit
) {
    Row(
        modifier = Modifier
            .fillMaxWidth()
            .clickable(onClick = onClick)
            .padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(RoundedCornerShape(10.dp))
                .background(iconTint.copy(alpha = 0.14f)),
            contentAlignment = Alignment.Center
        ) {
            Icon(icon, contentDescription = null, tint = iconTint, modifier = Modifier.size(19.dp))
        }
        Column(modifier = Modifier.weight(1f)) {
            Text(title, color = Color.White, fontSize = 14.sp, fontWeight = FontWeight.Medium)
            Text(subtitle, color = SecColors.TextMuted, fontSize = 12.sp)
        }
    }
}

@Composable
private fun AccountSecuritySection(state: SecfactorUiState, vm: SecfactorViewModel, ctx: Context) {
    val profile = state.profile
    val scope = rememberCoroutineScope()

    // Secondary PIN state
    var pinInput by remember { mutableStateOf("") }
    var pinConfirm by remember { mutableStateOf("") }
    var pinShow by remember { mutableStateOf(false) }
    var pinBusy by remember { mutableStateOf(false) }
    var pinErr by remember { mutableStateOf<String?>(null) }
    var confirmRemovePin by remember { mutableStateOf(false) }

    // Secondary 2FA setup state
    var setupSecret by remember { mutableStateOf<String?>(null) }
    var setupCode by remember { mutableStateOf("") }
    var totpBusy by remember { mutableStateOf(false) }
    var totpErr by remember { mutableStateOf<String?>(null) }
    var confirmDisableTotp by remember { mutableStateOf(false) }
    val p30 = TotpEngine.getPeriodProgress(30, state.nowMs)

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        // Secondary Password Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Key, contentDescription = null, tint = SecColors.Cyan, modifier = Modifier.size(18.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text("Secondary password", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        if (profile.hasSecondaryPin) "Active · digits-only vault lock (${FieldLimits.SECONDARY_PIN_MIN}+ digits)"
                        else "Optional digits-only PIN required before opening your vault",
                        color = SecColors.TextMuted,
                        fontSize = 12.sp
                    )
                }
                if (profile.hasSecondaryPin) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(SecColors.Emerald.copy(alpha = 0.14f))
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                    ) { Text("On", color = SecColors.EmeraldLight, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                }
            }

            pinErr?.let { Text(it, color = SecColors.DangerLight, fontSize = 12.sp) }

            OutlinedTextField(
                value = pinInput,
                onValueChange = { s -> pinInput = s.filter { it.isDigit() }.take(FieldLimits.SECONDARY_PIN_MAX); pinErr = null },
                label = { Text(if (profile.hasSecondaryPin) "New secondary password" else "Secondary password") },
                singleLine = true,
                visualTransformation = if (pinShow) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                trailingIcon = {
                    IconButton(onClick = { pinShow = !pinShow }) {
                        Icon(if (pinShow) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, contentDescription = "Show PIN")
                    }
                },
                modifier = Modifier.fillMaxWidth()
            )
            OutlinedTextField(
                value = pinConfirm,
                onValueChange = { s -> pinConfirm = s.filter { it.isDigit() }.take(FieldLimits.SECONDARY_PIN_MAX); pinErr = null },
                label = { Text("Confirm secondary password") },
                singleLine = true,
                visualTransformation = if (pinShow) VisualTransformation.None else PasswordVisualTransformation(),
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.NumberPassword),
                modifier = Modifier.fillMaxWidth()
            )

            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                Button(
                    onClick = {
                        val err = VaultCrypto.validateSecondaryPin(pinInput)
                        if (err != null) { pinErr = err; return@Button }
                        if (pinInput != pinConfirm) { pinErr = "Passwords do not match."; return@Button }
                        pinBusy = true
                        pinErr = null
                        scope.launch {
                            runCatching { vm.saveSecondaryPin(pinInput) }
                                .onSuccess { pinInput = ""; pinConfirm = ""; confirmRemovePin = false }
                                .onFailure { pinErr = it.message ?: "Failed to save secondary password." }
                            pinBusy = false
                        }
                    },
                    enabled = !pinBusy && pinInput.isNotEmpty(),
                    colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                    shape = RoundedCornerShape(12.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (pinBusy) CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Color(0xFF04131D))
                    else Text(if (profile.hasSecondaryPin) "Update" else "Save password", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                }

                if (profile.hasSecondaryPin) {
                    OutlinedButton(
                        onClick = { confirmRemovePin = !confirmRemovePin },
                        enabled = !pinBusy,
                        shape = RoundedCornerShape(12.dp)
                    ) { Text("Remove", color = SecColors.DangerLight, fontSize = 13.sp) }
                }
            }

            AnimatedVisibility(visible = confirmRemovePin, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(10.dp))
                        .background(SecColors.Danger.copy(alpha = 0.1f))
                        .padding(10.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Remove secondary password?", color = SecColors.DangerLight, fontSize = 12.sp, modifier = Modifier.weight(1f))
                    Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                        OutlinedButton(onClick = { confirmRemovePin = false }, shape = RoundedCornerShape(8.dp)) {
                            Text("Cancel", fontSize = 12.sp, color = SecColors.TextSecondary)
                        }
                        Button(
                            onClick = {
                                pinBusy = true
                                scope.launch {
                                    runCatching { vm.removeSecondaryPin() }
                                        .onSuccess { confirmRemovePin = false }
                                        .onFailure { pinErr = it.message ?: "Failed to remove." }
                                    pinBusy = false
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Danger),
                            shape = RoundedCornerShape(8.dp)
                        ) { Text("Confirm", fontSize = 12.sp) }
                    }
                }
            }
        }

        // Secondary 2FA Card
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                Icon(Icons.Rounded.Security, contentDescription = null, tint = SecColors.Sky, modifier = Modifier.size(18.dp))
                Column(modifier = Modifier.weight(1f)) {
                    Text("Secondary 2FA code", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        if (profile.hasSecondaryTotp) "Active · 30s 6-digit authenticator lock"
                        else "Require a 6-digit TOTP code from another authenticator",
                        color = SecColors.TextMuted,
                        fontSize = 12.sp
                    )
                }
                if (profile.hasSecondaryTotp) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(8.dp))
                            .background(SecColors.Emerald.copy(alpha = 0.14f))
                            .padding(horizontal = 8.dp, vertical = 3.dp)
                    ) { Text("On", color = SecColors.EmeraldLight, fontSize = 11.sp, fontWeight = FontWeight.SemiBold) }
                }
            }

            totpErr?.let { Text(it, color = SecColors.DangerLight, fontSize = 12.sp) }

            if (setupSecret != null) {
                val sec = setupSecret!!
                val uri = remember(sec, profile.email) {
                    TotpEngine.buildOtpAuthUri(
                        issuer = "secfactor",
                        accountName = profile.email.ifEmpty { "Vault Lock" },
                        secret = sec,
                        algorithm = "SHA-1",
                        digits = 6,
                        period = 30
                    )
                }
                val qrBmp = remember(uri) { TotpEngine.generateQrBitmap(uri, 520) }

                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(SecColors.Bg)
                        .border(1.dp, SecColors.Border, RoundedCornerShape(12.dp))
                        .padding(12.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    qrBmp?.let { bmp ->
                        Surface(
                            shape = RoundedCornerShape(16.dp),
                            color = Color.White,
                            modifier = Modifier.clickable {
                                vm.showFullscreenQr(
                                    FullscreenQrData(
                                        bitmap = bmp,
                                        title = "secfactor Vault Lock",
                                        subtitle = profile.email.ifEmpty { "Secondary 2FA" },
                                        caption = "Scan with an external authenticator app to enable secondary 2FA."
                                    )
                                )
                            }
                        ) {
                            Image(
                                bitmap = bmp.asImageBitmap(),
                                contentDescription = "Secondary 2FA QR",
                                contentScale = ContentScale.Fit,
                                modifier = Modifier.size(180.dp).padding(10.dp)
                            )
                        }
                        OutlinedButton(
                            onClick = {
                                vm.showFullscreenQr(
                                    FullscreenQrData(
                                        bitmap = bmp,
                                        title = "secfactor Vault Lock",
                                        subtitle = profile.email.ifEmpty { "Secondary 2FA" },
                                        caption = "Scan with an external authenticator app to enable secondary 2FA."
                                    )
                                )
                            },
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Rounded.Fullscreen, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Full screen QR", fontSize = 12.sp)
                        }
                    }

                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(SecColors.Surface)
                            .clickable {
                                copyText(ctx, "2FA Secret", sec)
                                vm.showToast("Secret key copied")
                            }
                            .padding(horizontal = 10.dp, vertical = 8.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text(
                            TotpEngine.formatSecretGrouped(sec),
                            color = SecColors.CyanLight,
                            fontSize = 11.sp,
                            fontFamily = FontFamily.Monospace,
                            maxLines = 2,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f)
                        )
                        Icon(Icons.Rounded.ContentCopy, contentDescription = "Copy secret", tint = SecColors.TextMuted, modifier = Modifier.size(16.dp))
                    }

                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Enter 6-digit code to verify", color = SecColors.TextSecondary, fontSize = 12.sp)
                        CountdownRing(p30.remainingInt, p30.fractionRemaining, size = 26.dp, strokeWidth = 2.5.dp)
                    }

                    OutlinedTextField(
                        value = setupCode,
                        onValueChange = { s -> setupCode = s.filter { it.isDigit() }.take(6); totpErr = null },
                        placeholder = { Text("000000", fontFamily = FontFamily.Monospace) },
                        singleLine = true,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                        modifier = Modifier.fillMaxWidth()
                    )

                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(
                            onClick = { setupSecret = null; setupCode = ""; totpErr = null },
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f)
                        ) { Text("Cancel", color = SecColors.TextSecondary, fontSize = 13.sp) }
                        Button(
                            onClick = {
                                if (!VaultCrypto.verifySecondaryTotpCode(sec, setupCode)) {
                                    totpErr = "Code did not match. Check device time and try again."
                                    return@Button
                                }
                                totpBusy = true
                                scope.launch {
                                    runCatching { vm.enableSecondaryTotp(sec) }
                                        .onSuccess { setupSecret = null; setupCode = ""; totpErr = null }
                                        .onFailure { totpErr = it.message ?: "Failed to enable secondary 2FA." }
                                    totpBusy = false
                                }
                            },
                            enabled = !totpBusy && setupCode.length == 6,
                            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Sky),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.weight(1f)
                        ) {
                            if (totpBusy) CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Color(0xFF04131D))
                            else Text("Verify & enable", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            } else {
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                    Button(
                        onClick = {
                            totpErr = null
                            setupCode = ""
                            setupSecret = TotpEngine.generateRandomBase32Secret(32)
                        },
                        enabled = !totpBusy,
                        colors = ButtonDefaults.buttonColors(containerColor = SecColors.Sky),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Text(if (profile.hasSecondaryTotp) "Rotate 2FA" else "Set up 2FA", fontSize = 13.sp, fontWeight = FontWeight.SemiBold)
                    }
                    if (profile.hasSecondaryTotp) {
                        OutlinedButton(
                            onClick = { confirmDisableTotp = !confirmDisableTotp },
                            enabled = !totpBusy,
                            shape = RoundedCornerShape(12.dp)
                        ) { Text("Disable", color = SecColors.DangerLight, fontSize = 13.sp) }
                    }
                }

                AnimatedVisibility(visible = confirmDisableTotp, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(10.dp))
                            .background(SecColors.Danger.copy(alpha = 0.1f))
                            .padding(10.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Disable secondary 2FA?", color = SecColors.DangerLight, fontSize = 12.sp, modifier = Modifier.weight(1f))
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedButton(onClick = { confirmDisableTotp = false }, shape = RoundedCornerShape(8.dp)) {
                                Text("Cancel", fontSize = 12.sp, color = SecColors.TextSecondary)
                            }
                            Button(
                                onClick = {
                                    totpBusy = true
                                    scope.launch {
                                        runCatching { vm.disableSecondaryTotp() }
                                            .onSuccess { confirmDisableTotp = false }
                                            .onFailure { totpErr = it.message ?: "Failed to disable." }
                                        totpBusy = false
                                    }
                                },
                                colors = ButtonDefaults.buttonColors(containerColor = SecColors.Danger),
                                shape = RoundedCornerShape(8.dp)
                            ) { Text("Confirm", fontSize = 12.sp) }
                        }
                    }
                }
            }
        }

        // Auto-lock on inactivity (30s to 2h stepped slider)
        AutoLockSliderCard(
            autoLockSeconds = profile.autoLockSeconds,
            hasAnyProtection = profile.hasAnyProtection,
            onSave = { secs -> vm.saveAutoLockSeconds(secs) }
        )
    }
}

@Composable
private fun AccountSessionsSection(state: SecfactorUiState, vm: SecfactorViewModel) {
    val scope = rememberCoroutineScope()
    var revokingId by remember { mutableStateOf<String?>(null) }
    var revokingAll by remember { mutableStateOf(false) }

    val activeSessions = state.sessions.filter { it.status == "active" }
    val historySessions = state.sessions.filter { it.status != "active" }
    val hasOtherActive = activeSessions.any { it.sessionId != state.currentSessionId }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        if (hasOtherActive) {
            OutlinedButton(
                onClick = {
                    revokingAll = true
                    scope.launch {
                        runCatching { vm.revokeOtherSessions() }
                            .onFailure { vm.showToast(it.message ?: "Failed to revoke sessions") }
                        revokingAll = false
                    }
                },
                enabled = !revokingAll,
                shape = RoundedCornerShape(12.dp),
                modifier = Modifier.fillMaxWidth()
            ) {
                if (revokingAll) CircularProgressIndicator(modifier = Modifier.size(15.dp), strokeWidth = 2.dp, color = SecColors.DangerLight)
                else Text("Revoke all other active sessions", color = SecColors.DangerLight, fontSize = 13.sp, fontWeight = FontWeight.Medium)
            }
        }

        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
        ) {
            Text(
                "ACTIVE SESSIONS (${activeSessions.size})",
                color = SecColors.TextDim,
                fontSize = 11.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.padding(start = 14.dp, top = 12.dp, bottom = 6.dp)
            )
            if (activeSessions.isEmpty()) {
                HorizontalDivider(color = SecColors.Border)
                Text("No active sessions found.", color = SecColors.TextMuted, fontSize = 13.sp, modifier = Modifier.padding(14.dp))
            } else {
                activeSessions.forEach { s ->
                    HorizontalDivider(color = SecColors.Border)
                    SessionRowItem(
                        session = s,
                        isCurrent = s.sessionId == state.currentSessionId,
                        busy = revokingId == s.sessionId,
                        onAction = {
                            revokingId = s.sessionId
                            scope.launch {
                                runCatching { vm.revokeSession(s.sessionId) }
                                    .onFailure { vm.showToast(it.message ?: "Could not revoke session") }
                                revokingId = null
                            }
                        }
                    )
                }
            }
        }

        if (historySessions.isNotEmpty()) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .clip(RoundedCornerShape(16.dp))
                    .background(SecColors.Surface)
                    .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
            ) {
                Text(
                    "RECENT HISTORY (${historySessions.size})",
                    color = SecColors.TextDim,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.SemiBold,
                    modifier = Modifier.padding(start = 14.dp, top = 12.dp, bottom = 6.dp)
                )
                historySessions.forEach { s ->
                    HorizontalDivider(color = SecColors.Border)
                    SessionRowItem(
                        session = s,
                        isCurrent = false,
                        busy = revokingId == s.sessionId,
                        isHistory = true,
                        onAction = {
                            revokingId = s.sessionId
                            scope.launch {
                                runCatching { vm.deleteSessionRecord(s.sessionId) }
                                    .onFailure { vm.showToast(it.message ?: "Could not delete record") }
                                revokingId = null
                            }
                        }
                    )
                }
            }
        }
    }
}

@Composable
private fun SessionRowItem(
    session: UserSession,
    isCurrent: Boolean,
    busy: Boolean,
    isHistory: Boolean = false,
    onAction: () -> Unit
) {
    val lastSeenMs = session.lastSeenAt?.toDate()?.time
    Row(
        modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
        verticalAlignment = Alignment.CenterVertically,
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        Box(
            modifier = Modifier
                .size(36.dp)
                .clip(CircleShape)
                .background(if (isCurrent) SecColors.Cyan.copy(alpha = 0.14f) else SecColors.SurfaceRaised),
            contentAlignment = Alignment.Center
        ) {
            Icon(
                Icons.Rounded.Devices,
                contentDescription = null,
                tint = if (isCurrent) SecColors.Cyan else SecColors.TextMuted,
                modifier = Modifier.size(18.dp)
            )
        }
        Column(modifier = Modifier.weight(1f)) {
            Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                Text(
                    session.deviceLabel.ifEmpty { "Unknown device" },
                    color = Color.White,
                    fontSize = 13.sp,
                    fontWeight = FontWeight.SemiBold,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                if (isCurrent) {
                    Box(
                        modifier = Modifier
                            .clip(RoundedCornerShape(6.dp))
                            .background(SecColors.Cyan.copy(alpha = 0.16f))
                            .padding(horizontal = 6.dp, vertical = 2.dp)
                    ) { Text("This device", color = SecColors.CyanLight, fontSize = 10.sp, fontWeight = FontWeight.SemiBold) }
                }
            }
            Text(
                buildString {
                    append(SessionBindingHelper.formatShortSessionId(session.sessionId))
                    append(" · ")
                    append(SessionBindingHelper.formatRelativeTime(lastSeenMs))
                    if (session.flagReason.isNotEmpty()) append(" · ${session.flagReason}")
                },
                color = if (session.status == "flagged") SecColors.AmberLight else SecColors.TextMuted,
                fontSize = 11.sp,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )
        }
        OutlinedButton(
            onClick = onAction,
            enabled = !busy,
            shape = RoundedCornerShape(10.dp),
            contentPadding = PaddingValues(horizontal = 10.dp, vertical = 6.dp)
        ) {
            if (busy) {
                CircularProgressIndicator(modifier = Modifier.size(12.dp), strokeWidth = 2.dp, color = SecColors.DangerLight)
            } else {
                Text(
                    text = if (isHistory) "Remove" else "Revoke",
                    color = if (isHistory) SecColors.TextSecondary else SecColors.DangerLight,
                    fontSize = 12.sp
                )
            }
        }
    }
}

@Composable
private fun AccountDeleteSection(vm: SecfactorViewModel) {
    val scope = rememberCoroutineScope()
    var confirmText by remember { mutableStateOf("") }
    var busy by remember { mutableStateOf(false) }
    var err by remember { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .clip(RoundedCornerShape(16.dp))
            .background(SecColors.Danger.copy(alpha = 0.08f))
            .border(1.dp, SecColors.Danger.copy(alpha = 0.35f), RoundedCornerShape(16.dp))
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
            Icon(Icons.Rounded.Warning, contentDescription = null, tint = SecColors.DangerLight, modifier = Modifier.size(22.dp))
            Text("Delete account permanently", color = SecColors.DangerLight, fontSize = 16.sp, fontWeight = FontWeight.Bold)
        }
        Text(
            "This immediately deletes your profile, all 2FA tokens, all saved passwords, and all active sessions from Firestore. This cannot be undone.",
            color = SecColors.TextSecondary,
            fontSize = 13.sp
        )
        err?.let { Text(it, color = SecColors.DangerLight, fontSize = 12.sp) }
        OutlinedTextField(
            value = confirmText,
            onValueChange = { confirmText = it; err = null },
            label = { Text("Type DELETE to confirm") },
            singleLine = true,
            modifier = Modifier.fillMaxWidth()
        )
        Button(
            onClick = {
                busy = true
                err = null
                scope.launch {
                    runCatching { vm.deleteAccountImmediately() }
                        .onFailure { err = it.message ?: "Could not delete account. Try signing in again first." }
                    busy = false
                }
            },
            enabled = !busy && confirmText.trim() == "DELETE",
            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Danger),
            shape = RoundedCornerShape(12.dp),
            modifier = Modifier.fillMaxWidth().height(48.dp)
        ) {
            if (busy) {
                CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color.White)
            } else {
                Icon(Icons.Rounded.DeleteForever, contentDescription = null, modifier = Modifier.size(18.dp))
                Spacer(Modifier.width(8.dp))
                Text("Delete account & all data", fontSize = 14.sp, fontWeight = FontWeight.SemiBold)
            }
        }
    }
}
