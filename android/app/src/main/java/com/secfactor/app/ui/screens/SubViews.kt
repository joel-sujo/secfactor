package com.secfactor.app.ui.screens

import android.Manifest
import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageAnalysis
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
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
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.WindowInsetsSides
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.only
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.windowInsetsPadding
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.AutoAwesome
import androidx.compose.material.icons.rounded.CameraAlt
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Download
import androidx.compose.material.icons.rounded.Fullscreen
import androidx.compose.material.icons.rounded.Upload
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Slider
import androidx.compose.material3.SliderDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Switch
import androidx.compose.material3.SwitchDefaults
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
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
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.common.InputImage
import com.secfactor.app.crypto.TotpEngine
import com.secfactor.app.crypto.VaultCrypto
import com.secfactor.app.data.ACCENT_COLORS
import com.secfactor.app.data.DEFAULT_CATEGORIES
import com.secfactor.app.data.DecryptedBackupAccount
import com.secfactor.app.data.FieldLimits
import com.secfactor.app.data.ISSUER_PRESETS
import com.secfactor.app.data.PasswordEntry
import com.secfactor.app.data.PasswordEntryInput
import com.secfactor.app.data.TotpAccount
import com.secfactor.app.data.TotpAccountInput
import com.secfactor.app.data.VALID_ALGORITHMS
import com.secfactor.app.data.VALID_DIGITS
import com.secfactor.app.data.VALID_PERIODS
import com.secfactor.app.ui.FullscreenQrData
import com.secfactor.app.ui.SecfactorUiState
import com.secfactor.app.ui.SecfactorViewModel
import com.secfactor.app.ui.components.CountdownRing
import com.secfactor.app.ui.theme.SecColors
import com.secfactor.app.ui.theme.parseHexColor
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.util.concurrent.Executors
import kotlin.math.roundToInt

private fun copyClip(ctx: Context, label: String, text: String) {
    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText(label, text))
}

@Composable
private fun SubViewTopBar(title: String, subtitle: String? = null, onBack: () -> Unit) {
    Column(
        modifier = Modifier
            .fillMaxWidth()
            .background(SecColors.Bg)
            .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))
    ) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 8.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            IconButton(onClick = onBack) {
                Icon(Icons.AutoMirrored.Rounded.ArrowBack, contentDescription = "Back", tint = Color.White)
            }
            Column(modifier = Modifier.weight(1f).padding(end = 12.dp)) {
                Text(title, color = Color.White, fontSize = 18.sp, fontWeight = FontWeight.Bold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                if (!subtitle.isNullOrEmpty()) {
                    Text(subtitle, color = SecColors.TextMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }
        }
        HorizontalDivider(color = SecColors.Border)
    }
}

@Composable
private fun ColorSwatchRow(selectedHex: String, onSelect: (String) -> Unit) {
    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
        ACCENT_COLORS.forEach { hex ->
            val selected = hex.equals(selectedHex, ignoreCase = true)
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(CircleShape)
                    .background(parseHexColor(hex))
                    .border(if (selected) 2.5.dp else 0.dp, if (selected) Color.White else Color.Transparent, CircleShape)
                    .clickable { onSelect(hex) },
                contentAlignment = Alignment.Center
            ) {
                if (selected) Icon(Icons.Rounded.Check, contentDescription = null, tint = Color.White, modifier = Modifier.size(16.dp))
            }
        }
    }
}

// --- 1. Add / Edit 2FA Account Screen (Manual + CameraX ML Kit QR + Paste URI) ---

