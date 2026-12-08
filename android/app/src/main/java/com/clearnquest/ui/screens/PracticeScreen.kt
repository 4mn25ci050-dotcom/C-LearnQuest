package com.clearnquest.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.fillMaxHeight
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
import androidx.compose.material3.RadioButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableIntStateOf
import androidx.compose.runtime.mutableStateListOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.text.font.FontFamily
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import com.clearnquest.core.ui.adaptive.AdaptiveSpec
import com.clearnquest.data.OfflineCEvaluator
import com.clearnquest.model.ActivityKind
import com.clearnquest.model.ActivityModel
import com.clearnquest.ui.CLearnStateHolder
import com.clearnquest.ui.theme.CodeBg
import com.clearnquest.ui.theme.CodeText
import com.clearnquest.ui.theme.EmeraldAccent
import com.clearnquest.ui.theme.EmeraldSoft
import com.clearnquest.ui.theme.IndigoPrimary
import com.clearnquest.ui.theme.IndigoSoft

@Composable
fun PracticeScreen(
    state: CLearnStateHolder,
    spec: AdaptiveSpec,
) {
    val lessons = state.allLessonsInGrade(state.student.standardGrade)
    val unlockedLessons = lessons.filter { it.id in state.unlockedLessons }
    val allActivities = unlockedLessons.flatMap { it.activities }
    val selectedActivity = allActivities.firstOrNull { it.id == state.selectedActivityId }
        ?: allActivities.firstOrNull()

    if (spec.useTwoPaneWorkspace) {
        Row(
            modifier = Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            ActivityListPane(
                activities = allActivities,
                selectedId = selectedActivity?.id,
                completed = state.completedActivities,
                onSelect = { state.selectActivity(it) },
                modifier = Modifier
                    .weight(0.36f)
                    .fillMaxHeight(),
            )
            Column(
                modifier = Modifier
                    .weight(0.64f)
                    .fillMaxHeight()
                    .verticalScroll(rememberScrollState()),
                verticalArrangement = Arrangement.spacedBy(14.dp),
            ) {
                if (selectedActivity != null) {
                    ActivityRunnerCard(activity = selectedActivity, state = state)
                }
                FreePlaygroundCard(state = state)
            }
        }
    } else {
        Column(
            modifier = Modifier
                .fillMaxSize()
                .verticalScroll(rememberScrollState()),
            verticalArrangement = Arrangement.spacedBy(14.dp),
        ) {
            Text(
                text = "Offline Practice Lab (Class ${state.student.standardGrade})",
                style = MaterialTheme.typography.titleLarge,
                fontWeight = FontWeight.Bold,
            )
            allActivities.forEach { act ->
                ActivityRunnerCard(activity = act, state = state)
            }
            FreePlaygroundCard(state = state)
        }
    }
}

@Composable
private fun ActivityListPane(
    activities: List<ActivityModel>,
    selectedId: String?,
    completed: Map<String, Int>,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "5 Interactive Practice Modes",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
        )
        activities.forEach { act ->
            val active = act.id == selectedId
            val done = act.id in completed
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onSelect(act.id) },
                colors = CardDefaults.cardColors(
                    containerColor = when {
                        active -> IndigoSoft
                        done -> EmeraldSoft
                        else -> Color.White
                    }
                ),
                shape = RoundedCornerShape(14.dp),
            ) {
                Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "${act.type.name} · +${act.xpReward} XP ${if (done) "✅" else ""}",
                        style = MaterialTheme.typography.labelMedium,
                        color = IndigoPrimary,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(text = act.title, fontWeight = FontWeight.SemiBold)
                }
            }
        }
    }
}

