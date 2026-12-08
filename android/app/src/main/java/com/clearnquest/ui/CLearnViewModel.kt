package com.clearnquest.ui

import android.content.Context
import android.net.ConnectivityManager
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.setValue
import com.clearnquest.data.LocalDatabaseHelper
import com.clearnquest.data.OfflineCEvaluator
import com.clearnquest.data.OfflineCRunResult
import com.clearnquest.model.ActivityKind
import com.clearnquest.model.ActivityModel
import com.clearnquest.model.BadgeModel
import com.clearnquest.model.CurriculumBundle
import com.clearnquest.model.DailyChallengeAttemptRecord
import com.clearnquest.model.LessonModel
import com.clearnquest.model.StudentState
import com.clearnquest.model.SyncOutboxRecord
import com.clearnquest.model.XpHistoryItem
import com.clearnquest.sync.SyncEngine
import com.clearnquest.sync.SyncOutcome
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONArray
import org.json.JSONObject

class CLearnStateHolder(private val context: Context) {
    private val db = LocalDatabaseHelper(context.applicationContext)
    private val syncEngine = SyncEngine(context.applicationContext, db)

    var bundle by mutableStateOf(db.loadCachedCurriculumOrAssets(context))
        private set
    var student by mutableStateOf(db.getStudentState())
        private set
    var unlockedLessons by mutableStateOf(db.getUnlockedLessons())
        private set
    var completedLessons by mutableStateOf(db.getCompletedLessons())
        private set
    var completedActivities by mutableStateOf(db.getCompletedActivities())
        private set
    var earnedBadges by mutableStateOf(db.getEarnedBadges())
        private set
    var pendingOutbox by mutableStateOf(db.getPendingOutbox())
        private set
    var rejectedOutbox by mutableStateOf(db.getRejectedOutbox())
        private set
    var dailyChallengeAttempts by mutableStateOf(db.getDailyChallengeAttempts())
        private set
    var xpHistory by mutableStateOf(db.getXpHistory())
        private set
    var isOnline by mutableStateOf(syncEngine.isOnline())
        private set
    var syncBannerMessage by mutableStateOf(
        if (syncEngine.isOnline()) "Connected — ready to sync" else "Offline Mode — all lessons & practice available!"
    )
        private set
    var newlyUnlockedBadges by mutableStateOf<List<BadgeModel>>(emptyList())
        private set
    var selectedLessonId by mutableStateOf("std6-l1")
        private set
    var selectedActivityId by mutableStateOf<String?>(null)
        private set

    private var netCallback: ConnectivityManager.NetworkCallback? = null

    init {
        refreshFromDb()
        selectDefaultForGrade(student.standardGrade)
        netCallback = syncEngine.registerAutoSyncCallback(
            onNetworkChanged = { online ->
                CoroutineScope(Dispatchers.Main).launch {
                    isOnline = online
                    syncBannerMessage = if (online) {
                        "Connected — syncing with School..."
                    } else {
                        "Offline Mode — progress saved safely on device"
                    }
                }
            },
            onSynced = { outcome ->
                CoroutineScope(Dispatchers.Main).launch {
                    isOnline = syncEngine.isOnline()
                    syncBannerMessage = outcome.message
                    refreshFromDb()
                }
            },
        )
    }

    fun cleanup() {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
        netCallback?.let { runCatching { cm?.unregisterNetworkCallback(it) } }
    }

    fun refreshFromDb() {
        val activeKey = db.getActiveAccountKey()
        bundle = db.loadCachedCurriculumOrAssets(context)
        student = db.getStudentState(activeKey)
        unlockedLessons = db.getUnlockedLessons(activeKey)
        completedLessons = db.getCompletedLessons(activeKey)
        completedActivities = db.getCompletedActivities(activeKey)
        earnedBadges = db.getEarnedBadges(activeKey)
        pendingOutbox = db.getPendingOutbox(activeKey)
        rejectedOutbox = db.getRejectedOutbox(activeKey)
        dailyChallengeAttempts = db.getDailyChallengeAttempts(activeKey)
        xpHistory = db.getXpHistory(activeKey)
        isOnline = syncEngine.isOnline()
    }

    val isDailyChallengeCompletedToday: Boolean
        get() {
            val dc = bundle.dailyChallenge ?: return false
            return dailyChallengeAttempts.any { it.challengeId == dc.id && it.passed }
        }

    fun selectGrade(grade: Int) {
        db.updateGradeAndServer(grade = grade)
        refreshFromDb()
        selectDefaultForGrade(grade)
    }

    fun selectAvatar(emoji: String) {
        db.updateGradeAndServer(avatar = emoji)
        refreshFromDb()
    }

    fun updateServerUrl(url: String) {
        db.updateGradeAndServer(serverUrl = url)
        refreshFromDb()
    }

    fun selectLesson(lessonId: String) {
        selectedLessonId = lessonId
        val lesson = findLesson(lessonId)
        selectedActivityId = lesson?.activities?.firstOrNull()?.id
    }

    fun selectActivity(activityId: String) {
        selectedActivityId = activityId
    }

