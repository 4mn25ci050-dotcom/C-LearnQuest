package com.clearnquest.ui.screens

import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.unit.dp
import com.clearnquest.ui.CLearnStateHolder
import com.clearnquest.ui.theme.EmeraldAccent
import com.clearnquest.ui.theme.IndigoPrimary

private val AVATARS = listOf("🦊", "🐼", "🦁", "🐸", "🦉", "🚀", "⚡")

@Composable
fun ProfileSyncScreen(state: CLearnStateHolder) {
    val st = state.student
    var serverUrl by remember(st.serverUrl) { mutableStateOf(st.serverUrl) }
    var identifier by remember { mutableStateOf("aarav") }
    var password by remember { mutableStateOf("student123") }
    var regMode by remember { mutableStateOf(false) }
    var regFullName by remember { mutableStateOf("") }
    var regUsername by remember { mutableStateOf("") }
    var regEmail by remember { mutableStateOf("") }
    var statusMsg by remember { mutableStateOf<String?>(null) }
    var busy by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "${st.avatarEmoji} ${st.fullName} (@${st.username})",
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = "Class ${st.standardGrade} · Level ${st.currentLevel} · ${st.totalXp} XP · ${st.coins} Coins",
                    color = IndigoPrimary,
                    fontWeight = FontWeight.SemiBold,
                )
                Text("Choose Avatar", fontWeight = FontWeight.Bold)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    AVATARS.forEach { em ->
                        FilterChip(
                            selected = st.avatarEmoji == em,
                            onClick = { state.selectAvatar(em) },
                            label = { Text(em) },
                        )
                    }
                }
            }
        }

        // Sync Engine & Queue Card
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "🔄 Offline Sync & School Backend",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                Text(text = state.syncBannerMessage, color = Color(0xFF334155))
                Text(
                    text = "Pending Sync Queue: ${state.pendingOutbox.size} events",
                    fontWeight = FontWeight.Bold,
                    color = IndigoPrimary,
                )
                if (st.lastSyncedAt != null) {
                    Text(
                        text = "Last synced: ${st.lastSyncedAt}",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF64748B),
                    )
                }

                OutlinedTextField(
                    value = serverUrl,
                    onValueChange = { serverUrl = it },
                    label = { Text("School API URL (10.0.2.2 for Android Emulator)") },
                    modifier = Modifier.fillMaxWidth(),
                )
                Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                    OutlinedButton(onClick = {
                        state.updateServerUrl(serverUrl)
                        statusMsg = "Saved server URL."
                    }) {
                        Text("Save URL")
                    }
                    Button(
                        onClick = {
                            state.updateServerUrl(serverUrl)
                            busy = true
                            state.triggerSync { outcome ->
                                busy = false
                                statusMsg = outcome.message
                            }
                        },
                        enabled = !busy,
                        colors = ButtonDefaults.buttonColors(containerColor = EmeraldAccent),
                    ) {
                        Text(if (busy) "Syncing..." else "Sync Now")
                    }
                }

                state.pendingOutbox.take(5).forEach { ev ->
                    Text(
                        text = "• [${ev.status}] ${ev.activityType} (${ev.activityId}) — ${ev.scorePercent}%",
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF475569),
                    )
                }
                if (state.rejectedOutbox.isNotEmpty()) {
                    Text(
                        text = "Server Validation Notices (${state.rejectedOutbox.size}):",
                        fontWeight = FontWeight.Bold,
                        color = Color(0xFFBE123C),
                    )
                    state.rejectedOutbox.take(3).forEach { ev ->
                        Text(
                            text = "• [REJECTED] ${ev.activityType} (${ev.activityId}): ${ev.lastError ?: "Rejected by backend"}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFFBE123C),
                        )
                    }
                }
            }
        }

        // School Account Login / Register
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = if (st.accessToken.isNotBlank()) {
                        "School Account Connected"
                    } else {
                        "Connect School Account (Optional Offline, Required to Sync)"
                    },
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )

                if (st.accessToken.isNotBlank()) {
                    Text("Signed in as @${st.username}. Offline progress syncs automatically when online.")
                    OutlinedButton(onClick = {
                        state.logoutAccount()
                        statusMsg = "Switched to Offline Guest mode."
                    }) {
                        Text("Sign Out (Stay Offline)")
                    }
                } else {
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        FilterChip(selected = !regMode, onClick = { regMode = false }, label = { Text("Sign In") })
                        FilterChip(selected = regMode, onClick = { regMode = true }, label = { Text("Register") })
                    }
                    if (!regMode) {
                        OutlinedTextField(
                            value = identifier,
                            onValueChange = { identifier = it },
                            label = { Text("Username or Email") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = { Text("Password") },
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = {
                                state.updateServerUrl(serverUrl)
                                busy = true
                                state.loginOnline(identifier, password) { res ->
                                    busy = false
                                    statusMsg = res.getOrElse { "Login error: ${it.message}" }
                                }
                            },
                            enabled = !busy,
                        ) {
                            Text("Sign In & Sync")
                        }
                    } else {
                        OutlinedTextField(
                            value = regFullName,
                            onValueChange = { regFullName = it },
                            label = { Text("Full Name") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = regUsername,
                            onValueChange = { regUsername = it },
                            label = { Text("Username") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = regEmail,
                            onValueChange = { regEmail = it },
                            label = { Text("Email") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                        OutlinedTextField(
                            value = password,
                            onValueChange = { password = it },
                            label = { Text("Password") },
                            visualTransformation = PasswordVisualTransformation(),
                            modifier = Modifier.fillMaxWidth(),
                        )
                        Button(
                            onClick = {
                                state.updateServerUrl(serverUrl)
                                busy = true
                                state.registerOnline(
                                    fullName = regFullName,
                                    username = regUsername,
                                    email = regEmail,
                                    password = password,
                                    grade = st.standardGrade,
                                    avatar = st.avatarEmoji,
                                ) { res ->
                                    busy = false
                                    statusMsg = res.getOrElse { "Register error: ${it.message}" }
                                }
                            },
                            enabled = !busy,
                        ) {
                            Text("Create Student Account & Sync")
                        }
                    }
                }

                if (statusMsg != null) {
                    Text(text = statusMsg!!, fontWeight = FontWeight.SemiBold, color = IndigoPrimary)
                }
            }
        }
    }
}

