package com.clearnquest.ui.screens

import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.runtime.mutableStateMapOf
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
import com.clearnquest.model.LessonModel
import com.clearnquest.ui.CLearnStateHolder
import com.clearnquest.ui.theme.CodeBg
import com.clearnquest.ui.theme.CodeText
import com.clearnquest.ui.theme.EmeraldAccent
import com.clearnquest.ui.theme.EmeraldSoft
import com.clearnquest.ui.theme.IndigoPrimary
import com.clearnquest.ui.theme.IndigoSoft

@Composable
fun LearnScreen(
    state: CLearnStateHolder,
    spec: AdaptiveSpec,
    onOpenPractice: (String) -> Unit,
) {
    val lessons = state.allLessonsInGrade(state.student.standardGrade)
    val selectedLesson = state.findLesson(state.selectedLessonId) ?: lessons.firstOrNull()

    if (spec.useTwoPaneWorkspace) {
        Row(
            modifier = Modifier.fillMaxSize(),
            horizontalArrangement = Arrangement.spacedBy(16.dp),
        ) {
            LessonSelectorPane(
                lessons = lessons,
                selectedId = selectedLesson?.id,
                unlocked = state.unlockedLessons,
                completed = state.completedLessons,
                onSelect = { state.selectLesson(it) },
                modifier = Modifier
                    .weight(0.36f)
                    .fillMaxHeight(),
            )
            if (selectedLesson != null) {
                LessonReaderPane(
                    lesson = selectedLesson,
                    state = state,
                    onOpenPractice = onOpenPractice,
                    modifier = Modifier
                        .weight(0.64f)
                        .fillMaxHeight(),
                )
            }
        }
    } else {
        Column(
            modifier = Modifier.fillMaxSize(),
            verticalArrangement = Arrangement.spacedBy(12.dp),
        ) {
            // Compact horizontally scrollable lesson chips (supports teacher-added lessons cleanly)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
            ) {
                lessons.forEach { l ->
                    val active = l.id == selectedLesson?.id
                    val passed = l.id in state.completedLessons
                    FilterChip(
                        selected = active,
                        onClick = { state.selectLesson(l.id) },
                        label = {
                            Text(
                                text = "L${l.orderIndex}: ${l.title}${if (passed) " ✅" else ""}",
                                maxLines = 1,
                                fontWeight = if (active) FontWeight.Bold else FontWeight.Normal,
                            )
                        },
                    )
                }
            }
            if (selectedLesson != null) {
                LessonReaderPane(
                    lesson = selectedLesson,
                    state = state,
                    onOpenPractice = onOpenPractice,
                    modifier = Modifier.fillMaxSize(),
                )
            }
        }
    }
}

@Composable
private fun LessonSelectorPane(
    lessons: List<LessonModel>,
    selectedId: String?,
    unlocked: Set<String>,
    completed: Map<String, Int>,
    onSelect: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    Column(
        modifier = modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(10.dp),
    ) {
        Text(
            text = "Chapters & Lessons",
            style = MaterialTheme.typography.titleMedium,
            fontWeight = FontWeight.Bold,
        )
        lessons.forEach { lesson ->
            val active = lesson.id == selectedId
            val isPassed = lesson.id in completed
            val isUnlocked = lesson.id in unlocked
            Card(
                modifier = Modifier
                    .fillMaxWidth()
                    .clickable { onSelect(lesson.id) },
                colors = CardDefaults.cardColors(
                    containerColor = when {
                        active -> IndigoSoft
                        isPassed -> EmeraldSoft
                        else -> Color.White
                    }
                ),
                shape = RoundedCornerShape(16.dp),
            ) {
                Column(modifier = Modifier.padding(14.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Lesson ${lesson.orderIndex} · ${if (isPassed) "✅ Passed" else if (isUnlocked) "🔓 Open" else "🔒 Locked"}",
                        style = MaterialTheme.typography.labelMedium,
                        color = IndigoPrimary,
                        fontWeight = FontWeight.Bold,
                    )
                    Text(text = lesson.title, fontWeight = FontWeight.Bold)
                    Text(
                        text = lesson.summary,
                        style = MaterialTheme.typography.bodySmall,
                        color = Color(0xFF475569),
                    )
                }
            }
        }
    }
}

