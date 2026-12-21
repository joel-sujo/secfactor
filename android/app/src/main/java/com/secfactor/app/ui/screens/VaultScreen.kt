package com.secfactor.app.ui.screens

import android.content.ClipData
import android.content.ClipboardManager
import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.expandVertically
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.animation.shrinkVertically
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
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.Add
import androidx.compose.material.icons.rounded.Check
import androidx.compose.material.icons.rounded.ContentCopy
import androidx.compose.material.icons.rounded.Delete
import androidx.compose.material.icons.rounded.Edit
import androidx.compose.material.icons.rounded.ExpandLess
import androidx.compose.material.icons.rounded.ExpandMore
import androidx.compose.material.icons.rounded.Key
import androidx.compose.material.icons.rounded.OpenInNew
import androidx.compose.material.icons.rounded.Person
import androidx.compose.material.icons.rounded.PushPin
import androidx.compose.material.icons.rounded.QrCode2
import androidx.compose.material.icons.rounded.Search
import androidx.compose.material.icons.rounded.Shield
import androidx.compose.material.icons.rounded.Visibility
import androidx.compose.material.icons.rounded.VisibilityOff
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationBarItemDefaults
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.secfactor.app.crypto.TotpEngine
import com.secfactor.app.data.DEFAULT_CATEGORIES
import com.secfactor.app.data.PasswordEntry
import com.secfactor.app.data.TotpAccount
import com.secfactor.app.ui.FullPageRoute
import com.secfactor.app.ui.SecfactorUiState
import com.secfactor.app.ui.SecfactorViewModel
import com.secfactor.app.ui.VaultTab
import com.secfactor.app.ui.components.CountdownRing
import com.secfactor.app.ui.components.InlineConfirmRow
import com.secfactor.app.ui.components.MonogramBadge
import com.secfactor.app.ui.theme.SecColors

private fun copyToClipboard(ctx: Context, label: String, value: String) {
    val cm = ctx.getSystemService(Context.CLIPBOARD_SERVICE) as ClipboardManager
    cm.setPrimaryClip(ClipData.newPlainText(label, value))
}