    private fun selectDefaultForGrade(grade: Int) {
        val track = bundle.tracks.firstOrNull { it.standardGrade == grade } ?: bundle.tracks.firstOrNull()
        val firstLesson = track?.levels?.firstOrNull()?.lessons?.firstOrNull()
        if (firstLesson != null) {
            selectLesson(firstLesson.id)
        }
    }

    fun findLesson(lessonId: String): LessonModel? {
        for (track in bundle.tracks) {
            for (lvl in track.levels) {
                lvl.lessons.firstOrNull { it.id == lessonId }?.let { return it }
            }
        }
        return null
    }

    fun allLessonsInGrade(grade: Int): List<LessonModel> {
        val track = bundle.tracks.firstOrNull { it.standardGrade == grade } ?: return emptyList()
        return track.levels.flatMap { it.lessons }
    }

    fun dismissBadgesDialog() {
        newlyUnlockedBadges = emptyList()
    }

    fun runCodeOffline(code: String, stdin: String = ""): OfflineCRunResult =
        OfflineCEvaluator.run(code, stdin)

    fun submitTopicTestOffline(
        lesson: LessonModel,
        selectedAnswers: Map<String, Int>,
    ): Pair<Int, Boolean> {
        if (lesson.id !in unlockedLessons) {
            return 0 to false
        }
        val questions = lesson.topicTest.questions
        val correct = questions.count { q -> selectedAnswers[q.id] == q.correctIndex }
        val score = if (questions.isEmpty()) 100 else (correct * 100) / questions.size
        val passed = score >= lesson.topicTest.passPercent

        val trackLessons = allLessonsInGrade(lesson.standardGrade)
        val idx = trackLessons.indexOfFirst { it.id == lesson.id }
        val nextLessonId = if (idx >= 0 && idx + 1 < trackLessons.size) trackLessons[idx + 1].id else null

        val answersObj = JSONObject()
        for ((qid, optIdx) in selectedAnswers) {
            answersObj.put(qid, optIdx)
        }
        val badges = db.recordTopicTestResult(
            lessonId = lesson.id,
            topicTestId = lesson.topicTest.id,
            nextLessonId = nextLessonId,
            answersJson = answersObj.toString(),
            scorePercent = score,
            passed = passed,
            durationSeconds = 30,
            xpReward = lesson.xpReward,
            coinReward = lesson.coinReward,
            allBadges = bundle.badges,
        )
        if (badges.isNotEmpty()) {
            newlyUnlockedBadges = badges
        }
        refreshFromDb()
        if (syncEngine.isOnline() && student.accessToken.isNotBlank()) {
            triggerSync()
        }
        return score to passed
    }

    fun submitActivityOffline(
        activity: ActivityModel,
        selectedIndex: Int? = null,
        puzzleAnswer: String? = null,
        orderedLines: List<String>? = null,
        submittedCode: String? = null,
        stdin: String = "",
    ): Pair<Boolean, String> {
        if (activity.lessonId !in unlockedLessons) {
            return false to "This lesson is locked. Pass the previous lesson's Topic Test first."
        }
        var passed = false
        var scorePercent = 0
        var feedback = ""
        var answersJson: String? = null

        when (activity.type) {
            ActivityKind.QUIZ -> {
                val chosen = selectedIndex ?: -1
                passed = chosen == activity.correctIndex
                scorePercent = if (passed) 100 else 0
                feedback = if (passed) {
                    activity.explanation.ifBlank { "Awesome! Correct answer!" }
                } else {
                    "Not quite! Review the lesson and try again."
                }
                answersJson = JSONObject().put("selectedIndex", chosen).toString()
            }
            ActivityKind.PUZZLE -> {
                val ans = (puzzleAnswer ?: "").trim()
                passed = ans.equals(activity.blankAnswer.trim(), ignoreCase = true)
                scorePercent = if (passed) 100 else 0
                feedback = if (passed) {
                    activity.explanation.ifBlank { "Puzzle solved!" }
                } else {
                    "Check the blank and try again."
                }
                answersJson = JSONObject().put("answer", ans).toString()
            }
            ActivityKind.CODE_ARRANGEMENT -> {
                val lines = orderedLines.orEmpty()
                val expected = activity.arrangementLines
                val matches = expected.indices.count { i ->
                    lines.getOrNull(i)?.trim() == expected[i].trim()
                }
                scorePercent = if (expected.isEmpty()) 0 else (matches * 100) / expected.size
                passed = expected.isNotEmpty() && matches == expected.size
                feedback = if (passed) {
                    "Perfect top-to-bottom C program structure!"
                } else {
                    "Matched $matches of ${expected.size} lines."
                }
                answersJson = JSONObject().put("orderedLines", JSONArray(lines)).toString()
            }
            ActivityKind.DEBUG, ActivityKind.C_CODING -> {
                val code = (submittedCode ?: "").trim()
                val runResult = OfflineCEvaluator.run(code, stdin, activity.testCases)
                if (!runResult.compiled) {
                    feedback = "Compile error: ${runResult.compileError ?: "Check syntax."}"
                } else if (runResult.testCaseResults.isNotEmpty()) {
                    val passCount = runResult.testCaseResults.count { it.passed }
                    val total = runResult.testCaseResults.size
                    scorePercent = (passCount * 100) / total
                    passed = passCount == total
                    feedback = if (passed) {
                        "All $total/$total test cases passed offline!"
                    } else {
                        val firstFail = runResult.testCaseResults.first { !it.passed }
                        "$passCount/$total passed. Expected '${firstFail.expectedOutput}', got '${firstFail.actualOutput}'."
                    }
                } else {
                    passed = true
                    scorePercent = 100
                    feedback = "Program ran cleanly offline!"
                }
            }
        }

        val badges = db.recordOfflineActivityAttempt(
            lessonId = activity.lessonId,
            activityId = activity.id,
            activityType = activity.type.name,
            submittedCode = submittedCode,
            answersJson = answersJson,
            passed = passed,
            scorePercent = scorePercent,
            durationSeconds = 25,
            xpReward = activity.xpReward,
            coinReward = activity.coinReward,
            allBadges = bundle.badges,
        )
        if (badges.isNotEmpty()) {
            newlyUnlockedBadges = badges
        }
        refreshFromDb()
        if (syncEngine.isOnline() && student.accessToken.isNotBlank()) {
            triggerSync()
        }
        return passed to feedback
    }

