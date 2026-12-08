package com.clearnquest.ui.screens

import androidx.compose.foundation.layout.Arrangement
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
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.LinearProgressIndicator
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.clearnquest.core.ui.adaptive.AdaptiveSpec
import com.clearnquest.ui.CLearnStateHolder
import com.clearnquest.ui.theme.AmberSoft
import com.clearnquest.ui.theme.EmeraldAccent
import com.clearnquest.ui.theme.IndigoPrimary

@Composable
fun BadgesReportsScreen(
    state: CLearnStateHolder,
    spec: AdaptiveSpec,
) {
    val lessons = state.allLessonsInGrade(state.student.standardGrade)
    val badges = state.bundle.badges

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(16.dp),
    ) {
        Text(
            text = "Progress Report (Class ${state.student.standardGrade})",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
        )

        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                lessons.forEach { lesson ->
                    val doneActs = lesson.activities.count { it.id in state.completedActivities }
                    val total = lesson.activities.size.coerceAtLeast(1)
                    val passed = lesson.id in state.completedLessons
                    val pct = if (passed) 1f else doneActs.toFloat() / total.toFloat()
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(lesson.title, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = if (passed) "✅ Topic Passed (${state.completedLessons[lesson.id]}%)" else "$doneActs/${lesson.activities.size} solved",
                                color = IndigoPrimary,
                                style = MaterialTheme.typography.labelLarge,
                            )
                        }
                        LinearProgressIndicator(
                            progress = { pct },
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(8.dp)
                                .clip(RoundedCornerShape(999.dp)),
                            color = EmeraldAccent,
                        )
                    }
                }
            }
        }

        Text(
            text = "Badges & Achievements (${state.earnedBadges.size}/${badges.size})",
            style = MaterialTheme.typography.titleLarge,
            fontWeight = FontWeight.Bold,
        )

        val badgeRows = badges.chunked(spec.gridColumns)
        badgeRows.forEach { rowItems ->
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(12.dp),
            ) {
                rowItems.forEach { badge ->
                    val earned = badge.code in state.earnedBadges
                    Surface(
                        modifier = Modifier.weight(1f),
                        color = if (earned) AmberSoft else Color.White,
                        shape = RoundedCornerShape(16.dp),
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp),
                        ) {
                            Text(text = badge.icon, style = MaterialTheme.typography.headlineMedium)
                            Text(text = badge.title, fontWeight = FontWeight.Bold)
                            Text(
                                text = badge.description,
                                style = MaterialTheme.typography.bodySmall,
                                color = Color(0xFF475569),
                            )
                            Text(
                                text = if (earned) "Unlocked! (+${badge.xpBonus} XP)" else "Locked · +${badge.xpBonus} XP",
                                style = MaterialTheme.typography.labelMedium,
                                color = if (earned) Color(0xFFB45309) else Color(0xFF64748B),
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
                repeat(spec.gridColumns - rowItems.size) {
                    Spacer(modifier = Modifier.weight(1f))
                }
            }
        }

        if (state.xpHistory.isNotEmpty()) {
            Text(
                text = "Local XP & Coin Ledger",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
            )
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = RoundedCornerShape(18.dp),
            ) {
                Column(modifier = Modifier.padding(16.dp), verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    state.xpHistory.take(10).forEach { item ->
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                        ) {
                            Text(text = item.reason, fontWeight = FontWeight.SemiBold)
                            Text(
                                text = "+${item.deltaXp} XP · +${item.deltaCoins} 🪙",
                                color = IndigoPrimary,
                                fontWeight = FontWeight.Bold,
                            )
                        }
                    }
                }
            }
        }
    }
}