@Composable
fun VaultScaffold(state: SecfactorUiState, vm: SecfactorViewModel) {
    val ctx = LocalContext.current
    val p30 = TotpEngine.getPeriodProgress(30, state.nowMs)
    val p60 = TotpEngine.getPeriodProgress(60, state.nowMs)

    Scaffold(
        containerColor = SecColors.Bg,
        topBar = {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .background(SecColors.Bg.copy(alpha = 0.96f))
                    .windowInsetsPadding(WindowInsets.safeDrawing.only(WindowInsetsSides.Top + WindowInsetsSides.Horizontal))
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 16.dp, vertical = 12.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = when (state.activeTab) {
                                VaultTab.TOTP -> "2FA Codes"
                                VaultTab.PASSWORDS -> "Passwords"
                                VaultTab.ACCOUNT -> "Account Center"
                            },
                            color = Color.White,
                            fontSize = 20.sp,
                            fontWeight = FontWeight.Bold
                        )
                        Text(
                            text = when (state.activeTab) {
                                VaultTab.TOTP -> "${state.accounts.size} accounts · ${p30.remainingInt}s cycle"
                                VaultTab.PASSWORDS -> "${state.passwords.size} saved passwords"
                                VaultTab.ACCOUNT -> state.profile.email.ifEmpty { "Profile & security" }
                            },
                            color = SecColors.TextMuted,
                            fontSize = 12.sp,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    if (state.activeTab != VaultTab.ACCOUNT) {
                        Row(horizontalArrangement = Arrangement.spacedBy(4.dp), verticalAlignment = Alignment.CenterVertically) {
                            IconButton(onClick = { vm.togglePrivacyBlur() }) {
                                Icon(
                                    if (state.privacyBlur) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                    contentDescription = "Toggle hide secrets",
                                    tint = if (state.privacyBlur) SecColors.EmeraldLight else SecColors.TextSecondary
                                )
                            }
                            IconButton(
                                onClick = {
                                    if (state.activeTab == VaultTab.PASSWORDS) vm.openSubView(FullPageRoute.PasswordForm())
                                    else vm.openSubView(FullPageRoute.AccountForm())
                                }
                            ) {
                                Icon(Icons.Rounded.Add, contentDescription = "Add", tint = SecColors.Cyan)
                            }
                        }
                    }
                }
                if (state.activeTab == VaultTab.TOTP) {
                    LinearProgressIndicator(
                        progress = { p30.fractionRemaining },
                        modifier = Modifier.fillMaxWidth().height(2.dp),
                        color = if (p30.remainingInt <= 5) SecColors.Danger else SecColors.Cyan,
                        trackColor = SecColors.Border
                    )
                } else {
                    HorizontalDivider(color = SecColors.Border)
                }
            }
        },
        bottomBar = {
            NavigationBar(containerColor = Color(0xF208101E), tonalElevation = 0.dp) {
                NavigationBarItem(
                    selected = state.activeTab == VaultTab.TOTP,
                    onClick = { vm.selectTab(VaultTab.TOTP) },
                    icon = { Icon(Icons.Rounded.Shield, contentDescription = "2FA") },
                    label = { Text("2FA", fontSize = 11.sp) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = SecColors.Cyan,
                        selectedTextColor = SecColors.CyanLight,
                        indicatorColor = SecColors.Cyan.copy(alpha = 0.14f),
                        unselectedIconColor = SecColors.TextMuted,
                        unselectedTextColor = SecColors.TextMuted
                    )
                )
                NavigationBarItem(
                    selected = state.activeTab == VaultTab.PASSWORDS,
                    onClick = { vm.selectTab(VaultTab.PASSWORDS) },
                    icon = { Icon(Icons.Rounded.Key, contentDescription = "Passwords") },
                    label = { Text("Passwords", fontSize = 11.sp) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = SecColors.Sky,
                        selectedTextColor = SecColors.SkyLight,
                        indicatorColor = SecColors.Sky.copy(alpha = 0.14f),
                        unselectedIconColor = SecColors.TextMuted,
                        unselectedTextColor = SecColors.TextMuted
                    )
                )
                NavigationBarItem(
                    selected = false,
                    onClick = {
                        if (state.activeTab == VaultTab.PASSWORDS) vm.openSubView(FullPageRoute.PasswordForm())
                        else vm.openSubView(FullPageRoute.AccountForm())
                    },
                    icon = { Icon(Icons.Rounded.Add, contentDescription = "Add", tint = SecColors.Sky) },
                    label = { Text("Add", fontSize = 11.sp) },
                    colors = NavigationBarItemDefaults.colors(
                        unselectedIconColor = SecColors.Sky,
                        unselectedTextColor = SecColors.TextMuted
                    )
                )
                NavigationBarItem(
                    selected = state.activeTab == VaultTab.ACCOUNT,
                    onClick = { vm.selectTab(VaultTab.ACCOUNT) },
                    icon = { Icon(Icons.Rounded.Person, contentDescription = "Account") },
                    label = { Text("Account", fontSize = 11.sp) },
                    colors = NavigationBarItemDefaults.colors(
                        selectedIconColor = SecColors.Cyan,
                        selectedTextColor = SecColors.CyanLight,
                        indicatorColor = SecColors.Cyan.copy(alpha = 0.14f),
                        unselectedIconColor = SecColors.TextMuted,
                        unselectedTextColor = SecColors.TextMuted
                    )
                )
            }
        }
    ) { innerPadding ->
        Box(modifier = Modifier.fillMaxSize().padding(innerPadding)) {
            when (state.activeTab) {
                VaultTab.ACCOUNT -> AccountCenterInlineTab(state = state, vm = vm)
                VaultTab.TOTP -> TotpListContent(state, vm, p30.remainingInt, p30.fractionRemaining, p60.remainingInt, p60.fractionRemaining, ctx)
                VaultTab.PASSWORDS -> PasswordListContent(state, vm, ctx)
            }
        }
    }
}

@Composable
private fun SearchAndFilterHeader(state: SecfactorUiState, vm: SecfactorViewModel, placeholder: String) {
    Column(verticalArrangement = Arrangement.spacedBy(10.dp), modifier = Modifier.padding(bottom = 12.dp)) {
        OutlinedTextField(
            value = state.searchQuery,
            onValueChange = { vm.setSearch(it) },
            placeholder = { Text(placeholder, fontSize = 14.sp) },
            leadingIcon = { Icon(Icons.Rounded.Search, contentDescription = null) },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            modifier = Modifier.fillMaxWidth()
        )
        Row(
            modifier = Modifier.fillMaxWidth().horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            (listOf("all" to "All", "pinned" to "Pinned") + DEFAULT_CATEGORIES.map { it to it }).forEach { (key, label) ->
                FilterChip(
                    selected = state.selectedFilter == key,
                    onClick = { vm.setFilter(key) },
                    label = { Text(label, fontSize = 12.sp) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = SecColors.SurfaceRaised,
                        selectedLabelColor = SecColors.CyanLight
                    )
                )
            }
        }
    }
}

