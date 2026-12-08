package com.clearnquest

import com.clearnquest.data.CurriculumLoader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertTrue
import org.junit.Test
import java.io.File

class CurriculumBundleTest {
    @Test
    fun parsesCompleteGrade5To10CurriculumAsset() {
        val assetFile = listOf(
            File("src/main/assets/curriculum_bundle.json"),
            File("app/src/main/assets/curriculum_bundle.json"),
        ).first { it.exists() }

        val bundle = CurriculumLoader.parseJson(assetFile.readText())
        assertEquals(6, bundle.tracks.size)
        assertEquals(listOf(5, 6, 7, 8, 9, 10), bundle.tracks.map { it.standardGrade })
        assertTrue(bundle.badges.size >= 8)
        assertNotNull(bundle.dailyChallenge)

        val allLessons = bundle.tracks.flatMap { t -> t.levels.flatMap { it.lessons } }
        assertTrue(allLessons.size >= 14)
        assertTrue(allLessons.all { it.topicTest.questions.isNotEmpty() })
    }
}

