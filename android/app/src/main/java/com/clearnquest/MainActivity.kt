package com.clearnquest

import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.padding
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.NavigationBar
import androidx.compose.material3.NavigationBarItem
import androidx.compose.material3.NavigationRail
import androidx.compose.material3.NavigationRailItem
import androidx.compose.material3.Scaffold
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.DisposableEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.clearnquest.core.ui.adaptive.TabletWidthTier
import com.clearnquest.core.ui.adaptive.computeAdaptiveSpec
import com.clearnquest.ui.CLearnStateHolder
import com.clearnquest.ui.screens.BadgesReportsScreen
import com.clearnquest.ui.screens.HomeScreen
import com.clearnquest.ui.screens.LearnScreen
import com.clearnquest.ui.screens.PracticeScreen
import com.clearnquest.ui.screens.ProfileSyncScreen
import com.clearnquest.ui.theme.CLearnQuestTheme

private enum class AppTab(val label: String, val icon: String) {
    HOME("Home", "🏠"),
    LEARN("Learn", "📖"),
    PRACTICE("Practice", "💻"),
    BADGES("Badges", "🏅"),
    SYNC("Sync", "🔄"),
}

class MainActivity : ComponentActivity() {
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()
        setContent {
            CLearnQuestTheme {
                CLearnQuestShell()
            }
        }
    }
}

@Composable
fun CLearnQuestShell() {
    val context = LocalContext.current
    val state = remember { CLearnStateHolder(context) }
    var activeTab by remember { mutableStateOf(AppTab.HOME) }

    DisposableEffect(Unit) {
        onDispose { state.cleanup() }
    }

    if (state.newlyUnlockedBadges.isNotEmpty()) {
        AlertDialog(
            onDismissRequest = { state.dismissBadgesDialog() },
            title = { Text("🎉 New Achievement Unlocked!", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                    state.newlyUnlockedBadges.forEach { badge ->
                        Text("${badge.icon} ${badge.title} — ${badge.description} (+${badge.xpBonus} XP)")
                    }
                }
            },
            confirmButton = {
                Button(onClick = { state.dismissBadgesDialog() }) {
                    Text("Awesome!")
                }
            },
        )
    }

    BoxWithConstraints(modifier = Modifier.fillMaxSize()) {
        val spec = computeAdaptiveSpec(
            widthDp = maxWidth.value.toInt(),
            heightDp = maxHeight.value.toInt(),
        )
        val useNavRail = spec.widthTier != TabletWidthTier.COMPACT

        Scaffold(
            modifier = Modifier.fillMaxSize(),
            bottomBar = {
                if (!useNavRail) {
                    NavigationBar {
                        AppTab.entries.forEach { tab ->
                            NavigationBarItem(
                                selected = activeTab == tab,
                                onClick = { activeTab = tab },
                                icon = { Text(tab.icon) },
                                label = { Text(tab.label) },
                            )
                        }
                    }
                }
            },
        ) { innerPadding ->
            Row(
                modifier = Modifier
                    .fillMaxSize()
                    .padding(innerPadding),
            ) {
                if (useNavRail) {
                    NavigationRail(modifier = Modifier.fillMaxHeight()) {
                        AppTab.entries.forEach { tab ->
                            NavigationRailItem(
                                selected = activeTab == tab,
                                onClick = { activeTab = tab },
                                icon = { Text(tab.icon) },
                                label = { Text(tab.label) },
                            )
                        }
                    }
                }

                Box(
                    modifier = Modifier
                        .weight(1f)
                        .fillMaxHeight()
                        .padding(16.dp),
                ) {
                    when (activeTab) {
                        AppTab.HOME -> HomeScreen(
                            state = state,
                            spec = spec,
                            onOpenLesson = { lessonId ->
                                state.selectLesson(lessonId)
                                activeTab = AppTab.LEARN
                            },
                            onOpenSyncTab = { activeTab = AppTab.SYNC },
                        )
                        AppTab.LEARN -> LearnScreen(
                            state = state,
                            spec = spec,
                            onOpenPractice = { lessonId ->
                                state.selectLesson(lessonId)
                                activeTab = AppTab.PRACTICE
                            },
                        )
                        AppTab.PRACTICE -> PracticeScreen(state = state, spec = spec)
                        AppTab.BADGES -> BadgesReportsScreen(state = state, spec = spec)
                        AppTab.SYNC -> ProfileSyncScreen(state = state)
                    }
                }
            }
        }
    }
}