@Composable
private fun LessonReaderPane(
    lesson: LessonModel,
    state: CLearnStateHolder,
    onOpenPractice: (String) -> Unit,
    modifier: Modifier = Modifier,
) {
    val firstEx = lesson.examples.firstOrNull()
    var exampleCode by remember(lesson.id) { mutableStateOf(firstEx?.code.orEmpty()) }
    var exampleStdin by remember(lesson.id) { mutableStateOf(firstEx?.stdinSample.orEmpty()) }
    var exampleOutput by remember(lesson.id) { mutableStateOf<String?>(null) }
    var exampleError by remember(lesson.id) { mutableStateOf(false) }

    val selectedAnswers = remember(lesson.id) { mutableStateMapOf<String, Int>() }
    var testResultMsg by remember(lesson.id) { mutableStateOf<String?>(null) }

    Column(
        modifier = modifier.verticalScroll(rememberScrollState()),
        verticalArrangement = Arrangement.spacedBy(14.dp),
    ) {
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text(
                    text = "Class ${lesson.standardGrade} · ${lesson.difficulty} · +${lesson.xpReward} XP",
                    style = MaterialTheme.typography.labelLarge,
                    color = IndigoPrimary,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = lesson.title,
                    style = MaterialTheme.typography.headlineSmall,
                    fontWeight = FontWeight.Bold,
                )
                Text(
                    text = lesson.notesMarkdown.replace("### ", "\n• ").replace("**", ""),
                    style = MaterialTheme.typography.bodyMedium,
                )

                if (lesson.keyTakeaways.isNotEmpty()) {
                    Surface(color = EmeraldSoft, shape = RoundedCornerShape(12.dp)) {
                        Column(modifier = Modifier.padding(12.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                            Text("Key Takeaways", fontWeight = FontWeight.Bold, color = Color(0xFF065F46))
                            lesson.keyTakeaways.forEach { t ->
                                Text("✓ $t", style = MaterialTheme.typography.bodySmall, color = Color(0xFF065F46))
                            }
                        }
                    }
                }
            }
        }

        // Interactive Offline Example
        if (firstEx != null) {
            Card(
                colors = CardDefaults.cardColors(containerColor = Color.White),
                shape = RoundedCornerShape(18.dp),
            ) {
                Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "💻 Try Interactive Example Offline: ${firstEx.title}",
                        style = MaterialTheme.typography.titleMedium,
                        fontWeight = FontWeight.Bold,
                    )
                    OutlinedTextField(
                        value = exampleCode,
                        onValueChange = { exampleCode = it },
                        modifier = Modifier.fillMaxWidth(),
                        textStyle = MaterialTheme.typography.bodySmall.copy(fontFamily = FontFamily.Monospace),
                        minLines = 6,
                    )
                    if (firstEx.stdinSample.isNotEmpty() || exampleCode.contains("scanf")) {
                        OutlinedTextField(
                            value = exampleStdin,
                            onValueChange = { exampleStdin = it },
                            label = { Text("Sample Input (stdin)") },
                            modifier = Modifier.fillMaxWidth(),
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        Button(
                            onClick = {
                                val res = state.runCodeOffline(exampleCode, exampleStdin)
                                exampleError = !res.compiled
                                exampleOutput = if (res.compiled) res.stdout.ifBlank { "(no output)" } else res.compileError
                            },
                            colors = ButtonDefaults.buttonColors(containerColor = EmeraldAccent),
                        ) {
                            Text("Run C Offline")
                        }
                        if (lesson.activities.isNotEmpty() && lesson.id in state.unlockedLessons) {
                            OutlinedButton(onClick = { onOpenPractice(lesson.id) }) {
                                Text("Open Practice Lab (${lesson.activities.size})")
                            }
                        }
                    }
                    if (exampleOutput != null) {
                        Column(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(12.dp))
                                .background(CodeBg)
                                .padding(12.dp)
                        ) {
                            Text(
                                text = exampleOutput!!,
                                color = if (exampleError) Color(0xFFFDA4AF) else CodeText,
                                fontFamily = FontFamily.Monospace,
                                style = MaterialTheme.typography.bodySmall,
                            )
                        }
                    }
                }
            }
        }

        // Offline Topic Test Checkpoint
        val lessonUnlocked = lesson.id in state.unlockedLessons
        Card(
            colors = CardDefaults.cardColors(containerColor = Color.White),
            shape = RoundedCornerShape(18.dp),
        ) {
            Column(modifier = Modifier.padding(18.dp), verticalArrangement = Arrangement.spacedBy(12.dp)) {
                Text(
                    text = "🎯 ${lesson.topicTest.title} (Pass ${lesson.topicTest.passPercent}%)",
                    style = MaterialTheme.typography.titleMedium,
                    fontWeight = FontWeight.Bold,
                )
                if (!lessonUnlocked) {
                    Text(
                        text = "🔒 Chapter Locked — Pass the previous lesson's Topic Test first to unlock practice labs and Topic Test rewards.",
                        style = MaterialTheme.typography.bodyMedium,
                        color = Color(0xFFB45309),
                        fontWeight = FontWeight.SemiBold,
                    )
                }
                lesson.topicTest.questions.forEachIndexed { qi, q ->
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(text = "${qi + 1}. ${q.prompt}", fontWeight = FontWeight.SemiBold)
                        q.options.forEachIndexed { oi, opt ->
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .clickable(enabled = lessonUnlocked) { selectedAnswers[q.id] = oi },
                            ) {
                                RadioButton(
                                    selected = selectedAnswers[q.id] == oi,
                                    enabled = lessonUnlocked,
                                    onClick = { selectedAnswers[q.id] = oi },
                                )
                                Text(text = opt, style = MaterialTheme.typography.bodyMedium)
                            }
                        }
                    }
                }
                Button(
                    enabled = lessonUnlocked,
                    onClick = {
                        val (score, passed) = state.submitTopicTestOffline(lesson, selectedAnswers)
                        testResultMsg = if (passed) {
                            "🎉 Passed with $score%! Earned +${lesson.xpReward} XP & unlocked next lesson!"
                        } else {
                            "Scored $score% (need ${lesson.topicTest.passPercent}%). Review and retry!"
                        }
                    },
                ) {
                    Text(if (lessonUnlocked) "Submit Topic Test Offline" else "Locked Until Previous Lesson Passed")
                }
                if (testResultMsg != null) {
                    Text(
                        text = testResultMsg!!,
                        fontWeight = FontWeight.Bold,
                        color = if (testResultMsg!!.startsWith("🎉")) Color(0xFF065F46) else Color(0xFFBE123C),
                    )
                }
            }
        }
    }
}

