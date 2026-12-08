package com.clearnquest.model

enum class ActivityKind {
    QUIZ,
    PUZZLE,
    DEBUG,
    CODE_ARRANGEMENT,
    C_CODING,
}

data class CodeExampleModel(
    val id: String,
    val title: String,
    val description: String,
    val code: String,
    val expectedOutput: String,
    val stdinSample: String = "",
)

data class TestCaseModel(
    val stdin: String = "",
    val expectedOutput: String,
    val description: String = "",
)

data class TopicQuestionModel(
    val id: String,
    val prompt: String,
    val options: List<String>,
    val correctIndex: Int,
    val explanation: String,
)

data class TopicTestModel(
    val id: String,
    val title: String,
    val passPercent: Int,
    val questions: List<TopicQuestionModel>,
)

data class ActivityModel(
    val id: String,
    val lessonId: String,
    val orderIndex: Int,
    val type: ActivityKind,
    val title: String,
    val prompt: String,
    val xpReward: Int,
    val coinReward: Int,
    val options: List<String> = emptyList(),
    val correctIndex: Int = 0,
    val explanation: String = "",
    val template: String = "",
    val blankAnswer: String = "",
    val choices: List<String> = emptyList(),
    val arrangementLines: List<String> = emptyList(),
    val starterCode: String = "",
    val solutionHint: String = "",
    val testCases: List<TestCaseModel> = emptyList(),
)

data class LessonModel(
    val id: String,
    val levelId: String,
    val standardGrade: Int,
    val orderIndex: Int,
    val title: String,
    val summary: String,
    val difficulty: String,
    val estimatedMinutes: Int,
    val notesMarkdown: String,
    val examples: List<CodeExampleModel>,
    val keyTakeaways: List<String>,
    val xpReward: Int,
    val coinReward: Int,
    val topicTest: TopicTestModel,
    val activities: List<ActivityModel>,
)

data class LevelModel(
    val id: String,
    val orderIndex: Int,
    val title: String,
    val description: String,
    val icon: String,
    val lessons: List<LessonModel>,
)

data class GradeTrackModel(
    val id: String,
    val standardGrade: Int,
    val title: String,
    val tierName: String,
    val accentColor: String,
    val levels: List<LevelModel>,
)

data class BadgeModel(
    val id: String,
    val code: String,
    val title: String,
    val description: String,
    val icon: String,
    val xpBonus: Int,
    val coinBonus: Int,
)

data class DailyChallengeModel(
    val id: String,
    val dateKey: String,
    val title: String,
    val prompt: String,
    val standardGrade: Int,
    val type: String,
    val options: List<String> = emptyList(),
    val correctIndex: Int = 0,
    val starterCode: String,
    val expectedOutput: String,
    val xpReward: Int,
    val coinReward: Int,
)

data class DailyChallengeAttemptRecord(
    val id: String,
    val accountKey: String,
    val challengeId: String,
    val submittedCode: String? = null,
    val selectedIndex: Int? = null,
    val passed: Boolean,
    val scorePercent: Int,
    val completedAtIso: String,
    val syncStatus: String = "PENDING",
)

data class CurriculumBundle(
    val tracks: List<GradeTrackModel>,
    val badges: List<BadgeModel>,
    val dailyChallenge: DailyChallengeModel?,
)

data class StudentState(
    val userId: String = "offline-guest",
    val studentId: String = "offline-guest",
    val username: String = "explorer",
    val fullName: String = "Home Explorer",
    val standardGrade: Int = 6,
    val avatarEmoji: String = "🦊",
    val totalXp: Int = 0,
    val coins: Int = 20,
    val currentLevel: Int = 1,
    val streakDays: Int = 1,
    val accessToken: String = "",
    val refreshToken: String = "",
    val serverUrl: String = "http://10.0.2.2:4000/api/v1",
    val lastSyncedAt: String? = null,
    val lastPulledSeq: Int = 0,
)

data class SyncOutboxRecord(
    val clientEventId: String,
    val accountKey: String = "offline-guest",
    val lessonId: String,
    val activityId: String,
    val activityType: String,
    val submittedCode: String? = null,
    val answersJson: String? = null,
    val selectedIndex: Int? = null,
    val passed: Boolean,
    val scorePercent: Int,
    val durationSeconds: Int,
    val completedAtIso: String,
    val status: String = "PENDING",
    val lastError: String? = null,
)

data class XpHistoryItem(
    val id: String,
    val deltaXp: Int,
    val deltaCoins: Int,
    val reason: String,
    val createdAtIso: String,
)

