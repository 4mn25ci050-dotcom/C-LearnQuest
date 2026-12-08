package com.clearnquest

import com.clearnquest.data.CurriculumLoader
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class SyncCurriculumParseTest {
    @Test
    fun parsesPulledCurriculumWithTeacherAddedLessonAndUpdatedQuiz() {
        val pulledBundleJson = """
            {
              "tracks": [
                {
                  "id": "track-std6",
                  "standardGrade": 6,
                  "title": "Class 6 — Explorer Coders",
                  "tierName": "Explorer",
                  "accentColor": "#0ea5e9",
                  "levels": [
                    {
                      "id": "lvl-std6-1",
                      "orderIndex": 1,
                      "title": "Memory Boxes & Math",
                      "description": "Variables and math",
                      "icon": "🧭",
                      "lessons": [
                        {
                          "id": "custom-teacher-1",
                          "orderIndex": 4,
                          "title": "Type Casting in C",
                          "summary": "Convert int to float safely",
                          "difficulty": "BEGINNER",
                          "estimatedMinutes": 15,
                          "notesMarkdown": "### Casting",
                          "examples": [],
                          "keyTakeaways": ["Use (float)a"],
                          "xpReward": 60,
                          "coinReward": 25,
                          "topicTest": {
                            "id": "test-custom-teacher-1",
                            "title": "Teacher Updated Quiz",
                            "passPercent": 70,
                            "questions": [
                              {
                                "id": "tq-1",
                                "prompt": "How do you cast x to float?",
                                "options": ["(float)x", "float[x]", "cast(x)"],
                                "correctIndex": 0,
                                "explanation": "Use (float)x."
                              }
                            ]
                          },
                          "activities": []
                        }
                      ]
                    }
                  ]
                }
              ],
              "badges": [
                {
                  "id": "badge-first-hello",
                  "code": "FIRST_HELLO",
                  "title": "Hello, C World!",
                  "description": "First lesson",
                  "icon": "👋",
                  "xpBonus": 50,
                  "coinBonus": 25
                }
              ],
              "dailyChallenge": null
            }
        """.trimIndent()

        val bundle = CurriculumLoader.parseJson(pulledBundleJson)
        assertEquals(1, bundle.tracks.size)
        val lesson = bundle.tracks.first().levels.first().lessons.first()
        assertEquals("Type Casting in C", lesson.title)
        assertEquals("Teacher Updated Quiz", lesson.topicTest.title)
        assertEquals(1, lesson.topicTest.questions.size)
        assertTrue(bundle.badges.any { it.code == "FIRST_HELLO" })
    }
}

