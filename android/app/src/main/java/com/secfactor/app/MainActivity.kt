package com.secfactor.app

import android.content.pm.PackageManager
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.SystemBarStyle
import androidx.activity.compose.BackHandler
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.activity.viewModels
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.navigationBarsPadding
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawingPadding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.collectAsState
import androidx.compose.runtime.getValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.lifecycle.lifecycleScope
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.firebase.auth.GoogleAuthProvider
import com.google.firebase.auth.OAuthProvider
import com.secfactor.app.ui.FullPageRoute
import com.secfactor.app.ui.SecfactorViewModel
import com.secfactor.app.ui.components.QrFullscreenDialog
import com.secfactor.app.ui.screens.AccountFormScreen
import com.secfactor.app.ui.screens.BackupScreen
import com.secfactor.app.ui.screens.PasswordFormScreen
import com.secfactor.app.ui.screens.QrExportScreen
import com.secfactor.app.ui.screens.SecondaryLockScreen
import com.secfactor.app.ui.screens.SignInScreen
import com.secfactor.app.ui.screens.VaultScaffold
import com.secfactor.app.ui.theme.SecColors
import com.secfactor.app.ui.theme.SecfactorTheme
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import java.security.MessageDigest

class MainActivity : ComponentActivity() {
    private val vm: SecfactorViewModel by viewModels()

    override fun onCreate(savedInstanceState: Bundle?) {
        enableEdgeToEdge(
            statusBarStyle = SystemBarStyle.dark(Color.parseColor("#08101E")),
            navigationBarStyle = SystemBarStyle.dark(Color.parseColor("#08101E"))
        )
        super.onCreate(savedInstanceState)

        // Recover an in-flight OAuth redirect (GitHub or Google fallback) if the Activity was recreated.
        vm.repo.auth.pendingAuthResult
            ?.addOnSuccessListener {
                vm.markFreshLogin()
            }
            ?.addOnFailureListener { e ->
                vm.setAuthError(formatAuthError("Sign-in", e))
            }

        setContent {
            SecfactorTheme {
                SecfactorRoot(
                    vm = vm,
                    onGoogleSignIn = { launchGoogleSignIn() },
                    onGitHubSignIn = { launchGitHubSignIn() }
                )
            }
        }
    }

    override fun onUserInteraction() {
        super.onUserInteraction()
        vm.recordUserActivity()
    }

    override fun onResume() {
        super.onResume()
        vm.onAppForegrounded()
    }

    private fun launchGoogleSignIn() {
        val webClientId = getString(R.string.google_web_client_id)
        if (webClientId.isBlank()) {
            launchOAuthProvider("google.com", "Google", listOf("email", "profile"))
            return
        }
        vm.setSigningIn(true)
        vm.setAuthError(null)
        lifecycleScope.launch {
            try {
                val cm = CredentialManager.create(this@MainActivity)
                val option = GetSignInWithGoogleOption.Builder(serverClientId = webClientId).build()
                val request = GetCredentialRequest.Builder().addCredentialOption(option).build()
                val response = cm.getCredential(this@MainActivity, request)
                val cred = response.credential
                if (cred is CustomCredential && cred.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL) {
                    val googleCred = GoogleIdTokenCredential.createFrom(cred.data)
                    val firebaseCred = GoogleAuthProvider.getCredential(googleCred.idToken, null)
                    vm.markFreshLogin()
                    vm.repo.auth.signInWithCredential(firebaseCred).await()
                } else {
                    launchOAuthProvider("google.com", "Google", listOf("email", "profile"))
                }
            } catch (_: GetCredentialCancellationException) {
                vm.setSigningIn(false)
            } catch (e: GetCredentialException) {
                // Fall back to Firebase browser OAuth flow when Credential Manager cannot complete.
                launchOAuthProvider("google.com", "Google", listOf("email", "profile"), previousError = e.message)
            } catch (e: Exception) {
                vm.setAuthError(formatAuthError("Google sign-in", e))
            }
        }
    }

