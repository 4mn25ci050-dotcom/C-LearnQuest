package com.clearnquest

import com.clearnquest.data.OfflineCEvaluator
import com.clearnquest.model.TestCaseModel
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class OfflineCEvaluatorTest {
    @Test
    fun runsHelloWorldAndCatchesMissingSemicolon() {
        val ok = OfflineCEvaluator.run(
            """
            #include <stdio.h>
            int main() {
                printf("Hello, World!\n");
                return 0;
            }
            """.trimIndent()
        )
        assertTrue(ok.compiled)
        assertEquals("Hello, World!", OfflineCEvaluator.normalizeOutput(ok.stdout))

        val broken = OfflineCEvaluator.run(
            """
            #include <stdio.h>
            int main() {
                printf("Oops\n")
                return 0;
            }
            """.trimIndent()
        )
        assertFalse(broken.compiled)
        assertTrue(broken.compileError?.contains(";") == true)
    }

    @Test
    fun evaluatesScanfLoopsArraysAndTestCasesOffline() {
        val sumCode = """
            #include <stdio.h>
            int main() {
                int a[5], sum = 0;
                for (int i = 0; i < 5; i++) {
                    scanf("%d", &a[i]);
                    sum += a[i];
                }
                printf("Sum=%d\n", sum);
                return 0;
            }
        """.trimIndent()

        val result = OfflineCEvaluator.run(
            code = sumCode,
            testCases = listOf(
                TestCaseModel(stdin = "2 4 6 8 10", expectedOutput = "Sum=30", description = "Sum test")
            ),
        )
        assertTrue(result.compiled)
        assertEquals(1, result.testCaseResults.size)
        assertTrue(result.testCaseResults.first().passed)
    }

    @Test
    fun evaluatesFunctionsAndStructsOffline() {
        val structCode = """
            #include <stdio.h>
            struct Point {
                int x;
                int y;
            };
            int main() {
                struct Point p;
                scanf("%d %d", &p.x, &p.y);
                printf("DistSq=%d\n", p.x * p.x + p.y * p.y);
                return 0;
            }
        """.trimIndent()

        val result = OfflineCEvaluator.run(
            code = structCode,
            testCases = listOf(
                TestCaseModel(stdin = "3 4", expectedOutput = "DistSq=25", description = "3-4-5")
            ),
        )
        assertTrue(result.compiled)
        assertTrue(result.testCaseResults.first().passed)
    }
}