    fun submitDailyChallengeOffline(
        code: String? = null,
        selectedIndex: Int? = null,
    ): Pair<Boolean, String> {
        val dc = bundle.dailyChallenge ?: return false to "No daily challenge loaded."
        var passed = false
        var scorePercent = 0
        var feedback = ""

        if (dc.type == "QUIZ") {
            val chosen = selectedIndex ?: -1
            passed = chosen == dc.correctIndex
            scorePercent = if (passed) 100 else 0
            feedback = if (passed) {
                "Daily Quiz Complete! Queued for backend sync!"
            } else {
                "Not quite — try another option!"
            }
        } else {
            val trimmedCode = (code ?: "").trim()
            val res = OfflineCEvaluator.run(trimmedCode)
            if (!res.compiled) {
                scorePercent = 0
                passed = false
                feedback = "Compile error: ${res.compileError}"
            } else {
                val actual = OfflineCEvaluator.normalizeOutput(res.stdout)
                val expected = OfflineCEvaluator.normalizeOutput(dc.expectedOutput)
                passed = actual == expected
                scorePercent = if (passed) 100 else 0
                feedback = if (passed) {
                    "Daily Quest Complete! +${dc.xpReward} XP, +${dc.coinReward} Coins!"
                } else {
                    "Expected '$expected', got '${actual.ifBlank { "(empty)" }}'."
                }
            }
        }

        val badges = db.recordDailyChallengeAttempt(
            challengeId = dc.id,
            submittedCode = if (dc.type == "QUIZ") null else code,
            selectedIndex = if (dc.type == "QUIZ") selectedIndex else null,
            passed = passed,
            scorePercent = scorePercent,
            xpReward = dc.xpReward,
            coinReward = dc.coinReward,
            allBadges = bundle.badges,
        )
        if (badges.isNotEmpty()) {
            newlyUnlockedBadges = badges
        }
        refreshFromDb()
        if (syncEngine.isOnline() && student.accessToken.isNotBlank()) {
            triggerSync()
        }
        return passed to feedback
    }

    fun triggerSync(onResult: (SyncOutcome) -> Unit = {}) {
        CoroutineScope(Dispatchers.IO).launch {
            val outcome = syncEngine.syncNow()
            withContext(Dispatchers.Main) {
                syncBannerMessage = outcome.message
                refreshFromDb()
                onResult(outcome)
            }
        }
    }

    fun loginOnline(identifier: String, password: String, onDone: (Result<String>) -> Unit) {
        CoroutineScope(Dispatchers.IO).launch {
            val res = syncEngine.loginOnline(identifier, password)
            val syncOutcome = if (res.isSuccess) syncEngine.syncNow() else null
            withContext(Dispatchers.Main) {
                refreshFromDb()
                selectDefaultForGrade(student.standardGrade)
                if (syncOutcome != null) {
                    syncBannerMessage = syncOutcome.message
                }
                onDone(res)
            }
        }
    }

    fun registerOnline(
        fullName: String,
        username: String,
        email: String,
        password: String,
        grade: Int,
        avatar: String,
        onDone: (Result<String>) -> Unit,
    ) {
        CoroutineScope(Dispatchers.IO).launch {
            val res = syncEngine.registerOnline(fullName, username, email, password, grade, avatar)
            val syncOutcome = if (res.isSuccess) syncEngine.syncNow() else null
            withContext(Dispatchers.Main) {
                refreshFromDb()
                selectDefaultForGrade(student.standardGrade)
                if (syncOutcome != null) {
                    syncBannerMessage = syncOutcome.message
                }
                onDone(res)
            }
        }
    }

    fun logoutAccount() {
        db.logoutSession()
        refreshFromDb()
        selectDefaultForGrade(student.standardGrade)
        syncBannerMessage = "Signed out — offline guest workspace active"
    }
}