    private fun launchGitHubSignIn() {
        launchOAuthProvider("github.com", "GitHub", listOf("read:user", "user:email"))
    }

    private fun launchOAuthProvider(
        providerId: String,
        label: String,
        scopes: List<String>,
        previousError: String? = null
    ) {
        vm.setSigningIn(true)
        vm.setAuthError(null)
        val provider = OAuthProvider.newBuilder(providerId)
            .setScopes(scopes)
            .build()
        vm.markFreshLogin()
        vm.repo.auth.startActivityForSignInWithProvider(this, provider)
            .addOnSuccessListener {
                // Auth state listener handles navigation and clears signingIn.
            }
            .addOnFailureListener { e ->
                val detail = formatAuthError("$label sign-in", e)
                val msg = if (!previousError.isNullOrBlank()) "$detail\n(Credential Manager: $previousError)" else detail
                vm.setAuthError(msg)
            }
    }

    private fun formatAuthError(action: String, error: Throwable): String {
        val raw = error.message?.takeIf { it.isNotBlank() } ?: error::class.java.simpleName
        val sha1 = getSigningSha1()
        return buildString {
            append("$action failed: $raw")
            if (!BuildConfig.HAS_GOOGLE_SERVICES) {
                append("\n\nMissing google-services.json in android/app/. Register package com.secfactor.app in Firebase Console with SHA-1 below, download google-services.json, and rebuild.")
            } else if (raw.contains("10", ignoreCase = true) ||
                raw.contains("DEVELOPER_ERROR", ignoreCase = true) ||
                raw.contains("redirect", ignoreCase = true) ||
                raw.contains("not authorized", ignoreCase = true) ||
                raw.contains("blocked", ignoreCase = true) ||
                raw.contains("internal", ignoreCase = true)
            ) {
                append("\n\nCheck that SHA-1 below is registered for com.secfactor.app in Firebase Console.")
            }
            if (sha1.isNotEmpty()) {
                append("\nSHA-1: $sha1")
            }
        }
    }

    @Suppress("DEPRECATION")
    private fun getSigningSha1(): String = runCatching {
        val certBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.P) {
            val info = packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNING_CERTIFICATES)
            info.signingInfo?.apkContentsSigners?.firstOrNull()?.toByteArray()
        } else {
            val info = packageManager.getPackageInfo(packageName, PackageManager.GET_SIGNATURES)
            info.signatures?.firstOrNull()?.toByteArray()
        } ?: return ""
        val digest = MessageDigest.getInstance("SHA-1").digest(certBytes)
        digest.joinToString(":") { "%02X".format(it) }
    }.getOrDefault("")
}