@Composable
private fun ActivityRunnerCard(
    activity: ActivityModel,
    state: CLearnStateHolder,
) {
    var selectedOpt by remember(activity.id) { mutableIntStateOf(0) }
    var puzzleAns by remember(activity.id) { mutableStateOf("") }
    val arranged = remember(activity.id) {
        mutableStateListOf<String>().apply {
            addAll(activity.arrangementLines.reversed())
        }
    }
    var code by remember(activity.id) { mutableStateOf(activity.starterCode) }
    var runOutput by remember(activity.id) { mutableStateOf<String?>(null) }
    var resultText by remember(activity.id) { mutableStateOf<String?>(null) }
    var passedState by remember(activity.id) { mutableStateOf(false) }

    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(18.dp),
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
            ) {
                Text(
                    text = "${activity.type.name} · +${activity.xpReward} XP · +${activity.coinReward} Coins",
                    color = IndigoPrimary,
                    fontWeight = FontWeight.Bold,
                    style = MaterialTheme.typography.labelLarge,
                )
                if (activity.id in state.completedActivities) {
                    Text("✅ Solved", color = Color(0xFF065F46), fontWeight = FontWeight.Bold)
                }
            }
            Text(text = activity.title, style = MaterialTheme.typography.titleMedium, fontWeight = FontWeight.Bold)
            Text(text = activity.prompt, style = MaterialTheme.typography.bodyMedium)

            when (activity.type) {
                ActivityKind.QUIZ -> {
                    activity.options.forEachIndexed { idx, opt ->
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            modifier = Modifier
                                .fillMaxWidth()
                                .clickable { selectedOpt = idx },
                        ) {
                            RadioButton(selected = selectedOpt == idx, onClick = { selectedOpt = idx })
                            Text(text = opt)
                        }
                    }
                }
                ActivityKind.PUZZLE -> {
                    Surface(color = CodeBg, shape = RoundedCornerShape(12.dp), modifier = Modifier.fillMaxWidth()) {
                        Text(
                            text = activity.template,
                            color = CodeText,
                            fontFamily = FontFamily.Monospace,
                            modifier = Modifier.padding(12.dp),
                        )
                    }
                    if (activity.choices.isNotEmpty()) {
                        Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            activity.choices.forEach { ch ->
                                FilterChip(
                                    selected = puzzleAns == ch,
                                    onClick = { puzzleAns = ch },
                                    label = { Text(ch) },
                                )
                            }
                        }
                    } else {
                        OutlinedTextField(
                            value = puzzleAns,
                            onValueChange = { puzzleAns = it },
                            label = { Text("Fill in the blank") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                }
                ActivityKind.CODE_ARRANGEMENT -> {
                    arranged.forEachIndexed { idx, line ->
                        Surface(
                            color = CodeBg,
                            shape = RoundedCornerShape(10.dp),
                            modifier = Modifier.fillMaxWidth(),
                        ) {
                            Row(
                                modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically,
                            ) {
                                Text(
                                    text = line,
                                    color = CodeText,
                                    fontFamily = FontFamily.Monospace,
                                    modifier = Modifier.weight(1f),
                                )
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    OutlinedButton(onClick = {
                                        if (idx > 0) {
                                            val tmp = arranged[idx - 1]
                                            arranged[idx - 1] = arranged[idx]
                                            arranged[idx] = tmp
                                        }
                                    }) { Text("↑") }
                                    OutlinedButton(onClick = {
                                        if (idx < arranged.lastIndex) {
                                            val tmp = arranged[idx + 1]
                                            arranged[idx + 1] = arranged[idx]
                                            arranged[idx] = tmp
                                        }
                                    }) { Text("↓") }
                                }
                            }
                        }
                    }
                }
                ActivityKind.DEBUG, ActivityKind.C_CODING -> {
                    OutlinedTextField(
                        value = code,
                        onValueChange = { code = it },
                        modifier = Modifier.fillMaxWidth(),
                        textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                        minLines = 6,
                    )
                    if (activity.solutionHint.isNotBlank()) {
                        Text(
                            text = "💡 Hint: ${activity.solutionHint}",
                            style = MaterialTheme.typography.bodySmall,
                            color = Color(0xFF475569),
                        )
                    }
                }
            }

            Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                if (activity.type == ActivityKind.DEBUG || activity.type == ActivityKind.C_CODING) {
                    OutlinedButton(onClick = {
                        val res = OfflineCEvaluator.run(code, activity.testCases.firstOrNull()?.stdin.orEmpty(), activity.testCases)
                        runOutput = if (res.compiled) {
                            buildString {
                                append(res.stdout.ifBlank { "(no output)" })
                                if (res.testCaseResults.isNotEmpty()) {
                                    append("\n--- Test Cases ---\n")
                                    res.testCaseResults.forEach { tc ->
                                        append(if (tc.passed) "✅ " else "❌ ")
                                        append("${tc.description}: expected '${tc.expectedOutput}', got '${tc.actualOutput}'\n")
                                    }
                                }
                            }
                        } else {
                            "Compile Error: ${res.compileError}"
                        }
                    }) {
                        Text("Test Offline")
                    }
                }
                Button(
                    onClick = {
                        val (ok, msg) = state.submitActivityOffline(
                            activity = activity,
                            selectedIndex = selectedOpt,
                            puzzleAnswer = puzzleAns,
                            orderedLines = arranged.toList(),
                            submittedCode = code,
                        )
                        passedState = ok
                        resultText = msg
                    },
                    colors = ButtonDefaults.buttonColors(containerColor = IndigoPrimary),
                ) {
                    Text("Submit & Queue Sync")
                }
            }

            if (runOutput != null) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(CodeBg)
                        .padding(12.dp)
                ) {
                    Text(text = runOutput!!, color = CodeText, fontFamily = FontFamily.Monospace)
                }
            }
            if (resultText != null) {
                Text(
                    text = if (passedState) "✅ $resultText" else "❌ $resultText",
                    fontWeight = FontWeight.Bold,
                    color = if (passedState) Color(0xFF065F46) else Color(0xFFBE123C),
                )
            }
        }
    }
}