@Composable
fun AccountFormScreen(
    editing: TotpAccount?,
    initialTab: String,
    state: SecfactorUiState,
    vm: SecfactorViewModel,
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var mode by remember { mutableStateOf(if (editing != null) "manual" else initialTab) }

    var issuer by remember { mutableStateOf(editing?.issuer ?: "") }
    var accountName by remember { mutableStateOf(editing?.accountName ?: "") }
    var secret by remember { mutableStateOf(editing?.secret ?: "") }
    var algorithm by remember { mutableStateOf(editing?.algorithm ?: "SHA-1") }
    var digits by remember { mutableIntStateOf(editing?.digits ?: 6) }
    var period by remember { mutableIntStateOf(editing?.period ?: 30) }
    var category by remember { mutableStateOf(editing?.category ?: "General") }
    var notes by remember { mutableStateOf(editing?.notes ?: "") }
    var accentColor by remember { mutableStateOf(editing?.accentColor ?: "#06b6d4") }
    var pinned by remember { mutableStateOf(editing?.pinned ?: false) }

    var uriPaste by remember { mutableStateOf("") }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    val previewCode = remember(secret, algorithm, digits, period, state.nowMs) {
        val norm = TotpEngine.normalizeSecret(secret)
        if (TotpEngine.isValidBase32(norm)) {
            runCatching { TotpEngine.generateTotpCode(norm, algorithm, digits, period, state.nowMs) }.getOrNull()
        } else null
    }
    val progress = TotpEngine.getPeriodProgress(period, state.nowMs)

    Scaffold(
        containerColor = SecColors.Bg,
        topBar = {
            SubViewTopBar(
                title = if (editing != null) "Edit 2FA account" else "Add 2FA account",
                subtitle = if (editing != null) editing.issuer else "Manual key, QR scan, or otpauth URI",
                onBack = onBack
            )
        }
    ) { pad ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(pad),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            if (editing == null) {
                item {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        listOf("manual" to "Manual", "qr" to "Scan QR", "uri" to "Paste URI").forEach { (key, label) ->
                            FilterChip(
                                selected = mode == key,
                                onClick = { mode = key; errorMsg = null },
                                label = { Text(label, fontSize = 12.sp) },
                                colors = FilterChipDefaults.filterChipColors(
                                    selectedContainerColor = SecColors.Cyan.copy(alpha = 0.2f),
                                    selectedLabelColor = SecColors.CyanLight
                                ),
                                modifier = Modifier.weight(1f)
                            )
                        }
                    }
                }
            }

            errorMsg?.let { err ->
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(SecColors.Danger.copy(alpha = 0.12f))
                            .border(1.dp, SecColors.Danger.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) { Text(err, color = SecColors.DangerLight, fontSize = 13.sp) }
                }
            }

            when (mode) {
                "qr" -> item {
                    CameraQrScannerBox(
                        onQrDetected = { raw ->
                            try {
                                val parsed = TotpEngine.parseOtpAuthUri(raw)
                                issuer = parsed.issuer
                                accountName = parsed.accountName
                                secret = parsed.secret
                                algorithm = parsed.algorithm
                                digits = parsed.digits
                                period = parsed.period
                                errorMsg = null
                                mode = "manual"
                                vm.showToast("QR code scanned")
                            } catch (e: Exception) {
                                errorMsg = e.message ?: "Not a valid otpauth://totp QR code."
                            }
                        }
                    )
                }

                "uri" -> item {
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        OutlinedTextField(
                            value = uriPaste,
                            onValueChange = { uriPaste = it; errorMsg = null },
                            label = { Text("otpauth://totp/ URI") },
                            placeholder = { Text("otpauth://totp/GitHub:alice?secret=...") },
                            minLines = 3,
                            maxLines = 5,
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = {
                                try {
                                    val parsed = TotpEngine.parseOtpAuthUri(uriPaste)
                                    issuer = parsed.issuer
                                    accountName = parsed.accountName
                                    secret = parsed.secret
                                    algorithm = parsed.algorithm
                                    digits = parsed.digits
                                    period = parsed.period
                                    errorMsg = null
                                    mode = "manual"
                                    vm.showToast("URI parsed")
                                } catch (e: Exception) {
                                    errorMsg = e.message ?: "Invalid otpauth:// URI."
                                }
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Parse URI", fontWeight = FontWeight.SemiBold) }
                    }
                }

                else -> {
                    if (editing == null) {
                        item {
                            Text("QUICK PRESETS", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                            Spacer(Modifier.height(6.dp))
                            Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                                ISSUER_PRESETS.forEach { preset ->
                                    FilterChip(
                                        selected = issuer.equals(preset.issuer, ignoreCase = true),
                                        onClick = {
                                            issuer = preset.issuer
                                            category = preset.category
                                            accentColor = preset.accentColor
                                        },
                                        label = { Text(preset.issuer, fontSize = 12.sp) }
                                    )
                                }
                            }
                        }
                    }

                    item {
                        OutlinedTextField(
                            value = issuer,
                            onValueChange = { issuer = it.take(FieldLimits.ISSUER_MAX); errorMsg = null },
                            label = { Text("Issuer / service") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    item {
                        OutlinedTextField(
                            value = accountName,
                            onValueChange = { accountName = it.take(FieldLimits.ACCOUNT_NAME_MAX); errorMsg = null },
                            label = { Text("Account name / email") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    item {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            OutlinedTextField(
                                value = secret,
                                onValueChange = { secret = it.take(FieldLimits.SECRET_MAX); errorMsg = null },
                                label = { Text("Base32 secret key") },
                                singleLine = true,
                                trailingIcon = {
                                    IconButton(onClick = { secret = TotpEngine.generateRandomBase32Secret(32) }) {
                                        Icon(Icons.Rounded.AutoAwesome, contentDescription = "Generate random secret", tint = SecColors.Cyan)
                                    }
                                },
                                textStyle = androidx.compose.ui.text.TextStyle(fontFamily = FontFamily.Monospace),
                                modifier = Modifier.fillMaxWidth()
                            )
                            previewCode?.let { code ->
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .clip(RoundedCornerShape(12.dp))
                                        .background(SecColors.Surface)
                                        .border(1.dp, SecColors.Cyan.copy(alpha = 0.35f), RoundedCornerShape(12.dp))
                                        .padding(horizontal = 14.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column {
                                        Text("LIVE PREVIEW", color = SecColors.TextDim, fontSize = 10.sp)
                                        Text(TotpEngine.formatTotpCode(code), color = SecColors.CyanLight, fontSize = 22.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                                    }
                                    CountdownRing(progress.remainingInt, progress.fractionRemaining)
                                }
                            }
                        }
                    }

                    item {
                        Text("CATEGORY", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(4.dp))
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                            DEFAULT_CATEGORIES.forEach { cat ->
                                FilterChip(selected = category == cat, onClick = { category = cat }, label = { Text(cat, fontSize = 12.sp) })
                            }
                        }
                    }

                    item {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                            Column(modifier = Modifier.weight(1f)) {
                                Text("DIGITS", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    VALID_DIGITS.forEach { d ->
                                        FilterChip(selected = digits == d, onClick = { digits = d }, label = { Text("$d") })
                                    }
                                }
                            }
                            Column(modifier = Modifier.weight(1f)) {
                                Text("PERIOD", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    VALID_PERIODS.forEach { p ->
                                        FilterChip(selected = period == p, onClick = { period = p }, label = { Text("${p}s") })
                                    }
                                }
                            }
                        }
                    }

                    item {
                        Text("ALGORITHM", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            VALID_ALGORITHMS.forEach { a ->
                                FilterChip(selected = algorithm == a, onClick = { algorithm = a }, label = { Text(a, fontSize = 12.sp) })
                            }
                        }
                    }

                    item {
                        Text("ACCENT COLOR", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        Spacer(Modifier.height(6.dp))
                        ColorSwatchRow(accentColor) { accentColor = it }
                    }

                    item {
                        OutlinedTextField(
                            value = notes,
                            onValueChange = { notes = it.take(FieldLimits.NOTES_MAX) },
                            label = { Text("Notes (optional)") },
                            minLines = 2,
                            maxLines = 4,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    item {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.SpaceBetween
                        ) {
                            Text("Pin to top of vault", color = SecColors.TextSecondary, fontSize = 14.sp)
                            Switch(
                                checked = pinned,
                                onCheckedChange = { pinned = it },
                                colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = SecColors.Cyan)
                            )
                        }
                    }

                    item {
                        Button(
                            onClick = {
                                val cleanIssuer = issuer.trim()
                                val cleanAccount = accountName.trim()
                                val cleanSecret = TotpEngine.normalizeSecret(secret)
                                if (cleanIssuer.isEmpty()) { errorMsg = "Issuer is required."; return@Button }
                                if (cleanAccount.isEmpty()) { errorMsg = "Account name is required."; return@Button }
                                if (!TotpEngine.isValidBase32(cleanSecret)) {
                                    errorMsg = "Enter a valid Base32 secret key (${FieldLimits.SECRET_MIN}+ chars, A–Z & 2–7)."
                                    return@Button
                                }
                                saving = true
                                errorMsg = null
                                scope.launch {
                                    runCatching {
                                        vm.saveAccount(
                                            TotpAccountInput(
                                                issuer = cleanIssuer,
                                                accountName = cleanAccount,
                                                secret = cleanSecret,
                                                algorithm = algorithm,
                                                digits = digits,
                                                period = period,
                                                category = category,
                                                notes = notes.trim(),
                                                accentColor = accentColor,
                                                pinned = pinned
                                            ),
                                            editingId = editing?.id
                                        )
                                    }.onFailure { errorMsg = it.message ?: "Failed to save account." }
                                    saving = false
                                }
                            },
                            enabled = !saving,
                            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                            shape = RoundedCornerShape(14.dp),
                            modifier = Modifier.fillMaxWidth().height(50.dp)
                        ) {
                            if (saving) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color(0xFF04131D))
                            else Text(if (editing != null) "Save changes" else "Add account", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}

@androidx.annotation.OptIn(androidx.camera.core.ExperimentalGetImage::class)
@Composable
private fun CameraQrScannerBox(onQrDetected: (String) -> Unit) {
    val ctx = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current
    var hasPermission by remember {
        mutableStateOf(ContextCompat.checkSelfPermission(ctx, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED)
    }
    val launcher = rememberLauncherForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        hasPermission = granted
    }
    var scannedOnce by remember { mutableStateOf(false) }

    LaunchedEffect(Unit) {
        if (!hasPermission) launcher.launch(Manifest.permission.CAMERA)
    }

    if (!hasPermission) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(16.dp))
                .background(SecColors.Surface)
                .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                .padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Icon(Icons.Rounded.CameraAlt, contentDescription = null, tint = SecColors.Cyan, modifier = Modifier.size(36.dp))
            Text("Camera permission needed", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
            Text("Grant camera access to scan 2FA QR codes.", color = SecColors.TextMuted, fontSize = 13.sp)
            Button(
                onClick = { launcher.launch(Manifest.permission.CAMERA) },
                colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan)
            ) { Text("Allow camera") }
        }
        return
    }

    val previewView = remember { PreviewView(ctx) }
    val executor = remember { Executors.newSingleThreadExecutor() }
    val scanner = remember { BarcodeScanning.getClient() }

    DisposableEffect(lifecycleOwner) {
        val providerFuture = ProcessCameraProvider.getInstance(ctx)
        var cameraProvider: ProcessCameraProvider? = null
        providerFuture.addListener({
            runCatching {
                val provider = providerFuture.get()
                cameraProvider = provider
                val preview = Preview.Builder().build().also { it.surfaceProvider = previewView.surfaceProvider }
                val analysis = ImageAnalysis.Builder()
                    .setBackpressureStrategy(ImageAnalysis.STRATEGY_KEEP_ONLY_LATEST)
                    .build()
                analysis.setAnalyzer(executor) { imageProxy: ImageProxy ->
                    val mediaImage = imageProxy.image
                    if (mediaImage != null && !scannedOnce) {
                        val image = InputImage.fromMediaImage(mediaImage, imageProxy.imageInfo.rotationDegrees)
                        scanner.process(image)
                            .addOnSuccessListener { barcodes ->
                                val hit = barcodes.firstOrNull { !it.rawValue.isNullOrBlank() }?.rawValue
                                if (hit != null && !scannedOnce) {
                                    scannedOnce = true
                                    onQrDetected(hit)
                                }
                            }
                            .addOnCompleteListener { imageProxy.close() }
                    } else {
                        imageProxy.close()
                    }
                }
                provider.unbindAll()
                provider.bindToLifecycle(lifecycleOwner, CameraSelector.DEFAULT_BACK_CAMERA, preview, analysis)
            }
        }, ContextCompat.getMainExecutor(ctx))

        onDispose {
            runCatching { cameraProvider?.unbindAll() }
            scanner.close()
            executor.shutdown()
        }
    }

    Column(verticalArrangement = Arrangement.spacedBy(10.dp), horizontalAlignment = Alignment.CenterHorizontally) {
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .height(340.dp)
                .clip(RoundedCornerShape(18.dp))
                .border(1.5.dp, SecColors.Cyan.copy(alpha = 0.6f), RoundedCornerShape(18.dp))
        ) {
            AndroidView(factory = { previewView }, modifier = Modifier.fillMaxSize())
        }
        Text("Point your camera at an otpauth:// 2FA QR code.", color = SecColors.TextMuted, fontSize = 12.sp)
    }
}

// --- 2. Add / Edit Password Screen ---

@Composable
fun PasswordFormScreen(
    editing: PasswordEntry?,
    vm: SecfactorViewModel,
    onBack: () -> Unit
) {
    val scope = rememberCoroutineScope()
    var title by remember { mutableStateOf(editing?.title ?: "") }
    var category by remember { mutableStateOf(editing?.category ?: "General") }
    var username by remember { mutableStateOf(editing?.username ?: "") }
    var password by remember { mutableStateOf(editing?.password ?: "") }
    var showPw by remember { mutableStateOf(editing == null) }
    var genLength by remember { mutableIntStateOf(20) }
    var website by remember { mutableStateOf(editing?.website ?: "") }
    var notes by remember { mutableStateOf(editing?.notes ?: "") }
    var accentColor by remember { mutableStateOf(editing?.accentColor ?: "#0ea5e9") }
    var pinned by remember { mutableStateOf(editing?.pinned ?: false) }
    var errorMsg by remember { mutableStateOf<String?>(null) }
    var saving by remember { mutableStateOf(false) }

    val (strengthLabel, strengthFrac) = remember(password) { VaultCrypto.getPasswordStrength(password) }
    val strengthColor = when (strengthLabel) {
        "Weak" -> SecColors.Danger
        "Fair" -> SecColors.Amber
        "Strong" -> SecColors.Sky
        else -> SecColors.Emerald
    }

    Scaffold(
        containerColor = SecColors.Bg,
        topBar = {
            SubViewTopBar(
                title = if (editing != null) "Edit password" else "New password",
                subtitle = if (editing != null) editing.title else "Synced to your private vault",
                onBack = onBack
            )
        }
    ) { pad ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(pad),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            errorMsg?.let { err ->
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(SecColors.Danger.copy(alpha = 0.12f))
                            .border(1.dp, SecColors.Danger.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) { Text(err, color = SecColors.DangerLight, fontSize = 13.sp) }
                }
            }

            item {
                OutlinedTextField(
                    value = title,
                    onValueChange = { title = it.take(FieldLimits.PW_TITLE_MAX); errorMsg = null },
                    label = { Text("Title / service") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                OutlinedTextField(
                    value = username,
                    onValueChange = { username = it.take(FieldLimits.PW_USERNAME_MAX) },
                    label = { Text("Username / email") },
                    singleLine = true,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    OutlinedTextField(
                        value = password,
                        onValueChange = { password = it.take(FieldLimits.PW_VALUE_MAX); errorMsg = null },
                        label = { Text("Password") },
                        singleLine = true,
                        visualTransformation = if (showPw) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            Row {
                                IconButton(onClick = { showPw = !showPw }) {
                                    Icon(if (showPw) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, contentDescription = "Toggle visibility")
                                }
                                IconButton(onClick = { password = VaultCrypto.generateStrongPassword(genLength); showPw = true }) {
                                    Icon(Icons.Rounded.AutoAwesome, contentDescription = "Generate password", tint = SecColors.Sky)
                                }
                            }
                        },
                        textStyle = androidx.compose.ui.text.TextStyle(fontFamily = FontFamily.Monospace),
                        modifier = Modifier.fillMaxWidth()
                    )
                    if (password.isNotEmpty()) {
                        Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            LinearProgressIndicator(
                                progress = { strengthFrac },
                                color = strengthColor,
                                trackColor = SecColors.Border,
                                modifier = Modifier.weight(1f).height(5.dp).clip(RoundedCornerShape(4.dp))
                            )
                            Text(strengthLabel, color = strengthColor, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                        }
                    }
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text("Generator length: $genLength", color = SecColors.TextMuted, fontSize = 12.sp)
                        Slider(
                            value = genLength.toFloat(),
                            onValueChange = { genLength = it.roundToInt().coerceIn(10, 48) },
                            valueRange = 10f..48f,
                            colors = SliderDefaults.colors(thumbColor = Color.White, activeTrackColor = SecColors.Sky, inactiveTrackColor = SecColors.Border),
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
            item {
                Text("CATEGORY", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(4.dp))
                Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.horizontalScroll(rememberScrollState())) {
                    DEFAULT_CATEGORIES.forEach { cat ->
                        FilterChip(selected = category == cat, onClick = { category = cat }, label = { Text(cat, fontSize = 12.sp) })
                    }
                }
            }
            item {
                OutlinedTextField(
                    value = website,
                    onValueChange = { website = it.take(FieldLimits.PW_WEBSITE_MAX) },
                    label = { Text("Website URL (optional)") },
                    singleLine = true,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Uri),
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                Text("ACCENT COLOR", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                Spacer(Modifier.height(6.dp))
                ColorSwatchRow(accentColor) { accentColor = it }
            }
            item {
                OutlinedTextField(
                    value = notes,
                    onValueChange = { notes = it.take(FieldLimits.PW_NOTES_MAX) },
                    label = { Text("Notes (optional)") },
                    minLines = 2,
                    maxLines = 4,
                    modifier = Modifier.fillMaxWidth()
                )
            }
            item {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("Pin to top", color = SecColors.TextSecondary, fontSize = 14.sp)
                    Switch(
                        checked = pinned,
                        onCheckedChange = { pinned = it },
                        colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = SecColors.Sky)
                    )
                }
            }
            item {
                Button(
                    onClick = {
                        val t = title.trim()
                        if (t.isEmpty()) { errorMsg = "Title is required."; return@Button }
                        if (password.isEmpty()) { errorMsg = "Password is required."; return@Button }
                        saving = true
                        errorMsg = null
                        scope.launch {
                            runCatching {
                                vm.savePassword(
                                    PasswordEntryInput(
                                        title = t,
                                        username = username.trim(),
                                        password = password,
                                        website = website.trim(),
                                        category = category,
                                        notes = notes.trim(),
                                        accentColor = accentColor,
                                        pinned = pinned
                                    ),
                                    editingId = editing?.id
                                )
                            }.onFailure { errorMsg = it.message ?: "Failed to save password." }
                            saving = false
                        }
                    },
                    enabled = !saving,
                    colors = ButtonDefaults.buttonColors(containerColor = SecColors.Sky),
                    shape = RoundedCornerShape(14.dp),
                    modifier = Modifier.fillMaxWidth().height(50.dp)
                ) {
                    if (saving) CircularProgressIndicator(modifier = Modifier.size(18.dp), strokeWidth = 2.dp, color = Color(0xFF04131D))
                    else Text(if (editing != null) "Save changes" else "Save password", fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

// --- 3. QR & Secret Export Screen (with Full-Screen Viewer + Close button) ---

@Composable
fun QrExportScreen(
    account: TotpAccount,
    vm: SecfactorViewModel,
    onBack: () -> Unit
) {
    val ctx = LocalContext.current
    var showSecret by remember { mutableStateOf(false) }
    val uri = remember(account) {
        TotpEngine.buildOtpAuthUri(account.issuer, account.accountName, account.secret, account.algorithm, account.digits, account.period)
    }
    val bitmap = remember(uri) { TotpEngine.generateQrBitmap(uri, 640) }

    Scaffold(
        containerColor = SecColors.Bg,
        topBar = {
            SubViewTopBar(title = account.issuer, subtitle = account.accountName, onBack = onBack)
        }
    ) { pad ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(pad),
            contentPadding = PaddingValues(18.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            item {
                bitmap?.let { bmp ->
                    Surface(
                        shape = RoundedCornerShape(20.dp),
                        color = Color.White,
                        shadowElevation = 8.dp,
                        modifier = Modifier.clickable {
                            vm.showFullscreenQr(
                                FullscreenQrData(
                                    bitmap = bmp,
                                    title = account.issuer,
                                    subtitle = account.accountName,
                                    caption = "Scan with another authenticator app to transfer this 2FA token."
                                )
                            )
                        }
                    ) {
                        Image(
                            bitmap = bmp.asImageBitmap(),
                            contentDescription = "2FA QR code",
                            contentScale = ContentScale.Fit,
                            modifier = Modifier.size(230.dp).padding(14.dp)
                        )
                    }
                }
            }
            item {
                bitmap?.let { bmp ->
                    Button(
                        onClick = {
                            vm.showFullscreenQr(
                                FullscreenQrData(
                                    bitmap = bmp,
                                    title = account.issuer,
                                    subtitle = account.accountName,
                                    caption = "Scan with another authenticator app to transfer this 2FA token."
                                )
                            )
                        },
                        colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                        shape = RoundedCornerShape(12.dp)
                    ) {
                        Icon(Icons.Rounded.Fullscreen, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Open full screen", fontWeight = FontWeight.SemiBold)
                    }
                }
            }
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(SecColors.Surface)
                        .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("SECRET KEY", color = SecColors.TextDim, fontSize = 11.sp, fontWeight = FontWeight.SemiBold)
                    Text(
                        text = if (showSecret) TotpEngine.formatSecretGrouped(account.secret) else "•••• •••• •••• ••••",
                        color = SecColors.CyanLight,
                        fontSize = 14.sp,
                        fontFamily = FontFamily.Monospace
                    )
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp), modifier = Modifier.fillMaxWidth()) {
                        OutlinedButton(onClick = { showSecret = !showSecret }, modifier = Modifier.weight(1f), shape = RoundedCornerShape(10.dp)) {
                            Icon(if (showSecret) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text(if (showSecret) "Hide" else "Reveal", fontSize = 12.sp)
                        }
                        OutlinedButton(
                            onClick = {
                                copyClip(ctx, "Secret", account.secret)
                                vm.showToast("Secret copied")
                            },
                            modifier = Modifier.weight(1f),
                            shape = RoundedCornerShape(10.dp)
                        ) {
                            Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                            Spacer(Modifier.width(6.dp))
                            Text("Copy secret", fontSize = 12.sp)
                        }
                    }
                    HorizontalDivider(color = SecColors.Border)
                    Text("${account.category} · ${account.algorithm} · ${account.digits} digits · ${account.period}s", color = SecColors.TextMuted, fontSize = 12.sp)
                    if (account.notes.isNotEmpty()) {
                        Text(account.notes, color = SecColors.TextSecondary, fontSize = 13.sp)
                    }
                    OutlinedButton(
                        onClick = {
                            copyClip(ctx, "otpauth URI", uri)
                            vm.showToast("otpauth:// URI copied")
                        },
                        shape = RoundedCornerShape(10.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.ContentCopy, contentDescription = null, modifier = Modifier.size(16.dp))
                        Spacer(Modifier.width(6.dp))
                        Text("Copy otpauth:// URI", fontSize = 12.sp)
                    }
                }
            }
        }
    }
}

// --- 4. Encrypted Backup & Restore Screen (SAF CreateDocument / OpenDocument) ---

@Composable
fun BackupScreen(
    state: SecfactorUiState,
    vm: SecfactorViewModel,
    onBack: () -> Unit
) {
    val ctx = LocalContext.current
    val scope = rememberCoroutineScope()

    var encryptExport by remember { mutableStateOf(true) }
    var exportPass by remember { mutableStateOf("") }
    var pendingExportJson by remember { mutableStateOf<String?>(null) }

    var importRawJson by remember { mutableStateOf<String?>(null) }
    var importEncrypted by remember { mutableStateOf(false) }
    var importPass by remember { mutableStateOf("") }
    var previewAccounts by remember { mutableStateOf<List<DecryptedBackupAccount>>(emptyList()) }

    var busy by remember { mutableStateOf(false) }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var errorMsg by remember { mutableStateOf<String?>(null) }

    val saveLauncher = rememberLauncherForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val json = pendingExportJson ?: return@rememberLauncherForActivityResult
        pendingExportJson = null
        if (uri == null) return@rememberLauncherForActivityResult
        scope.launch {
            runCatching {
                withContext(Dispatchers.IO) {
                    ctx.contentResolver.openOutputStream(uri)?.use { out ->
                        out.write(json.toByteArray(Charsets.UTF_8))
                    } ?: throw IllegalStateException("Could not open destination file.")
                }
            }.onSuccess {
                statusMsg = "Backup saved successfully."
                vm.showToast("Backup exported")
            }.onFailure {
                errorMsg = it.message ?: "Failed to save backup file."
            }
        }
    }

    val openLauncher = rememberLauncherForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        errorMsg = null
        statusMsg = null
        previewAccounts = emptyList()
        scope.launch {
            runCatching {
                val raw = withContext(Dispatchers.IO) {
                    ctx.contentResolver.openInputStream(uri)?.bufferedReader(Charsets.UTF_8)?.use { it.readText() }
                        ?: throw IllegalStateException("Could not read file.")
                }
                val obj = JSONObject(raw)
                val enc = obj.optBoolean("encrypted", false)
                importRawJson = raw
                importEncrypted = enc
                if (!enc) {
                    previewAccounts = VaultCrypto.parsePlainBackupJson(raw)
                    statusMsg = "Loaded ${previewAccounts.size} account(s) from plain backup."
                } else {
                    statusMsg = "Encrypted backup loaded. Enter passphrase to decrypt."
                }
            }.onFailure { errorMsg = it.message ?: "Invalid backup JSON file." }
        }
    }

    Scaffold(
        containerColor = SecColors.Bg,
        topBar = {
            SubViewTopBar(title = "Backup & restore", subtitle = "AES-256-GCM encrypted or plain JSON", onBack = onBack)
        }
    ) { pad ->
        LazyColumn(
            modifier = Modifier.fillMaxSize().padding(pad),
            contentPadding = PaddingValues(16.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            errorMsg?.let { err ->
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(SecColors.Danger.copy(alpha = 0.12f))
                            .border(1.dp, SecColors.Danger.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) { Text(err, color = SecColors.DangerLight, fontSize = 13.sp) }
                }
            }
            statusMsg?.let { msg ->
                item {
                    Box(
                        modifier = Modifier
                            .fillMaxWidth()
                            .clip(RoundedCornerShape(12.dp))
                            .background(SecColors.Emerald.copy(alpha = 0.12f))
                            .border(1.dp, SecColors.Emerald.copy(alpha = 0.4f), RoundedCornerShape(12.dp))
                            .padding(12.dp)
                    ) { Text(msg, color = SecColors.EmeraldLight, fontSize = 13.sp) }
                }
            }

            // Export Card
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(SecColors.Surface)
                        .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Export 2FA accounts (${state.accounts.size})", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.SpaceBetween
                    ) {
                        Text("Encrypt with AES-256-GCM", color = SecColors.TextSecondary, fontSize = 13.sp)
                        Switch(
                            checked = encryptExport,
                            onCheckedChange = { encryptExport = it },
                            colors = SwitchDefaults.colors(checkedThumbColor = Color.White, checkedTrackColor = SecColors.Cyan)
                        )
                    }
                    if (encryptExport) {
                        OutlinedTextField(
                            value = exportPass,
                            onValueChange = { exportPass = it; errorMsg = null },
                            label = { Text("Backup passphrase (min 6 chars)") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                    }
                    Button(
                        onClick = {
                            if (state.accounts.isEmpty()) { errorMsg = "No accounts to export."; return@Button }
                            if (encryptExport && exportPass.length < 6) { errorMsg = "Passphrase must be at least 6 characters."; return@Button }
                            busy = true
                            errorMsg = null
                            scope.launch {
                                runCatching {
                                    val items = state.accounts.map {
                                        DecryptedBackupAccount(it.issuer, it.accountName, it.secret, it.algorithm, it.digits, it.period, it.category, it.notes, it.accentColor, it.pinned)
                                    }
                                    withContext(Dispatchers.Default) {
                                        if (encryptExport) VaultCrypto.encryptBackupJson(items, exportPass)
                                        else VaultCrypto.plainBackupJson(items)
                                    }
                                }.onSuccess { json ->
                                    pendingExportJson = json
                                    val name = if (encryptExport) "secfactor-backup-encrypted.json" else "secfactor-backup.json"
                                    saveLauncher.launch(name)
                                }.onFailure { errorMsg = it.message ?: "Export failed." }
                                busy = false
                            }
                        },
                        enabled = !busy,
                        colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Download, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Save backup file", fontWeight = FontWeight.SemiBold)
                    }
                }
            }

            // Import Card
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(SecColors.Surface)
                        .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                        .padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("Import backup JSON", color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold)
                    Text("Fully compatible with backups created in the secfactor web app.", color = SecColors.TextMuted, fontSize = 12.sp)
                    OutlinedButton(
                        onClick = { openLauncher.launch(arrayOf("application/json", "text/plain", "*/*")) },
                        shape = RoundedCornerShape(12.dp),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Icon(Icons.Rounded.Upload, contentDescription = null, modifier = Modifier.size(18.dp))
                        Spacer(Modifier.width(8.dp))
                        Text("Choose backup file", color = Color.White)
                    }

                    if (importRawJson != null && importEncrypted && previewAccounts.isEmpty()) {
                        OutlinedTextField(
                            value = importPass,
                            onValueChange = { importPass = it; errorMsg = null },
                            label = { Text("Enter passphrase to decrypt") },
                            singleLine = true,
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth()
                        )
                        Button(
                            onClick = {
                                val raw = importRawJson ?: return@Button
                                busy = true
                                errorMsg = null
                                scope.launch {
                                    runCatching {
                                        withContext(Dispatchers.Default) { VaultCrypto.decryptBackupJson(raw, importPass) }
                                    }.onSuccess { list ->
                                        previewAccounts = list
                                        statusMsg = "Decrypted ${list.size} account(s). Ready to import."
                                    }.onFailure { errorMsg = it.message ?: "Decryption failed." }
                                    busy = false
                                }
                            },
                            enabled = !busy && importPass.isNotEmpty(),
                            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Sky),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) { Text("Decrypt backup", fontWeight = FontWeight.SemiBold) }
                    }

                    if (previewAccounts.isNotEmpty()) {
                        HorizontalDivider(color = SecColors.Border)
                        previewAccounts.take(8).forEach { acc ->
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(acc.issuer, color = Color.White, fontSize = 13.sp, fontWeight = FontWeight.Medium)
                                Text(acc.accountName, color = SecColors.TextMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                            }
                        }
                        if (previewAccounts.size > 8) {
                            Text("+ ${previewAccounts.size - 8} more…", color = SecColors.TextDim, fontSize = 12.sp)
                        }
                        Button(
                            onClick = {
                                busy = true
                                errorMsg = null
                                scope.launch {
                                    runCatching { vm.importBackupAccounts(previewAccounts) }
                                        .onSuccess {
                                            previewAccounts = emptyList()
                                            importRawJson = null
                                            importPass = ""
                                            statusMsg = "Import complete."
                                        }.onFailure { errorMsg = it.message ?: "Import failed." }
                                    busy = false
                                }
                            },
                            enabled = !busy,
                            colors = ButtonDefaults.buttonColors(containerColor = SecColors.Emerald),
                            shape = RoundedCornerShape(12.dp),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            if (busy) CircularProgressIndicator(modifier = Modifier.size(16.dp), strokeWidth = 2.dp, color = Color(0xFF04131D))
                            else Text("Import ${previewAccounts.size} account(s)", fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}