@Composable
private fun SecfactorRoot(
    vm: SecfactorViewModel,
    onGoogleSignIn: () -> Unit,
    onGitHubSignIn: () -> Unit
) {
    val state by vm.state.collectAsState()

    BackHandler(enabled = state.subView != null || state.fullscreenQr != null) {
        when {
            state.fullscreenQr != null -> vm.showFullscreenQr(null)
            state.subView != null -> vm.closeSubView()
        }
    }

    Box(modifier = Modifier.fillMaxSize().background(SecColors.Bg)) {
        when {
            !state.authReady -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(modifier = Modifier.size(32.dp), strokeWidth = 3.dp, color = SecColors.Cyan)
                }
            }

            state.user != null && !state.profileReady && state.authError != null -> {
                Box(
                    modifier = Modifier
                        .fillMaxSize()
                        .background(SecColors.Bg)
                        .safeDrawingPadding()
                        .padding(24.dp),
                    contentAlignment = Alignment.Center
                ) {
                    androidx.compose.foundation.layout.Column(
                        modifier = Modifier
                            .fillMaxSize()
                            .padding(vertical = 32.dp),
                        verticalArrangement = androidx.compose.foundation.layout.Arrangement.Center,
                        horizontalAlignment = Alignment.CenterHorizontally
                    ) {
                        Box(
                            modifier = Modifier
                                .clip(RoundedCornerShape(14.dp))
                                .background(SecColors.Danger.copy(alpha = 0.12f))
                                .border(1.dp, SecColors.Danger.copy(alpha = 0.4f), RoundedCornerShape(14.dp))
                                .padding(16.dp)
                        ) {
                            androidx.compose.foundation.text.selection.SelectionContainer {
                                Text(
                                    text = state.authError ?: "Could not initialize your session.",
                                    color = SecColors.DangerLight,
                                    fontSize = 13.sp,
                                    lineHeight = 19.sp
                                )
                            }
                        }
                        androidx.compose.foundation.layout.Spacer(Modifier.size(16.dp))
                        androidx.compose.material3.Button(
                            onClick = { vm.retrySessionInit() },
                            colors = androidx.compose.material3.ButtonDefaults.buttonColors(containerColor = SecColors.Cyan),
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Retry", color = androidx.compose.ui.graphics.Color(0xFF04131D))
                        }
                        androidx.compose.foundation.layout.Spacer(Modifier.size(8.dp))
                        androidx.compose.material3.OutlinedButton(
                            onClick = { vm.signOut() },
                            shape = RoundedCornerShape(12.dp)
                        ) {
                            Text("Sign out", color = SecColors.TextSecondary)
                        }
                    }
                }
            }

            state.user != null && !state.profileReady -> {
                Box(modifier = Modifier.fillMaxSize(), contentAlignment = Alignment.Center) {
                    CircularProgressIndicator(modifier = Modifier.size(32.dp), strokeWidth = 3.dp, color = SecColors.Cyan)
                }
            }

            state.user == null -> {
                SignInScreen(
                    busy = state.signingIn,
                    error = state.authError,
                    onGoogleSignIn = onGoogleSignIn,
                    onGitHubSignIn = onGitHubSignIn
                )
            }

            !state.vaultUnlocked -> {
                SecondaryLockScreen(
                    profile = state.profile,
                    nowMs = state.nowMs,
                    busy = state.lockBusy,
                    error = state.lockError,
                    cooldownUntilMs = state.lockCooldownUntilMs,
                    onUnlock = { pin, totp -> vm.unlockVault(pin, totp) },
                    onSignOut = { vm.signOut() }
                )
            }

            state.subView != null -> {
                when (val route = state.subView!!) {
                    is FullPageRoute.AccountForm -> AccountFormScreen(
                        editing = route.editing,
                        initialTab = route.initialTab,
                        state = state,
                        vm = vm,
                        onBack = { vm.closeSubView() }
                    )
                    is FullPageRoute.PasswordForm -> PasswordFormScreen(
                        editing = route.editing,
                        vm = vm,
                        onBack = { vm.closeSubView() }
                    )
                    is FullPageRoute.QrExport -> QrExportScreen(
                        account = route.account,
                        vm = vm,
                        onBack = { vm.closeSubView() }
                    )
                    FullPageRoute.Backup -> BackupScreen(
                        state = state,
                        vm = vm,
                        onBack = { vm.closeSubView() }
                    )
                }
            }

            else -> VaultScaffold(state = state, vm = vm)
        }

        state.fullscreenQr?.let { qr ->
            QrFullscreenDialog(data = qr, onDismiss = { vm.showFullscreenQr(null) })
        }

        AnimatedVisibility(
            visible = state.toast != null,
            enter = fadeIn(),
            exit = fadeOut(),
            modifier = Modifier
                .align(Alignment.BottomCenter)
                .navigationBarsPadding()
                .padding(bottom = 86.dp, start = 20.dp, end = 20.dp)
        ) {
            state.toast?.let { msg ->
                Box(
                    modifier = Modifier
                        .clip(RoundedCornerShape(12.dp))
                        .background(SecColors.SurfaceRaised)
                        .border(1.dp, SecColors.BorderStrong, RoundedCornerShape(12.dp))
                        .padding(horizontal = 16.dp, vertical = 10.dp)
                ) {
                    Text(msg, color = SecColors.TextPrimary, fontSize = 13.sp)
                }
            }
        }
    }
}
