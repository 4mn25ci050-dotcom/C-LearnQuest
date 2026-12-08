package com.clearnquest.data

import android.content.Context
import com.clearnquest.model.ActivityKind
import com.clearnquest.model.ActivityModel
import com.clearnquest.model.BadgeModel
import com.clearnquest.model.CodeExampleModel
import com.clearnquest.model.CurriculumBundle
import com.clearnquest.model.DailyChallengeModel
import com.clearnquest.model.GradeTrackModel
import com.clearnquest.model.LessonModel
import com.clearnquest.model.LevelModel
import com.clearnquest.model.TestCaseModel
import com.clearnquest.model.TopicQuestionModel
import com.clearnquest.model.TopicTestModel

@Suppress("UNCHECKED_CAST")
object CurriculumLoader {
    fun loadFromAssets(context: Context): CurriculumBundle {
        val raw = context.assets.open("curriculum_bundle.json").bufferedReader().use { it.readText() }
        return parseJson(raw)
    }

    fun parseJson(raw: String): CurriculumBundle {
        val root = SimpleJson.parseObject(raw)
        val tracks = parseTracks(root.list("tracks"))
        val badges = parseBadges(root.list("badges"))
        val daily = root.obj("dailyChallenge")?.let { dc ->
            DailyChallengeModel(
                id = dc.str("id", "daily-default"),
                dateKey = dc.str("dateKey"),
                title = dc.str("title", "Daily C Quest"),
                prompt = dc.str("prompt"),
                standardGrade = dc.int("standardGrade", 6),
                type = dc.str("type", "C_CODING"),
                options = dc.strList("options"),
                correctIndex = dc.int("correctIndex", 0),
                starterCode = dc.str("starterCode"),
                expectedOutput = dc.str("expectedOutput"),
                xpReward = dc.int("xpReward", 50),
                coinReward = dc.int("coinReward", 25),
            )
        }
        return CurriculumBundle(tracks = tracks, badges = badges, dailyChallenge = daily)
    }

    private fun parseTracks(list: List<Map<String, Any?>>): List<GradeTrackModel> = list.map { t ->
        val grade = t.int("standardGrade", 5)
        val levels = t.list("levels").mapIndexed { j, l ->
            val levelId = l.str("id")
            val lessons = l.list("lessons").map { parseLesson(it, levelId, grade) }
            LevelModel(
                id = levelId,
                orderIndex = l.int("orderIndex", j + 1),
                title = l.str("title"),
                description = l.str("description"),
                icon = l.str("icon", "📘"),
                lessons = lessons,
            )
        }
        GradeTrackModel(
            id = t.str("id"),
            standardGrade = grade,
            title = t.str("title"),
            tierName = t.str("tierName", "Explorer"),
            accentColor = t.str("accentColor", "#4f46e5"),
            levels = levels,
        )
    }

    private fun parseLesson(obj: Map<String, Any?>, levelId: String, grade: Int): LessonModel {
        val lessonId = obj.str("id")
        val examples = obj.list("examples").mapIndexed { i, ex ->
            CodeExampleModel(
                id = ex.str("id", "$lessonId-ex-$i"),
                title = ex.str("title", "Example"),
                description = ex.str("description"),
                code = ex.str("code"),
                expectedOutput = ex.str("expectedOutput"),
                stdinSample = ex.str("stdinSample"),
            )
        }
        val takeaways = obj.strList("keyTakeaways")
        val testObj = obj.obj("topicTest") ?: emptyMap()
        val questions = testObj.list("questions").map { q ->
            TopicQuestionModel(
                id = q.str("id"),
                prompt = q.str("prompt"),
                options = q.strList("options"),
                correctIndex = q.int("correctIndex", 0),
                explanation = q.str("explanation"),
            )
        }
        val topicTest = TopicTestModel(
            id = testObj.str("id", "test-$lessonId"),
            title = testObj.str("title", "Checkpoint"),
            passPercent = testObj.int("passPercent", 70),
            questions = questions,
        )
        val activities = obj.list("activities").map { parseActivity(it, lessonId) }

        return LessonModel(
            id = lessonId,
            levelId = levelId,
            standardGrade = grade,
            orderIndex = obj.int("orderIndex", 1),
            title = obj.str("title"),
            summary = obj.str("summary"),
            difficulty = obj.str("difficulty", "BEGINNER"),
            estimatedMinutes = obj.int("estimatedMinutes", 15),
            notesMarkdown = obj.str("notesMarkdown"),
            examples = examples,
            keyTakeaways = takeaways,
            xpReward = obj.int("xpReward", 50),
            coinReward = obj.int("coinReward", 20),
            topicTest = topicTest,
            activities = activities,
        )
    }

    private fun parseActivity(obj: Map<String, Any?>, lessonId: String): ActivityModel {
        val typeStr = obj.str("type", "QUIZ")
        val kind = ActivityKind.entries.firstOrNull { it.name == typeStr } ?: ActivityKind.QUIZ
        val payload = obj.obj("payloadJson") ?: emptyMap()
        val testCases = payload.list("testCases").mapIndexed { idx, tc ->
            TestCaseModel(
                stdin = tc.str("stdin"),
                expectedOutput = tc.str("expectedOutput"),
                description = tc.str("description", "Test ${idx + 1}"),
            )
        }
        return ActivityModel(
            id = obj.str("id"),
            lessonId = lessonId,
            orderIndex = obj.int("orderIndex", 1),
            type = kind,
            title = obj.str("title"),
            prompt = obj.str("prompt"),
            xpReward = obj.int("xpReward", 25),
            coinReward = obj.int("coinReward", 10),
            options = payload.strList("options"),
            correctIndex = payload.int("correctIndex", 0),
            explanation = payload.str("explanation"),
            template = payload.str("template"),
            blankAnswer = payload.str("blankAnswer"),
            choices = payload.strList("choices"),
            arrangementLines = payload.strList("lines"),
            starterCode = payload.str("starterCode"),
            solutionHint = payload.str("solutionHint"),
            testCases = testCases,
        )
    }

    private fun parseBadges(list: List<Map<String, Any?>>): List<BadgeModel> = list.map { b ->
        BadgeModel(
            id = b.str("id"),
            code = b.str("code"),
            title = b.str("title"),
            description = b.str("description"),
            icon = b.str("icon", "🏅"),
            xpBonus = b.int("xpBonus", 50),
            coinBonus = b.int("coinBonus", 25),
        )
    }

    private fun Map<String, Any?>.str(key: String, default: String = ""): String =
        (this[key] as? String) ?: default

    private fun Map<String, Any?>.int(key: String, default: Int = 0): Int =
        (this[key] as? Number)?.toInt() ?: default

    private fun Map<String, Any?>.obj(key: String): Map<String, Any?>? =
        this[key] as? Map<String, Any?>

    private fun Map<String, Any?>.list(key: String): List<Map<String, Any?>> =
        (this[key] as? List<*>)?.mapNotNull { it as? Map<String, Any?> } ?: emptyList()

    private fun Map<String, Any?>.strList(key: String): List<String> =
        (this[key] as? List<*>)?.mapNotNull { it?.toString() } ?: emptyList()
}