@Composable
private fun FreePlaygroundCard(state: CLearnStateHolder) {
    var code by remember {
        mutableStateOf(
            """
            #include <stdio.h>

            int main() {
                for (int i = 1; i <= 5; i++) {
                    printf("Step %d\n", i);
                }
                return 0;
            }
            """.trimIndent()
        )
    }
    var stdin by remember { mutableStateOf("") }
    var output by remember { mutableStateOf<String?>(null) }

    Card(
        colors = CardDefaults.cardColors(containerColor = Color.White),
        shape = RoundedCornerShape(18.dp),
    ) {
        Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text(
                text = "🧪 Free Offline C Playground",
                style = MaterialTheme.typography.titleMedium,
                fontWeight = FontWeight.Bold,
            )
            Text(
                text = "Experiment freely with loops, arrays, functions, and structs even without internet!",
                style = MaterialTheme.typography.bodySmall,
                color = Color(0xFF475569),
            )
            OutlinedTextField(
                value = code,
                onValueChange = { code = it },
                modifier = Modifier.fillMaxWidth(),
                textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                minLines = 6,
            )
            OutlinedTextField(
                value = stdin,
                onValueChange = { stdin = it },
                label = { Text("Optional stdin") },
                modifier = Modifier.fillMaxWidth(),
            )
            Button(
                onClick = {
                    val res = state.runCodeOffline(code, stdin)
                    output = if (res.compiled) res.stdout.ifBlank { "(no output)" } else "Error: ${res.compileError}"
                },
                colors = ButtonDefaults.buttonColors(containerColor = EmeraldAccent),
            ) {
                Text("Run in Offline C Engine")
            }
            if (output != null) {
                Column(
                    modifier = Modifier
                        .fillMaxWidth()
                        .clip(RoundedCornerShape(12.dp))
                        .background(CodeBg)
                        .padding(12.dp)
                ) {
                    Text(text = output!!, color = CodeText, fontFamily = FontFamily.Monospace)
                }
            }
        }
    }
}

