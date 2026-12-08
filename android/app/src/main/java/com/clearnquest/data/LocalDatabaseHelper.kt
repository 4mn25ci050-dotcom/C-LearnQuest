package com.clearnquest.data

import android.content.ContentValues
import android.content.Context
import android.database.sqlite.SQLiteDatabase
import android.database.sqlite.SQLiteOpenHelper
import com.clearnquest.model.BadgeModel
import com.clearnquest.model.CurriculumBundle
import com.clearnquest.model.DailyChallengeAttemptRecord
import com.clearnquest.model.StudentState
import com.clearnquest.model.SyncOutboxRecord
import com.clearnquest.model.XpHistoryItem
import java.time.Instant
import java.util.UUID

class LocalDatabaseHelper(context: Context) :
    SQLiteOpenHelper(context, "clearnquest_offline.db", null, 2) {

    companion object {
        const val GUEST_ACCOUNT_KEY = "offline-guest"
        private const val DEFAULT_SERVER_URL = "http://10.0.2.2:4000/api/v1"
        private val STARTER_LESSONS = listOf(
            "std5-l1",
            "std6-l1",
            "std7-l1",
            "std8-l1",
            "std9-l1",
            "std10-l1",
        )
    }

    override fun onCreate(db: SQLiteDatabase) {
        createV2Schema(db)
        seedSessionRow(db, GUEST_ACCOUNT_KEY, DEFAULT_SERVER_URL)
        seedGuestProfile(db)
        seedStarterLessons(db, GUEST_ACCOUNT_KEY)
    }

    override fun onUpgrade(db: SQLiteDatabase, oldVersion: Int, newVersion: Int) {
        if (oldVersion < 2) {
            createV2Schema(db)

            var legacyAccountKey = GUEST_ACCOUNT_KEY
            var legacyServerUrl = DEFAULT_SERVER_URL

            if (tableExists(db, "student_state")) {
                db.rawQuery("SELECT * FROM student_state WHERE id = 1", null).use { c ->
                    if (c.moveToFirst()) {
                        val rawStudentId = c.getString(c.getColumnIndexOrThrow("studentId"))
                        legacyAccountKey = rawStudentId.ifBlank { GUEST_ACCOUNT_KEY }
                        legacyServerUrl = c.getString(c.getColumnIndexOrThrow("serverUrl"))
                            .ifBlank { DEFAULT_SERVER_URL }

                        val cv = ContentValues().apply {
                            put("accountKey", legacyAccountKey)
                            put("userId", c.getString(c.getColumnIndexOrThrow("userId")))
                            put("studentId", legacyAccountKey)
                            put("username", c.getString(c.getColumnIndexOrThrow("username")))
                            put("fullName", c.getString(c.getColumnIndexOrThrow("fullName")))
                            put("standardGrade", c.getInt(c.getColumnIndexOrThrow("standardGrade")))
                            put("avatarEmoji", c.getString(c.getColumnIndexOrThrow("avatarEmoji")))
                            put("totalXp", c.getInt(c.getColumnIndexOrThrow("totalXp")))
                            put("coins", c.getInt(c.getColumnIndexOrThrow("coins")))
                            put("currentLevel", c.getInt(c.getColumnIndexOrThrow("currentLevel")))
                            put("streakDays", c.getInt(c.getColumnIndexOrThrow("streakDays")))
                            put("accessToken", c.getString(c.getColumnIndexOrThrow("accessToken")))
                            put("refreshToken", c.getString(c.getColumnIndexOrThrow("refreshToken")))
                            val lastSyncIdx = c.getColumnIndex("lastSyncedAt")
                            if (lastSyncIdx >= 0 && !c.isNull(lastSyncIdx)) {
                                put("lastSyncedAt", c.getString(lastSyncIdx))
                            } else {
                                putNull("lastSyncedAt")
                            }
                            val seqIdx = c.getColumnIndex("lastPulledSeq")
                            put("lastPulledSeq", if (seqIdx >= 0) c.getInt(seqIdx) else 0)
                        }
                        db.insertWithOnConflict(
                            "account_profiles",
                            null,
                            cv,
                            SQLiteDatabase.CONFLICT_IGNORE
                        )
                    }
                }
            }

            seedSessionRow(db, legacyAccountKey, legacyServerUrl)
            seedGuestProfile(db)
            seedStarterLessons(db, GUEST_ACCOUNT_KEY)
            seedStarterLessons(db, legacyAccountKey)

            // Non-destructively copy all legacy v1 records into the matching account scope
            if (tableExists(db, "unlocked_lessons")) {
                db.execSQL(
                    "INSERT OR IGNORE INTO unlocked_lessons_v2 (accountKey, lessonId) SELECT ?, lessonId FROM unlocked_lessons",
                    arrayOf(legacyAccountKey)
                )
            }
            if (tableExists(db, "completed_lessons")) {
                db.execSQL(
                    "INSERT OR IGNORE INTO completed_lessons_v2 (accountKey, lessonId, bestScore) SELECT ?, lessonId, bestScore FROM completed_lessons",
                    arrayOf(legacyAccountKey)
                )
            }
            if (tableExists(db, "completed_activities")) {
                db.execSQL(
                    "INSERT OR IGNORE INTO completed_activities_v2 (accountKey, activityId, bestScore) SELECT ?, activityId, bestScore FROM completed_activities",
                    arrayOf(legacyAccountKey)
                )
            }
            if (tableExists(db, "earned_badges")) {
                db.execSQL(
                    "INSERT OR IGNORE INTO earned_badges_v2 (accountKey, badgeCode, earnedAtIso) SELECT ?, badgeCode, earnedAtIso FROM earned_badges",
                    arrayOf(legacyAccountKey)
                )
            }
            if (tableExists(db, "xp_history")) {
                db.execSQL(
                    "INSERT OR IGNORE INTO xp_history_v2 (id, accountKey, reason, refId, deltaXp, deltaCoins, createdAtIso) SELECT id, ?, reason, refId, deltaXp, deltaCoins, createdAtIso FROM xp_history",
                    arrayOf(legacyAccountKey)
                )
            }
            if (tableExists(db, "sync_outbox")) {
                db.execSQL(
                    """
                    INSERT OR IGNORE INTO sync_outbox_v2 (
                        clientEventId, accountKey, lessonId, activityId, activityType,
                        submittedCode, answersJson, selectedIndex, passed, scorePercent,
                        durationSeconds, completedAtIso, status, lastError
                    )
                    SELECT
                        clientEventId, ?, lessonId, activityId, activityType,
                        submittedCode, answersJson, NULL, passed, scorePercent,
                        durationSeconds, completedAtIso, status, NULL
                    FROM sync_outbox
                    """.trimIndent(),
                    arrayOf(legacyAccountKey)
                )
            }
        }
    }

    private fun tableExists(db: SQLiteDatabase, name: String): Boolean {
        db.rawQuery(
            "SELECT name FROM sqlite_master WHERE type = 'table' AND name = ?",
            arrayOf(name)
        ).use { c ->
            return c.moveToFirst()
        }
    }

    private fun createV2Schema(db: SQLiteDatabase) {
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS app_session (
                id INTEGER PRIMARY KEY CHECK (id = 1),
                activeAccountKey TEXT NOT NULL,
                serverUrl TEXT NOT NULL
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS account_profiles (
                accountKey TEXT PRIMARY KEY,
                userId TEXT NOT NULL,
                studentId TEXT NOT NULL,
                username TEXT NOT NULL,
                fullName TEXT NOT NULL,
                standardGrade INTEGER NOT NULL,
                avatarEmoji TEXT NOT NULL,
                totalXp INTEGER NOT NULL,
                coins INTEGER NOT NULL,
                currentLevel INTEGER NOT NULL,
                streakDays INTEGER NOT NULL,
                accessToken TEXT NOT NULL,
                refreshToken TEXT NOT NULL,
                lastSyncedAt TEXT,
                lastPulledSeq INTEGER NOT NULL DEFAULT 0
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS unlocked_lessons_v2 (
                accountKey TEXT NOT NULL,
                lessonId TEXT NOT NULL,
                PRIMARY KEY (accountKey, lessonId)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS completed_lessons_v2 (
                accountKey TEXT NOT NULL,
                lessonId TEXT NOT NULL,
                bestScore INTEGER NOT NULL,
                PRIMARY KEY (accountKey, lessonId)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS completed_activities_v2 (
                accountKey TEXT NOT NULL,
                activityId TEXT NOT NULL,
                bestScore INTEGER NOT NULL,
                PRIMARY KEY (accountKey, activityId)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS earned_badges_v2 (
                accountKey TEXT NOT NULL,
                badgeCode TEXT NOT NULL,
                earnedAtIso TEXT NOT NULL,
                PRIMARY KEY (accountKey, badgeCode)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS xp_history_v2 (
                id TEXT NOT NULL,
                accountKey TEXT NOT NULL,
                reason TEXT NOT NULL,
                refId TEXT NOT NULL,
                deltaXp INTEGER NOT NULL,
                deltaCoins INTEGER NOT NULL,
                createdAtIso TEXT NOT NULL,
                PRIMARY KEY (accountKey, id),
                UNIQUE(accountKey, reason, refId)
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS sync_outbox_v2 (
                clientEventId TEXT PRIMARY KEY,
                accountKey TEXT NOT NULL,
                lessonId TEXT NOT NULL,
                activityId TEXT NOT NULL,
                activityType TEXT NOT NULL,
                submittedCode TEXT,
                answersJson TEXT,
                selectedIndex INTEGER,
                passed INTEGER NOT NULL,
                scorePercent INTEGER NOT NULL,
                durationSeconds INTEGER NOT NULL,
                completedAtIso TEXT NOT NULL,
                status TEXT NOT NULL DEFAULT 'PENDING',
                lastError TEXT
            )
            """.trimIndent()
        )
        db.execSQL(
            """
            CREATE TABLE IF NOT EXISTS daily_challenge_attempts (
                id TEXT PRIMARY KEY,
                accountKey TEXT NOT NULL,
                challengeId TEXT NOT NULL,
                submittedCode TEXT,
                selectedIndex INTEGER,
                passed INTEGER NOT NULL,
                scorePercent INTEGER NOT NULL,
                completedAtIso TEXT NOT NULL,
                syncStatus TEXT NOT NULL DEFAULT 'PENDING'
            )
            """.trimIndent()
        )
        db.execSQL(
            "CREATE TABLE IF NOT EXISTS cached_curriculum (id INTEGER PRIMARY KEY CHECK (id = 1), bundleJson TEXT NOT NULL)"
        )
        db.execSQL(
            "CREATE INDEX IF NOT EXISTS idx_outbox_v2_account_status ON sync_outbox_v2 (accountKey, status, completedAtIso)"
        )
        db.execSQL(
            "CREATE INDEX IF NOT EXISTS idx_daily_attempts_account_challenge ON daily_challenge_attempts (accountKey, challengeId, passed)"
        )
        db.execSQL(
            "CREATE INDEX IF NOT EXISTS idx_xp_history_v2_account_created ON xp_history_v2 (accountKey, createdAtIso DESC)"
        )
    }

    private fun seedSessionRow(db: SQLiteDatabase, activeAccountKey: String, serverUrl: String) {
        db.insertWithOnConflict(
            "app_session",
            null,
            ContentValues().apply {
                put("id", 1)
                put("activeAccountKey", activeAccountKey)
                put("serverUrl", serverUrl)
            },
            SQLiteDatabase.CONFLICT_IGNORE
        )
    }

    private fun seedGuestProfile(db: SQLiteDatabase) {
        db.insertWithOnConflict(
            "account_profiles",
            null,
            ContentValues().apply {
                put("accountKey", GUEST_ACCOUNT_KEY)
                put("userId", GUEST_ACCOUNT_KEY)
                put("studentId", GUEST_ACCOUNT_KEY)
                put("username", "explorer")
                put("fullName", "Home Explorer")
                put("standardGrade", 6)
                put("avatarEmoji", "ðŸ¦Š")
                put("totalXp", 0)
                put("coins", 20)
                put("currentLevel", 1)
                put("streakDays", 1)
                put("accessToken", "")
                put("refreshToken", "")
                putNull("lastSyncedAt")
                put("lastPulledSeq", 0)
            },
            SQLiteDatabase.CONFLICT_IGNORE
        )
    }

    private fun seedStarterLessons(db: SQLiteDatabase, accountKey: String) {
        STARTER_LESSONS.forEach { lid ->
            db.insertWithOnConflict(
                "unlocked_lessons_v2",
                null,
                ContentValues().apply {
                    put("accountKey", accountKey)
                    put("lessonId", lid)
                },
                SQLiteDatabase.CONFLICT_IGNORE
            )
        }
    }

    fun getActiveAccountKey(): String {
        readableDatabase.rawQuery("SELECT activeAccountKey FROM app_session WHERE id = 1", null).use { c ->
            if (c.moveToFirst()) return c.getString(0)
        }
        return GUEST_ACCOUNT_KEY
    }

    private fun getServerUrl(): String {
        readableDatabase.rawQuery("SELECT serverUrl FROM app_session WHERE id = 1", null).use { c ->
            if (c.moveToFirst()) return c.getString(0)
        }
        return DEFAULT_SERVER_URL
    }

    fun getStudentState(accountKey: String = getActiveAccountKey()): StudentState {
        val serverUrl = getServerUrl()
        readableDatabase.rawQuery(
            "SELECT * FROM account_profiles WHERE accountKey = ?",
            arrayOf(accountKey)
        ).use { c ->
            if (c.moveToFirst()) {
                val lastSyncIdx = c.getColumnIndex("lastSyncedAt")
                return StudentState(
                    userId = c.getString(c.getColumnIndexOrThrow("userId")),
                    studentId = c.getString(c.getColumnIndexOrThrow("studentId")),
                    username = c.getString(c.getColumnIndexOrThrow("username")),
                    fullName = c.getString(c.getColumnIndexOrThrow("fullName")),
                    standardGrade = c.getInt(c.getColumnIndexOrThrow("standardGrade")),
                    avatarEmoji = c.getString(c.getColumnIndexOrThrow("avatarEmoji")),
                    totalXp = c.getInt(c.getColumnIndexOrThrow("totalXp")),
                    coins = c.getInt(c.getColumnIndexOrThrow("coins")),
                    currentLevel = c.getInt(c.getColumnIndexOrThrow("currentLevel")),
                    streakDays = c.getInt(c.getColumnIndexOrThrow("streakDays")),
                    accessToken = c.getString(c.getColumnIndexOrThrow("accessToken")),
                    refreshToken = c.getString(c.getColumnIndexOrThrow("refreshToken")),
                    serverUrl = serverUrl,
                    lastSyncedAt = if (lastSyncIdx >= 0 && !c.isNull(lastSyncIdx)) c.getString(lastSyncIdx) else null,
                    lastPulledSeq = c.getInt(c.getColumnIndexOrThrow("lastPulledSeq")),
                )
            }
        }
        return StudentState(serverUrl = serverUrl)
    }

    fun updateGradeAndServer(grade: Int? = null, serverUrl: String? = null, avatar: String? = null) {
        val db = writableDatabase
        val accountKey = getActiveAccountKey()
        if (serverUrl != null) {
            db.update(
                "app_session",
                ContentValues().apply { put("serverUrl", serverUrl.trimEnd('/')) },
                "id = 1",
                null
            )
        }
        val cv = ContentValues()
        if (grade != null) cv.put("standardGrade", grade)
        if (avatar != null) cv.put("avatarEmoji", avatar)
        if (cv.size() > 0) {
            db.update("account_profiles", cv, "accountKey = ?", arrayOf(accountKey))
        }
    }

    fun saveAuthSession(
        userId: String,
        studentId: String,
        username: String,
        fullName: String,
        grade: Int,
        avatar: String,
        accessToken: String,
        refreshToken: String,
        totalXp: Int,
        coins: Int,
        currentLevel: Int,
        streakDays: Int,
    ) {
        val db = writableDatabase
        val targetKey = studentId.ifBlank { GUEST_ACCOUNT_KEY }
        db.update(
            "app_session",
            ContentValues().apply { put("activeAccountKey", targetKey) },
            "id = 1",
            null
        )
        seedStarterLessons(db, targetKey)

        val existing = readableDatabase.rawQuery(
            "SELECT totalXp, coins, currentLevel, streakDays, lastSyncedAt, lastPulledSeq FROM account_profiles WHERE accountKey = ?",
            arrayOf(targetKey)
        ).use { c ->
            if (c.moveToFirst()) {
                val syncIdx = c.getColumnIndex("lastSyncedAt")
                TupleProfile(
                    totalXp = c.getInt(0),
                    coins = c.getInt(1),
                    currentLevel = c.getInt(2),
                    streakDays = c.getInt(3),
                    lastSyncedAt = if (syncIdx >= 0 && !c.isNull(syncIdx)) c.getString(syncIdx) else null,
                    lastPulledSeq = c.getInt(5),
                )
            } else null
        }

        val hasPendingForTarget = getPendingOutbox(targetKey).isNotEmpty()
        val effectiveXp = if (existing != null && hasPendingForTarget) maxOf(existing.totalXp, totalXp) else totalXp
        val effectiveCoins = if (existing != null && hasPendingForTarget) maxOf(existing.coins, coins) else coins
        val effectiveLevel = maxOf(1, effectiveXp / 150 + 1, currentLevel)
        val effectiveStreak = if (existing != null && hasPendingForTarget) maxOf(existing.streakDays, streakDays) else streakDays

        db.insertWithOnConflict(
            "account_profiles",
            null,
            ContentValues().apply {
                put("accountKey", targetKey)
                put("userId", userId)
                put("studentId", targetKey)
                put("username", username)
                put("fullName", fullName)
                put("standardGrade", grade)
                put("avatarEmoji", avatar)
                put("totalXp", effectiveXp)
                put("coins", effectiveCoins)
                put("currentLevel", effectiveLevel)
                put("streakDays", effectiveStreak)
                put("accessToken", accessToken)
                put("refreshToken", refreshToken)
                if (existing?.lastSyncedAt != null) put("lastSyncedAt", existing.lastSyncedAt) else putNull("lastSyncedAt")
                put("lastPulledSeq", existing?.lastPulledSeq ?: 0)
            },
            SQLiteDatabase.CONFLICT_REPLACE
        )
    }

    private data class TupleProfile(
        val totalXp: Int,
        val coins: Int,
        val currentLevel: Int,
        val streakDays: Int,
        val lastSyncedAt: String?,
        val lastPulledSeq: Int,
    )

    fun logoutSession() {
        val db = writableDatabase
        val previousKey = getActiveAccountKey()
        if (previousKey != GUEST_ACCOUNT_KEY) {
            // Clear auth tokens on the signed-out account while preserving all of its progress and outbox rows
            db.update(
                "account_profiles",
                ContentValues().apply {
                    put("accessToken", "")
                    put("refreshToken", "")
                },
                "accountKey = ?",
                arrayOf(previousKey)
            )
        }
        seedGuestProfile(db)
        seedStarterLessons(db, GUEST_ACCOUNT_KEY)
        db.update(
            "app_session",
            ContentValues().apply { put("activeAccountKey", GUEST_ACCOUNT_KEY) },
            "id = 1",
            null
        )
    }

    fun getUnlockedLessons(accountKey: String = getActiveAccountKey()): Set<String> {
        val out = mutableSetOf<String>()
        readableDatabase.rawQuery(
            "SELECT lessonId FROM unlocked_lessons_v2 WHERE accountKey = ?",
            arrayOf(accountKey)
        ).use { c ->
            while (c.moveToNext()) out.add(c.getString(0))
        }
        return out
    }

    fun getCompletedLessons(accountKey: String = getActiveAccountKey()): Map<String, Int> {
        val out = mutableMapOf<String, Int>()
        readableDatabase.rawQuery(
            "SELECT lessonId, bestScore FROM completed_lessons_v2 WHERE accountKey = ?",
            arrayOf(accountKey)
        ).use { c ->
            while (c.moveToNext()) out[c.getString(0)] = c.getInt(1)
        }
        return out
    }

    fun getCompletedActivities(accountKey: String = getActiveAccountKey()): Map<String, Int> {
        val out = mutableMapOf<String, Int>()
        readableDatabase.rawQuery(
            "SELECT activityId, bestScore FROM completed_activities_v2 WHERE accountKey = ?",
            arrayOf(accountKey)
        ).use { c ->
            while (c.moveToNext()) out[c.getString(0)] = c.getInt(1)
        }
        return out
    }

    fun getEarnedBadges(accountKey: String = getActiveAccountKey()): Set<String> {
        val out = mutableSetOf<String>()
        readableDatabase.rawQuery(
            "SELECT badgeCode FROM earned_badges_v2 WHERE accountKey = ?",
            arrayOf(accountKey)
        ).use { c ->
            while (c.moveToNext()) out.add(c.getString(0))
        }
        return out
    }

    fun getXpHistory(accountKey: String = getActiveAccountKey()): List<XpHistoryItem> {
        val out = mutableListOf<XpHistoryItem>()
        readableDatabase.rawQuery(
            "SELECT id, deltaXp, deltaCoins, reason, createdAtIso FROM xp_history_v2 WHERE accountKey = ? ORDER BY createdAtIso DESC LIMIT 30",
            arrayOf(accountKey)
        ).use { c ->
            while (c.moveToNext()) {
                out.add(
                    XpHistoryItem(
                        id = c.getString(0),
                        deltaXp = c.getInt(1),
                        deltaCoins = c.getInt(2),
                        reason = c.getString(3),
                        createdAtIso = c.getString(4),
                    )
                )
            }
        }
        return out
    }

    fun getDailyChallengeAttempts(
        accountKey: String = getActiveAccountKey()
    ): List<DailyChallengeAttemptRecord> {
        val out = mutableListOf<DailyChallengeAttemptRecord>()
        readableDatabase.rawQuery(
            "SELECT * FROM daily_challenge_attempts WHERE accountKey = ? ORDER BY completedAtIso DESC",
            arrayOf(accountKey)
        ).use { c ->
            while (c.moveToNext()) {
                val codeIdx = c.getColumnIndex("submittedCode")
                val selIdx = c.getColumnIndex("selectedIndex")
                out.add(
                    DailyChallengeAttemptRecord(
                        id = c.getString(c.getColumnIndexOrThrow("id")),
                        accountKey = c.getString(c.getColumnIndexOrThrow("accountKey")),
                        challengeId = c.getString(c.getColumnIndexOrThrow("challengeId")),
                        submittedCode = if (codeIdx >= 0 && !c.isNull(codeIdx)) c.getString(codeIdx) else null,
                        selectedIndex = if (selIdx >= 0 && !c.isNull(selIdx)) c.getInt(selIdx) else null,
                        passed = c.getInt(c.getColumnIndexOrThrow("passed")) == 1,
                        scorePercent = c.getInt(c.getColumnIndexOrThrow("scorePercent")),
                        completedAtIso = c.getString(c.getColumnIndexOrThrow("completedAtIso")),
                        syncStatus = c.getString(c.getColumnIndexOrThrow("syncStatus")),
                    )
                )
            }
        }
        return out
    }

    fun isDailyChallengeCompleted(
        challengeId: String,
        accountKey: String = getActiveAccountKey()
    ): Boolean {
        readableDatabase.rawQuery(
            "SELECT 1 FROM daily_challenge_attempts WHERE accountKey = ? AND challengeId = ? AND passed = 1 LIMIT 1",
            arrayOf(accountKey, challengeId)
        ).use { c ->
            return c.moveToFirst()
        }
    }

    fun awardXpIdempotent(
        reason: String,
        refId: String,
        deltaXp: Int,
        deltaCoins: Int,
        accountKey: String = getActiveAccountKey(),
    ): Boolean {
        val db = writableDatabase
        val nowIso = Instant.now().toString()
        val inserted = db.insertWithOnConflict(
            "xp_history_v2",
            null,
            ContentValues().apply {
                put("id", UUID.randomUUID().toString())
                put("accountKey", accountKey)
                put("reason", reason)
                put("refId", refId)
                put("deltaXp", deltaXp)
                put("deltaCoins", deltaCoins)
                put("createdAtIso", nowIso)
            },
            SQLiteDatabase.CONFLICT_IGNORE
        )
        if (inserted == -1L) return false

        val st = getStudentState(accountKey)
        val newXp = st.totalXp + deltaXp
        val newCoins = st.coins + deltaCoins
        val newLevel = maxOf(1, newXp / 150 + 1)
        db.update(
            "account_profiles",
            ContentValues().apply {
                put("totalXp", newXp)
                put("coins", newCoins)
                put("currentLevel", newLevel)
            },
            "accountKey = ?",
            arrayOf(accountKey)
        )
        return true
    }

    fun recordTopicTestResult(
        lessonId: String,
        topicTestId: String,
        nextLessonId: String?,
        answersJson: String?,
        scorePercent: Int,
        passed: Boolean,
        durationSeconds: Int = 30,
        xpReward: Int,
        coinReward: Int,
        allBadges: List<BadgeModel>,
    ): List<BadgeModel> {
        val db = writableDatabase
        val accountKey = getActiveAccountKey()
        val nowIso = Instant.now().toString()
        if (passed) {
            val prevBest = getCompletedLessons(accountKey)[lessonId] ?: 0
            db.insertWithOnConflict(
                "completed_lessons_v2",
                null,
                ContentValues().apply {
                    put("accountKey", accountKey)
                    put("lessonId", lessonId)
                    put("bestScore", maxOf(prevBest, scorePercent))
                },
                SQLiteDatabase.CONFLICT_REPLACE
            )
            db.insertWithOnConflict(
                "unlocked_lessons_v2",
                null,
                ContentValues().apply {
                    put("accountKey", accountKey)
                    put("lessonId", lessonId)
                },
                SQLiteDatabase.CONFLICT_IGNORE
            )
            if (nextLessonId != null) {
                db.insertWithOnConflict(
                    "unlocked_lessons_v2",
                    null,
                    ContentValues().apply {
                        put("accountKey", accountKey)
                        put("lessonId", nextLessonId)
                    },
                    SQLiteDatabase.CONFLICT_IGNORE
                )
            }
            awardXpIdempotent("TOPIC_TEST_PASS", lessonId, xpReward, coinReward, accountKey)
        }

        db.insertWithOnConflict(
            "sync_outbox_v2",
            null,
            ContentValues().apply {
                put("clientEventId", UUID.randomUUID().toString())
                put("accountKey", accountKey)
                put("lessonId", lessonId)
                put("activityId", topicTestId)
                put("activityType", "QUIZ")
                putNull("submittedCode")
                if (answersJson != null) put("answersJson", answersJson) else putNull("answersJson")
                putNull("selectedIndex")
                put("passed", if (passed) 1 else 0)
                put("scorePercent", scorePercent)
                put("durationSeconds", durationSeconds)
                put("completedAtIso", nowIso)
                put("status", "PENDING")
                putNull("lastError")
            },
            SQLiteDatabase.CONFLICT_IGNORE
        )

        return evaluateLocalBadges(allBadges, scorePercent == 100, accountKey = accountKey)
    }

    fun recordOfflineActivityAttempt(
        lessonId: String,
        activityId: String,
        activityType: String,
        submittedCode: String?,
        answersJson: String?,
        passed: Boolean,
        scorePercent: Int,
        durationSeconds: Int,
        xpReward: Int,
        coinReward: Int,
        allBadges: List<BadgeModel>,
    ): List<BadgeModel> {
        val db = writableDatabase
        val accountKey = getActiveAccountKey()
        val nowIso = Instant.now().toString()
        if (passed) {
            val prevBest = getCompletedActivities(accountKey)[activityId] ?: 0
            db.insertWithOnConflict(
                "completed_activities_v2",
                null,
                ContentValues().apply {
                    put("accountKey", accountKey)
                    put("activityId", activityId)
                    put("bestScore", maxOf(prevBest, scorePercent))
                },
                SQLiteDatabase.CONFLICT_REPLACE
            )
            awardXpIdempotent("ACTIVITY_PASS", activityId, xpReward, coinReward, accountKey)
        }

        val eventId = UUID.randomUUID().toString()
        db.insertWithOnConflict(
            "sync_outbox_v2",
            null,
            ContentValues().apply {
                put("clientEventId", eventId)
                put("accountKey", accountKey)
                put("lessonId", lessonId)
                put("activityId", activityId)
                put("activityType", activityType)
                if (submittedCode != null) put("submittedCode", submittedCode) else putNull("submittedCode")
                if (answersJson != null) put("answersJson", answersJson) else putNull("answersJson")
                putNull("selectedIndex")
                put("passed", if (passed) 1 else 0)
                put("scorePercent", scorePercent)
                put("durationSeconds", durationSeconds)
                put("completedAtIso", nowIso)
                put("status", "PENDING")
                putNull("lastError")
            },
            SQLiteDatabase.CONFLICT_IGNORE
        )
        return evaluateLocalBadges(
            allBadges,
            perfectTest = false,
            activityType = activityType,
            passed = passed,
            accountKey = accountKey
        )
    }

    fun recordDailyChallengeAttempt(
        challengeId: String,
        submittedCode: String?,
        selectedIndex: Int?,
        passed: Boolean,
        scorePercent: Int,
        xpReward: Int,
        coinReward: Int,
        allBadges: List<BadgeModel>,
        durationSeconds: Int = 30,
    ): List<BadgeModel> {
        val db = writableDatabase
        val accountKey = getActiveAccountKey()
        val nowIso = Instant.now().toString()
        val eventId = UUID.randomUUID().toString()

        db.insertWithOnConflict(
            "daily_challenge_attempts",
            null,
            ContentValues().apply {
                put("id", eventId)
                put("accountKey", accountKey)
                put("challengeId", challengeId)
                if (submittedCode != null) put("submittedCode", submittedCode) else putNull("submittedCode")
                if (selectedIndex != null) put("selectedIndex", selectedIndex) else putNull("selectedIndex")
                put("passed", if (passed) 1 else 0)
                put("scorePercent", scorePercent)
                put("completedAtIso", nowIso)
                put("syncStatus", "PENDING")
            },
            SQLiteDatabase.CONFLICT_REPLACE
        )

        val answersStr = if (selectedIndex != null) """{"selectedIndex":$selectedIndex}""" else null
        db.insertWithOnConflict(
            "sync_outbox_v2",
            null,
            ContentValues().apply {
                put("clientEventId", eventId)
                put("accountKey", accountKey)
                put("lessonId", "daily-challenge")
                put("activityId", challengeId)
                put("activityType", "DAILY_CHALLENGE")
                if (submittedCode != null) put("submittedCode", submittedCode) else putNull("submittedCode")
                if (answersStr != null) put("answersJson", answersStr) else putNull("answersJson")
                if (selectedIndex != null) put("selectedIndex", selectedIndex) else putNull("selectedIndex")
                put("passed", if (passed) 1 else 0)
                put("scorePercent", scorePercent)
                put("durationSeconds", durationSeconds)
                put("completedAtIso", nowIso)
                put("status", "PENDING")
                putNull("lastError")
            },
            SQLiteDatabase.CONFLICT_IGNORE
        )

        if (passed) {
            awardXpIdempotent("DAILY_CHALLENGE", challengeId, xpReward, coinReward, accountKey)
        }
        return evaluateLocalBadges(
            allBadges,
            perfectTest = false,
            activityType = "DAILY_CHALLENGE",
            passed = passed,
            accountKey = accountKey
        )
    }

    private fun evaluateLocalBadges(
        allBadges: List<BadgeModel>,
        perfectTest: Boolean = false,
        activityType: String? = null,
        passed: Boolean = false,
        accountKey: String = getActiveAccountKey(),
    ): List<BadgeModel> {
        val earned = getEarnedBadges(accountKey).toMutableSet()
        val state = getStudentState(accountKey)
        val completedCount = getCompletedActivities(accountKey).size + getCompletedLessons(accountKey).size

        val candidateCodes = mutableListOf<String>()
        if (completedCount >= 1) candidateCodes.add("FIRST_HELLO")
        if (perfectTest) candidateCodes.add("QUIZ_WHIZ")
        if (passed && activityType == "DEBUG") candidateCodes.add("BUG_SQUASHER")
        if (passed && (activityType == "PUZZLE" || activityType == "CODE_ARRANGEMENT")) {
            candidateCodes.add("PUZZLE_PRO")
        }
        if (state.totalXp >= 250) candidateCodes.add("XP_250")
        if (state.totalXp >= 1000) candidateCodes.add("XP_1000")

        val newlyUnlocked = mutableListOf<BadgeModel>()
        val nowIso = Instant.now().toString()
        for (code in candidateCodes) {
            if (code in earned) continue
            val badge = allBadges.firstOrNull { it.code == code } ?: continue
            writableDatabase.insertWithOnConflict(
                "earned_badges_v2",
                null,
                ContentValues().apply {
                    put("accountKey", accountKey)
                    put("badgeCode", code)
                    put("earnedAtIso", nowIso)
                },
                SQLiteDatabase.CONFLICT_IGNORE
            )
            earned.add(code)
            awardXpIdempotent("BADGE_$code", code, badge.xpBonus, badge.coinBonus, accountKey)
            newlyUnlocked.add(badge)
        }
        return newlyUnlocked
    }

    fun retryRejectedDailyChallengeOutbox(
        accountKey: String = getActiveAccountKey()
    ): Int {
        if (accountKey.isBlank()) return 0

        val values = ContentValues().apply {
            put("status", "PENDING")
            putNull("lastError")
        }

        return writableDatabase.update(
            "sync_outbox_v2",
            values,
            "accountKey = ? AND activityType = ? AND status = ?",
            arrayOf(accountKey, "DAILY_CHALLENGE", "REJECTED")
        )
    }
    fun getPendingOutbox(accountKey: String = getActiveAccountKey()): List<SyncOutboxRecord> =
        queryOutboxByStatus(accountKey, "PENDING")
    fun movePendingGuestOutboxToAccount(targetAccountKey: String): Int {
        if (targetAccountKey.isBlank() || targetAccountKey == GUEST_ACCOUNT_KEY) return 0

        val values = ContentValues().apply {
            put("accountKey", targetAccountKey)
        }

        return writableDatabase.update(
            "sync_outbox_v2",
            values,
            "accountKey = ? AND status = ?",
            arrayOf(GUEST_ACCOUNT_KEY, "PENDING")
        )
    }

    fun getRejectedOutbox(accountKey: String = getActiveAccountKey()): List<SyncOutboxRecord> =
        queryOutboxByStatus(accountKey, "REJECTED")

    private fun queryOutboxByStatus(accountKey: String, status: String): List<SyncOutboxRecord> {
        val out = mutableListOf<SyncOutboxRecord>()
        readableDatabase.rawQuery(
            "SELECT * FROM sync_outbox_v2 WHERE accountKey = ? AND status = ? ORDER BY completedAtIso ASC",
            arrayOf(accountKey, status)
        ).use { c ->
            while (c.moveToNext()) {
                val codeIdx = c.getColumnIndex("submittedCode")
                val ansIdx = c.getColumnIndex("answersJson")
                val selIdx = c.getColumnIndex("selectedIndex")
                val errIdx = c.getColumnIndex("lastError")
                out.add(
                    SyncOutboxRecord(
                        clientEventId = c.getString(c.getColumnIndexOrThrow("clientEventId")),
                        accountKey = c.getString(c.getColumnIndexOrThrow("accountKey")),
                        lessonId = c.getString(c.getColumnIndexOrThrow("lessonId")),
                        activityId = c.getString(c.getColumnIndexOrThrow("activityId")),
                        activityType = c.getString(c.getColumnIndexOrThrow("activityType")),
                        submittedCode = if (codeIdx >= 0 && !c.isNull(codeIdx)) c.getString(codeIdx) else null,
                        answersJson = if (ansIdx >= 0 && !c.isNull(ansIdx)) c.getString(ansIdx) else null,
                        selectedIndex = if (selIdx >= 0 && !c.isNull(selIdx)) c.getInt(selIdx) else null,
                        passed = c.getInt(c.getColumnIndexOrThrow("passed")) == 1,
                        scorePercent = c.getInt(c.getColumnIndexOrThrow("scorePercent")),
                        durationSeconds = c.getInt(c.getColumnIndexOrThrow("durationSeconds")),
                        completedAtIso = c.getString(c.getColumnIndexOrThrow("completedAtIso")),
                        status = c.getString(c.getColumnIndexOrThrow("status")),
                        lastError = if (errIdx >= 0 && !c.isNull(errIdx)) c.getString(errIdx) else null,
                    )
                )
            }
        }
        return out
    }

    fun markOutboxSynced(
        clientEventIds: List<String>,
        status: String,
        accountKey: String = getActiveAccountKey(),
    ) {
        val db = writableDatabase
        for (id in clientEventIds) {
            db.update(
                "sync_outbox_v2",
                ContentValues().apply {
                    put("status", status)
                    putNull("lastError")
                },
                "clientEventId = ? AND accountKey = ?",
                arrayOf(id, accountKey)
            )
            db.update(
                "daily_challenge_attempts",
                ContentValues().apply { put("syncStatus", "SYNCED") },
                "id = ? AND accountKey = ?",
                arrayOf(id, accountKey)
            )
        }
    }

    fun markOutboxRejected(
        rejectedReasons: Map<String, String>,
        accountKey: String = getActiveAccountKey(),
    ) {
        val db = writableDatabase
        for ((id, reason) in rejectedReasons) {
            db.update(
                "sync_outbox_v2",
                ContentValues().apply {
                    put("status", "REJECTED")
                    put("lastError", reason)
                },
                "clientEventId = ? AND accountKey = ?",
                arrayOf(id, accountKey)
            )
            db.update(
                "daily_challenge_attempts",
                ContentValues().apply { put("syncStatus", "REJECTED") },
                "id = ? AND accountKey = ?",
                arrayOf(id, accountKey)
            )
        }
    }

    fun applyServerPullSnapshot(
        targetAccountKey: String = getActiveAccountKey(),
        totalXp: Int,
        coins: Int,
        currentLevel: Int,
        streakDays: Int,
        serverSeq: Int,
        syncedAtIso: String,
        unlockedLessonIds: List<String>,
        completedActivityIds: List<String>,
        earnedBadgeCodes: List<String>,
        passedLessons: Map<String, Int> = emptyMap(),
        dailyChallengeId: String? = null,
        dailyChallengeCompletedToday: Boolean = false,
    ) {
        val db = writableDatabase
        val local = getStudentState(targetAccountKey)
        val hasPending = getPendingOutbox(targetAccountKey).isNotEmpty()
        val finalXp = if (hasPending) maxOf(local.totalXp, totalXp) else totalXp
        val finalCoins = if (hasPending) maxOf(local.coins, coins) else coins
        val finalLevel = if (hasPending) maxOf(local.currentLevel, currentLevel) else maxOf(1, currentLevel)
        val finalStreak = if (hasPending) maxOf(local.streakDays, streakDays) else streakDays

        db.update(
            "account_profiles",
            ContentValues().apply {
                put("totalXp", finalXp)
                put("coins", finalCoins)
                put("currentLevel", finalLevel)
                put("streakDays", finalStreak)
                put("lastPulledSeq", serverSeq)
                put("lastSyncedAt", syncedAtIso)
            },
            "accountKey = ?",
            arrayOf(targetAccountKey)
        )

        if (!hasPending) {
            db.delete("unlocked_lessons_v2", "accountKey = ?", arrayOf(targetAccountKey))
            db.delete("completed_activities_v2", "accountKey = ?", arrayOf(targetAccountKey))
            db.delete("completed_lessons_v2", "accountKey = ?", arrayOf(targetAccountKey))
            db.delete("earned_badges_v2", "accountKey = ?", arrayOf(targetAccountKey))
            seedStarterLessons(db, targetAccountKey)
        }

        for (lid in unlockedLessonIds) {
            db.insertWithOnConflict(
                "unlocked_lessons_v2",
                null,
                ContentValues().apply {
                    put("accountKey", targetAccountKey)
                    put("lessonId", lid)
                },
                SQLiteDatabase.CONFLICT_IGNORE
            )
        }
        val prevLessons = getCompletedLessons(targetAccountKey)
        for ((lid, score) in passedLessons) {
            val prev = prevLessons[lid] ?: 0
            db.insertWithOnConflict(
                "completed_lessons_v2",
                null,
                ContentValues().apply {
                    put("accountKey", targetAccountKey)
                    put("lessonId", lid)
                    put("bestScore", maxOf(prev, score))
                },
                SQLiteDatabase.CONFLICT_REPLACE
            )
        }
        for (aid in completedActivityIds) {
            db.insertWithOnConflict(
                "completed_activities_v2",
                null,
                ContentValues().apply {
                    put("accountKey", targetAccountKey)
                    put("activityId", aid)
                    put("bestScore", 100)
                },
                SQLiteDatabase.CONFLICT_IGNORE
            )
        }
        for (code in earnedBadgeCodes) {
            db.insertWithOnConflict(
                "earned_badges_v2",
                null,
                ContentValues().apply {
                    put("accountKey", targetAccountKey)
                    put("badgeCode", code)
                    put("earnedAtIso", syncedAtIso)
                },
                SQLiteDatabase.CONFLICT_IGNORE
            )
        }

        if (dailyChallengeId != null && dailyChallengeCompletedToday) {
            val alreadyRecorded = isDailyChallengeCompleted(dailyChallengeId, targetAccountKey)
            if (!alreadyRecorded) {
                db.insertWithOnConflict(
                    "daily_challenge_attempts",
                    null,
                    ContentValues().apply {
                        put("id", "server-$targetAccountKey-$dailyChallengeId")
                        put("accountKey", targetAccountKey)
                        put("challengeId", dailyChallengeId)
                        putNull("submittedCode")
                        putNull("selectedIndex")
                        put("passed", 1)
                        put("scorePercent", 100)
                        put("completedAtIso", syncedAtIso)
                        put("syncStatus", "SYNCED")
                    },
                    SQLiteDatabase.CONFLICT_IGNORE
                )
            }
        }
    }

    fun saveCachedCurriculumJson(bundleJson: String) {
        writableDatabase.insertWithOnConflict(
            "cached_curriculum",
            null,
            ContentValues().apply {
                put("id", 1)
                put("bundleJson", bundleJson)
            },
            SQLiteDatabase.CONFLICT_REPLACE
        )
    }

    
    fun loadCachedCurriculumOrAssets(context: Context): CurriculumBundle {
        readableDatabase.rawQuery(
            "SELECT bundleJson FROM cached_curriculum WHERE id = 1",
            null
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                runCatching {
                    return CurriculumLoader.parseJson(cursor.getString(0))
                }
            }
        }

        return CurriculumLoader.loadFromAssets(context)
    }

    fun loadCachedCurriculumJsonOrAssets(context: Context): String {
        readableDatabase.rawQuery(
            "SELECT bundleJson FROM cached_curriculum WHERE id = 1",
            null
        ).use { cursor ->
            if (cursor.moveToFirst()) {
                val cachedJson = cursor.getString(0)

                val isValid = runCatching {
                    CurriculumLoader.parseJson(cachedJson)
                }.isSuccess

                if (isValid) {
                    return cachedJson
                }
            }
        }

        return context.assets
            .open("curriculum_bundle.json")
            .bufferedReader()
            .use { it.readText() }
    }
}
