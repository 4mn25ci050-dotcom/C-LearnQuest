package com.clearnquest

import com.clearnquest.data.CurriculumLoader
import com.clearnquest.data.OfflineCEvaluator
import com.clearnquest.model.DailyChallengeAttemptRecord
import com.clearnquest.model.SyncOutboxRecord
import com.clearnquest.sync.SyncPolicy
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncPolicyAndDailyChallengeTest {
    @Test
    fun parsesDailyChallengeOptionsAndExpectedOutput() {
        val json = """
            {
              "tracks": [],
              "badges": [],
              "dailyChallenge": {
                "id": "dc-quiz-1",
                "dateKey": "2026-12-06",
                "title": "Pointer Basics",
                "prompt": "Which operator gets the address?",
                "standardGrade": 9,
                "type": "QUIZ",
                "options": ["*", "&", "%"],
                "correctIndex": 1,
                "starterCode": "",
                "expectedOutput": "",
                "xpReward": 45,
                "coinReward": 20
              }
            }
        """.trimIndent()
        val bundle = CurriculumLoader.parseJson(json)
        val dc = bundle.dailyChallenge!!
        assertEquals("dc-quiz-1", dc.id)
        assertEquals("QUIZ", dc.type)
        assertEquals(3, dc.options.size)
        assertEquals(1, dc.correctIndex)
    }

    @Test
    fun evaluatesCodingDailyChallengeOffline() {
        val code = """
            #include <stdio.h>
            int main() {
                printf("%d\n", 4 * 6);
                return 0;
            }
        """.trimIndent()
        val res = OfflineCEvaluator.run(code)
        assertTrue(res.compiled)
        assertEquals("24", OfflineCEvaluator.normalizeOutput(res.stdout))
    }

    @Test
    fun partitionsAckedDuplicateAndRejectedOutboxResultsSafely() {
        val partition = SyncPolicy.partitionPushResults(
            listOf(
                Triple("ev-1", "ACKED", ""),
                Triple("ev-2", "DUPLICATE_IGNORED", "Already synchronized."),
                Triple("ev-3", "REJECTED_INVALID", "Submission did not match expected output."),
                Triple("ev-4", "REJECTED_LOCKED", "Lesson is locked."),
            )
        )
        assertEquals(listOf("ev-1", "ev-2"), partition.ackedIds)
        assertEquals(2, partition.rejectedReasons.size)
        assertTrue(partition.rejectedReasons.containsKey("ev-3"))
        assertTrue(partition.rejectedReasons.containsKey("ev-4"))
    }

    @Test
    fun scopesOutboxAndDailyAttemptsByAccountKeyAndAutoSyncPolicy() {
        val aaravEvent = SyncOutboxRecord(
            clientEventId = "evt-aarav",
            accountKey = "student-aarav",
            lessonId = "daily-challenge",
            activityId = "dc-1",
            activityType = "DAILY_CHALLENGE",
            submittedCode = "int main(){return 0;}",
            passed = true,
            scorePercent = 100,
            durationSeconds = 20,
            completedAtIso = "2026-12-06T06:00:00Z",
        )
        val mayaAttempt = DailyChallengeAttemptRecord(
            id = "dc-maya-1",
            accountKey = "student-maya",
            challengeId = "dc-1",
            submittedCode = "int main(){return 0;}",
            passed = true,
            scorePercent = 100,
            completedAtIso = "2026-12-06T06:05:00Z",
        )
        assertEquals("student-aarav", aaravEvent.accountKey)
        assertEquals("student-maya", mayaAttempt.accountKey)
        assertTrue(SyncPolicy.shouldTriggerAutoSync("jwt-token", online = true))
        assertFalse(SyncPolicy.shouldTriggerAutoSync("", online = true))
        assertFalse(SyncPolicy.shouldTriggerAutoSync("jwt-token", online = false))
    }
}

