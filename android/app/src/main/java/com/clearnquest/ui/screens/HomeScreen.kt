package com.clearnquest.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.FilterChip
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.clearnquest.core.ui.adaptive.AdaptiveSpec
import com.clearnquest.ui.CLearnStateHolder
import com.clearnquest.ui.theme.AmberGold
import com.clearnquest.ui.theme.AmberSoft
import com.clearnquest.ui.theme.CodeBg
import com.clearnquest.ui.theme.CodeText
import com.clearnquest.ui.theme.CoralSoft
import com.clearnquest.ui.theme.CoralStreak
import com.clearnquest.ui.theme.EmeraldAccent
import com.clearnquest.ui.theme.EmeraldSoft
import com.clearnquest.ui.theme.IndigoPrimary
import com.clearnquest.ui.theme.IndigoSoft
import com.clearnquest.ui.theme.SkyAccent

@Composable
fun HomeScreen(
    state: CLearnStateHolder,
    spec: AdaptiveSpec,
    onOpenLesson: (String) -> Unit,
    onOpenSyncTab: () -> Unit,
) {
    val student = state.student
    val track = state.bundle.tracks.firstOrNull { it.standardGrade == student.standardGrade }
    val lessons = state.allLessonsInGrade(student.standardGrade)
    val daily = state.bundle.dailyChallenge
    var dailyCode by remember(daily?.id) { mutableStateOf(daily?.starterCode.orEmpty()) }
    var dailyQuizSelection by remember(daily?.id) { mutableIntStateOf(-1) }
    var dailyFeedback by remember(daily?.id, state.student.studentId) { mutableStateOf<String?>(null) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        // Hero Banner
        Box(
            modifier = Modifier
                .fillMaxWidth()
                .clip(RoundedCornerShape(22.dp))
                .background(Brush.linearGradient(listOf(Color(0xFF3730A3), IndigoPrimary, SkyAccent)))
                .padding(20.dp)
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically,
                ) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(text = student.avatarEmoji, style = MaterialTheme.typography.headlineLarge)
                        Column {
                            Text(
                                text = "Hi, ${student.fullName}!",
                                style = MaterialTheme.typography.headlineSmall,
                                color = Color.White,
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                text = "Home Offline Dashboard · Class ${student.standardGrade}",
                                style = MaterialTheme.typography.bodyMedium,
                                color = Color.White.copy(alpha = 0.9f),
                            )
                        }
                    }

                    Surface(
                        color = Color.White.copy(alpha = 0.18f),
                        shape = RoundedCornerShape(999.dp),
                        modifier = Modifier.clickable { onOpenSyncTab() },
                    ) {
                        Text(
                            text = if (state.pendingOutbox.isNotEmpty()) {
                                "⏳ ${state.pendingOutbox.size} Pending Sync"
                            } else if (state.isOnline) {
                                "🌐 Online · Synced"
                            } else {
                                "📴 Offline Ready"
                            },
                            color = Color.White,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 6.dp),
                            style = MaterialTheme.typography.labelLarge,
                        )
                    }
                }

                val xpInLevel = student.totalXp % 150
                Text(
                    text = "Level ${student.currentLevel} · $xpInLevel / 150 XP to next level",
                    color = Color.White.copy(alpha = 0.92f),
                    style = MaterialTheme.typography.labelLarge,
                )
                LinearProgressIndicator(
                    progress = { (xpInLevel / 150f).coerceIn(0f, 1f) },
                    modifier = Modifier
                        .fillMaxWidth()
                        .height(10.dp)
                        .clip(RoundedCornerShape(999.dp)),
                    color = EmeraldAccent,
                    trackColor = Color.White.copy(alpha = 0.25f),
                )
            }
        }

        // Gamification Stat Cards
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.spacedBy(10.dp),
        ) {
            StatPillCard("⚡ XP", "${student.totalXp}", IndigoSoft, IndigoPrimary, Modifier.weight(1f))
            StatPillCard("🪙 Coins", "${student.coins}", AmberSoft, Color(0xFFB45309), Modifier.weight(1f))
            StatPillCard("🔥 Streak", "${student.streakDays}d", CoralSoft, CoralStreak, Modifier.weight(1f))
            StatPillCard(
                "🏅 Badges",
                "${state.earnedBadges.size}/${state.bundle.badges.size}",
                EmeraldSoft,
                Color(0xFF065F46),
                Modifier.weight(1f),
            )
        }

        // Class 5-10 Switcher
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text("Select Class Track (5th – 10th)", fontWeight = FontWeight.Bold)
                Row(
                    modifier = Modifier.horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                ) {
                    (5..10).forEach { g ->
                        FilterChip(
                            selected = student.standardGrade == g,
                            onClick = { state.selectGrade(g) },
                            label = { Text("Class $g") },
                        )
                    }
                }
            }
        }

        // Lessons Grid (Adaptive columns for Phone vs Tablet)
        Text(
            text = track?.title ?: "Class ${student.standardGrade} Curriculum",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
        )

        val rows = lessons.chunked(spec.gridColumns)
        rows.forEach { rowItems ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                rowItems.forEach { lesson ->
                    val unlocked = lesson.id in state.unlockedLessons
                    val passed = lesson.id in state.completedLessons
                    val solvedActs = lesson.activities.count { it.id in state.completedActivities }
                    Card(
                        modifier = Modifier
                            .weight(1f)
                            .clickable { onOpenLesson(lesson.id) },
                        colors = CardDefaults.cardColors(
                            containerColor = if (passed) EmeraldSoft else Color.White,
                        ),
                        shape = RoundedCornerShape(18.dp),
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp),
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                            ) {
                                Text(
                                    text = "Lesson ${lesson.orderIndex}",
                                    color = IndigoPrimary,
                                    fontWeight = FontWeight.Bold,
                                    style = MaterialTheme.typography.labelLarge,
                                )
                                Text(
                                    text = when {
                                        passed -> "✅ Passed"
                                        unlocked -> "🔓 Unlocked"
                                        else -> "🔒 Locked"
                                    },
                                    style = MaterialTheme.typography.labelMedium,
                                )
                            }
                            Text(
                                text = lesson.title,
                                style = MaterialTheme.typography.titleMedium,
                                fontWeight = FontWeight.Bold,
                            )
                            Text(
                                text = lesson.summary,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF475569),
                                maxLines = 2,
                            )
                            Text(
                                text = "Practice: $solvedActs/${lesson.activities.size} · +${lesson.xpReward} XP",
                                style = MaterialTheme.typography.labelMedium,
                                color = IndigoPrimary,
                            )
                        }
                    }
                }
                repeat(spec.gridColumns - rowItems.size) {
                    Spacer(modifier = Modifier.weight(1f))
                }
            }
        }

        // Daily Challenge Offline Card
        if (daily != null) {
            val latestDailyAttempt = state.dailyChallengeAttempts.firstOrNull { it.challengeId == daily.id }
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = RoundedCornerShape(18.dp),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically,
                    ) {
                        Text(
                            text = "⚡ ${daily.title} (+${daily.xpReward} XP)",
                            style = MaterialTheme.typography.titleMedium,
                            fontWeight = FontWeight.Bold,
                        )
                        if (state.isDailyChallengeCompletedToday) {
                            Surface(color = EmeraldSoft, shape = RoundedCornerShape(999.dp)) {
                                Text(
                                    text = if (latestDailyAttempt?.syncStatus == "SYNCED") "✅ Synced" else "✅ Queued Offline",
                                    color = Color(0xFF065F46),
                                    style = MaterialTheme.typography.labelMedium,
                                    modifier = Modifier.padding(horizontal = 10.dp, vertical = 4.dp),
                                )
                            }
                        }
                    }
                    Text(text = daily.prompt, style = MaterialTheme.typography.bodyMedium)
                    if (daily.type == "QUIZ") {
                        daily.options.forEachIndexed { idx, opt ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable { dailyQuizSelection = idx },
                            ) {
                                RadioButton(
                                    selected = dailyQuizSelection == idx,
                                    onClick = { dailyQuizSelection = idx },
                                )
                                Text(text = opt, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    } else {
                        OutlinedTextField(
                            value = dailyCode,
                            onValueChange = { dailyCode = it },
                            modifier = Modifier.fillMaxWidth(),
                            textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                            minLines = 5,
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp), verticalAlignment = Alignment.CenterVertically) {
                        Button(
                            onClick = {
                                val (_, msg) = if (daily.type == "QUIZ") {
                                    state.submitDailyChallengeOffline(selectedIndex = dailyQuizSelection)
                                } else {
                                    state.submitDailyChallengeOffline(code = dailyCode)
                                }
                                dailyFeedback = msg
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = EmeraldAccent),
                        ) {
                            Text(if (daily.type == "QUIZ") "Submit Answer Offline" else "Run & Check Offline")
                        }
                        if (dailyFeedback != null) {
                            Text(text = dailyFeedback!!, fontWeight = FontWeight.SemiBold)
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun StatPillCard(
    label: String,
    value: String,
    bg: Color,
    fg: Color,
    modifier: Modifier = Modifier,
) {
    Surface(color = bg, shape = RoundedCornerShape(16.dp), modifier = modifier) {
        Column(
            modifier = Modifier.padding(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
        ) {
            Text(text = label, style = MaterialTheme.typography.labelMedium, color = fg)
            Text(
                text = value,
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.ExtraBold,
                color = fg,
            )
        }
    }
}