@Composable
private fun TotpListContent(
    state: SecfactorUiState,
    vm: SecfactorViewModel,
    rem30: Int,
    frac30: Float,
    rem60: Int,
    frac60: Float,
    ctx: Context
) {
    val q = state.searchQuery.trim().lowercase()
    val filtered = state.accounts.filter { a ->
        val matchFilter = when (state.selectedFilter) {
            "all" -> true
            "pinned" -> a.pinned
            else -> a.category == state.selectedFilter
        }
        val matchSearch = q.isEmpty() || a.issuer.lowercase().contains(q) || a.accountName.lowercase().contains(q) || a.category.lowercase().contains(q)
        matchFilter && matchSearch
    }

    LazyColumn(
        contentPadding = PaddingValues(14.dp),
        modifier = Modifier.fillMaxSize()
    ) {
        item { SearchAndFilterHeader(state, vm, "Search issuer or account…") }

        if (filtered.isEmpty()) {
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(SecColors.Surface).border(1.dp, SecColors.Border, RoundedCornerShape(16.dp)).padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(Icons.Rounded.Shield, contentDescription = null, tint = SecColors.Cyan, modifier = Modifier.size(36.dp))
                    Text(if (state.accounts.isEmpty()) "Your vault is empty" else "No matching accounts", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    Text("Add a 2FA token manually or scan a QR code.", color = SecColors.TextMuted, fontSize = 13.sp)
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        Button(onClick = { vm.openSubView(FullPageRoute.AccountForm(initialTab = "manual")) }, colors = ButtonDefaults.buttonColors(containerColor = SecColors.Cyan)) {
                            Text("Add Manually", fontSize = 12.sp)
                        }
                        Button(onClick = { vm.openSubView(FullPageRoute.AccountForm(initialTab = "qr")) }, colors = ButtonDefaults.buttonColors(containerColor = SecColors.SurfaceRaised)) {
                            Text("Scan QR", fontSize = 12.sp, color = Color.White)
                        }
                    }
                }
            }
        } else {
            item {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(16.dp))
                        .background(SecColors.Surface)
                        .border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                ) {
                    filtered.forEachIndexed { idx, acc ->
                        if (idx > 0) HorizontalDivider(color = SecColors.Border)
                        TotpGroupedRow(acc, state, vm, if (acc.period == 60) rem60 else rem30, if (acc.period == 60) frac60 else frac30, ctx)
                    }
                }
            }
        }
    }
}

@Composable
private fun TotpGroupedRow(
    acc: TotpAccount,
    state: SecfactorUiState,
    vm: SecfactorViewModel,
    rem: Int,
    frac: Float,
    ctx: Context
) {
    val rawCode = state.codes[acc.id] ?: if (acc.digits == 8) "--------" else "------"
    val shown = if (state.privacyBlur) (if (acc.digits == 8) "•••• ••••" else "••• •••") else TotpEngine.formatTotpCode(rawCode)
    val copied = state.copiedId == acc.id
    val confirming = state.confirmDeleteTotpId == acc.id
    val deleting = state.deletingTotpId == acc.id
    val expanded = acc.id in state.expandedTotpIds && !confirming

    val codeColor = when {
        copied -> SecColors.EmeraldLight
        rem <= 5 -> SecColors.DangerLight
        rem <= 10 -> SecColors.AmberLight
        else -> Color.White
    }

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.weight(1f).clickable(enabled = !confirming) { vm.toggleExpandTotp(acc.id) },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                MonogramBadge(acc.issuer, acc.accentColor)
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(acc.issuer, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (acc.pinned) Icon(Icons.Rounded.PushPin, contentDescription = null, tint = SecColors.Cyan, modifier = Modifier.size(13.dp))
                    }
                    Text(if (copied) "Copied to clipboard" else acc.accountName, color = if (copied) SecColors.EmeraldLight else SecColors.TextMuted, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                }
            }

            Row(
                modifier = Modifier
                    .clip(RoundedCornerShape(10.dp))
                    .clickable {
                        copyToClipboard(ctx, acc.issuer, rawCode)
                        vm.markCodeCopied(acc.id)
                    }
                    .padding(horizontal = 4.dp, vertical = 6.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Text(shown, color = codeColor, fontSize = 17.sp, fontWeight = FontWeight.Bold, fontFamily = FontFamily.Monospace)
                CountdownRing(rem, frac, size = 30.dp, strokeWidth = 2.8.dp)
            }

            if (!confirming) {
                Icon(
                    if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                    contentDescription = "Toggle actions",
                    tint = if (expanded) SecColors.SkyLight else SecColors.TextDim,
                    modifier = Modifier.size(20.dp).clickable { vm.toggleExpandTotp(acc.id) }
                )
            }
        }

        AnimatedVisibility(visible = expanded, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            Column {
                HorizontalDivider(color = SecColors.Border.copy(alpha = 0.55f))
                Row(
                    modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 4.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Text("${acc.category} · ${acc.algorithm} · ${acc.period}s", color = SecColors.TextDim, fontSize = 11.sp)
                    Row {
                        IconButton(onClick = { vm.toggleAccountPin(acc) }) {
                            Icon(Icons.Rounded.PushPin, contentDescription = "Pin", tint = if (acc.pinned) SecColors.Cyan else SecColors.TextMuted, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { vm.openSubView(FullPageRoute.QrExport(acc)) }) {
                            Icon(Icons.Rounded.QrCode2, contentDescription = "QR & secret", tint = SecColors.TextMuted, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { vm.openSubView(FullPageRoute.AccountForm(editing = acc)) }) {
                            Icon(Icons.Rounded.Edit, contentDescription = "Edit", tint = SecColors.TextMuted, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { vm.requestDeleteTotp(acc.id) }) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = SecColors.DangerLight, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }

        InlineConfirmRow(
            visible = confirming,
            prompt = "Remove ${acc.issuer}?",
            busy = deleting,
            onCancel = { vm.requestDeleteTotp(null) },
            onConfirm = { vm.confirmDeleteTotp(acc) }
        )
    }
}

@Composable
private fun PasswordListContent(state: SecfactorUiState, vm: SecfactorViewModel, ctx: Context) {
    val q = state.searchQuery.trim().lowercase()
    val filtered = state.passwords.filter { p ->
        val matchFilter = when (state.selectedFilter) {
            "all" -> true
            "pinned" -> p.pinned
            else -> p.category == state.selectedFilter
        }
        val matchSearch = q.isEmpty() || p.title.lowercase().contains(q) || p.username.lowercase().contains(q) || p.website.lowercase().contains(q)
        matchFilter && matchSearch
    }

    LazyColumn(contentPadding = PaddingValues(14.dp), modifier = Modifier.fillMaxSize()) {
        item { SearchAndFilterHeader(state, vm, "Search saved passwords…") }

        if (filtered.isEmpty()) {
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(SecColors.Surface).border(1.dp, SecColors.Border, RoundedCornerShape(16.dp)).padding(28.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Icon(Icons.Rounded.Key, contentDescription = null, tint = SecColors.Sky, modifier = Modifier.size(36.dp))
                    Text(if (state.passwords.isEmpty()) "No saved passwords yet" else "No matching passwords", color = Color.White, fontSize = 16.sp, fontWeight = FontWeight.SemiBold)
                    Button(onClick = { vm.openSubView(FullPageRoute.PasswordForm()) }, colors = ButtonDefaults.buttonColors(containerColor = SecColors.Sky)) {
                        Text("Add Password", fontSize = 13.sp)
                    }
                }
            }
        } else {
            item {
                Column(
                    modifier = Modifier.fillMaxWidth().clip(RoundedCornerShape(16.dp)).background(SecColors.Surface).border(1.dp, SecColors.Border, RoundedCornerShape(16.dp))
                ) {
                    filtered.forEachIndexed { idx, pw ->
                        if (idx > 0) HorizontalDivider(color = SecColors.Border)
                        PasswordGroupedRow(pw, state, vm, ctx)
                    }
                }
            }
        }
    }
}

@Composable
private fun PasswordGroupedRow(pw: PasswordEntry, state: SecfactorUiState, vm: SecfactorViewModel, ctx: Context) {
    val confirming = state.confirmDeletePwId == pw.id
    val deleting = state.deletingPwId == pw.id
    val expanded = pw.id in state.expandedPwIds && !confirming
    val revealed = pw.id in state.revealedPwIds && !state.privacyBlur
    val passCopied = state.copiedPwKey == "${pw.id}:password"
    val userCopied = state.copiedPwKey == "${pw.id}:username"

    Column(modifier = Modifier.fillMaxWidth()) {
        Row(
            modifier = Modifier.fillMaxWidth().padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.weight(1f).clickable(enabled = !confirming) { vm.toggleExpandPw(pw.id) },
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                MonogramBadge(pw.title, pw.accentColor)
                Column(modifier = Modifier.weight(1f)) {
                    Row(verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(pw.title, color = Color.White, fontSize = 15.sp, fontWeight = FontWeight.SemiBold, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        if (pw.pinned) Icon(Icons.Rounded.PushPin, contentDescription = null, tint = SecColors.Sky, modifier = Modifier.size(13.dp))
                    }
                    Text(
                        when {
                            passCopied -> "Password copied"
                            userCopied -> "Username copied"
                            else -> pw.username.ifEmpty { pw.category }
                        },
                        color = if (passCopied || userCopied) SecColors.EmeraldLight else SecColors.TextMuted,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
            IconButton(onClick = { copyToClipboard(ctx, pw.title, pw.password); vm.markPwCopied(pw.id, "password") }) {
                Icon(if (passCopied) Icons.Rounded.Check else Icons.Rounded.ContentCopy, contentDescription = "Copy password", tint = if (passCopied) SecColors.EmeraldLight else SecColors.Sky, modifier = Modifier.size(18.dp))
            }
            if (!confirming) {
                Icon(
                    if (expanded) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                    contentDescription = "Toggle details",
                    tint = if (expanded) SecColors.SkyLight else SecColors.TextDim,
                    modifier = Modifier.size(20.dp).clickable { vm.toggleExpandPw(pw.id) }
                )
            }
        }

        AnimatedVisibility(visible = expanded, enter = expandVertically() + fadeIn(), exit = shrinkVertically() + fadeOut()) {
            Column(modifier = Modifier.padding(horizontal = 14.dp, vertical = 6.dp)) {
                HorizontalDivider(color = SecColors.Border.copy(alpha = 0.55f))
                if (pw.username.isNotEmpty()) {
                    Row(modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text("USERNAME", color = SecColors.TextDim, fontSize = 10.sp)
                            Text(pw.username, color = SecColors.TextSecondary, fontSize = 13.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                        IconButton(onClick = { copyToClipboard(ctx, "Username", pw.username); vm.markPwCopied(pw.id, "username") }) {
                            Icon(if (userCopied) Icons.Rounded.Check else Icons.Rounded.ContentCopy, contentDescription = "Copy username", tint = if (userCopied) SecColors.EmeraldLight else SecColors.TextMuted, modifier = Modifier.size(17.dp))
                        }
                    }
                    HorizontalDivider(color = SecColors.Border.copy(alpha = 0.35f))
                }
                Row(modifier = Modifier.fillMaxWidth().padding(vertical = 8.dp), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("PASSWORD", color = SecColors.TextDim, fontSize = 10.sp)
                        Text(if (revealed) pw.password else "••••••••••••", color = SecColors.TextSecondary, fontSize = 13.sp, fontFamily = FontFamily.Monospace, maxLines = 1, overflow = TextOverflow.Ellipsis)
                    }
                    IconButton(onClick = { vm.toggleRevealPw(pw.id) }) {
                        Icon(if (revealed) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility, contentDescription = "Reveal", tint = SecColors.TextMuted, modifier = Modifier.size(17.dp))
                    }
                }
                Row(modifier = Modifier.fillMaxWidth(), verticalAlignment = Alignment.CenterVertically, horizontalArrangement = Arrangement.SpaceBetween) {
                    if (pw.website.isNotEmpty()) {
                        Row(
                            modifier = Modifier.clickable {
                                val target = if (pw.website.startsWith("http")) pw.website else "https://${pw.website}"
                                runCatching { ctx.startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(target))) }
                            }.padding(vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(Icons.Rounded.OpenInNew, contentDescription = null, tint = SecColors.SkyLight, modifier = Modifier.size(14.dp))
                            Text(pw.website.removePrefix("https://").removePrefix("http://"), color = SecColors.SkyLight, fontSize = 12.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
                        }
                    } else {
                        Text(pw.notes.ifEmpty { pw.category }, color = SecColors.TextDim, fontSize = 11.sp)
                    }
                    Row {
                        IconButton(onClick = { vm.togglePasswordPin(pw) }) {
                            Icon(Icons.Rounded.PushPin, contentDescription = "Pin", tint = if (pw.pinned) SecColors.Sky else SecColors.TextMuted, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { vm.openSubView(FullPageRoute.PasswordForm(editing = pw)) }) {
                            Icon(Icons.Rounded.Edit, contentDescription = "Edit", tint = SecColors.TextMuted, modifier = Modifier.size(18.dp))
                        }
                        IconButton(onClick = { vm.requestDeletePw(pw.id) }) {
                            Icon(Icons.Rounded.Delete, contentDescription = "Delete", tint = SecColors.DangerLight, modifier = Modifier.size(18.dp))
                        }
                    }
                }
            }
        }

        InlineConfirmRow(
            visible = confirming,
            prompt = "Remove ${pw.title}?",
            busy = deleting,
            onCancel = { vm.requestDeletePw(null) },
            onConfirm = { vm.confirmDeletePw(pw) }
        )
    }
}
