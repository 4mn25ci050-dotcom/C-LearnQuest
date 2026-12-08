package com.clearnquest.data

import com.clearnquest.model.TestCaseModel
import kotlin.math.roundToInt

data class OfflineTestCaseResult(
    val description: String,
    val passed: Boolean,
    val expectedOutput: String,
    val actualOutput: String,
)

data class OfflineCRunResult(
    val compiled: Boolean,
    val stdout: String,
    val compileError: String? = null,
    val testCaseResults: List<OfflineTestCaseResult> = emptyList(),
)

/**
 * Pure-Kotlin offline C evaluator & syntax checker for Classes 5-10 exercises.
 * Runs completely offline on Android without requiring GCC or network access.
 */
object OfflineCEvaluator {
    fun run(
        code: String,
        stdin: String = "",
        testCases: List<TestCaseModel> = emptyList(),
    ): OfflineCRunResult {
        val syntaxError = validateBasicSyntax(code)
        if (syntaxError != null) {
            return OfflineCRunResult(
                compiled = false,
                stdout = "",
                compileError = syntaxError,
            )
        }

        if (testCases.isNotEmpty()) {
            var firstStdout = ""
            val results = mutableListOf<OfflineTestCaseResult>()
            for ((idx, tc) in testCases.withIndex()) {
                val exec = executeSingle(code, tc.stdin)
                if (!exec.compiled) {
                    return exec
                }
                if (idx == 0) firstStdout = exec.stdout
                val actual = normalizeOutput(exec.stdout)
                val expected = normalizeOutput(tc.expectedOutput)
                results.add(
                    OfflineTestCaseResult(
                        description = tc.description.ifBlank { "Test Case ${idx + 1}" },
                        passed = actual == expected,
                        expectedOutput = expected,
                        actualOutput = actual,
                    )
                )
            }
            return OfflineCRunResult(
                compiled = true,
                stdout = firstStdout,
                testCaseResults = results,
            )
        }

        return executeSingle(code, stdin)
    }

    fun normalizeOutput(raw: String): String =
        raw.replace("\r\n", "\n")
            .split("\n")
            .joinToString("\n") { it.trimEnd() }
            .trim()

    private fun validateBasicSyntax(raw: String): String? {
        val stripped = stripComments(raw)
        if (!stripped.contains("main")) {
            return "Missing main() entry function."
        }
        var braces = 0
        var parens = 0
        var inStr = false
        var inChr = false
        var esc = false
        for (ch in stripped) {
            if (esc) {
                esc = false
                continue
            }
            if (ch == '\\' && (inStr || inChr)) {
                esc = true
                continue
            }
            if (ch == '"' && !inChr) {
                inStr = !inStr
                continue
            }
            if (ch == '\'' && !inStr) {
                inChr = !inChr
                continue
            }
            if (inStr || inChr) continue
            when (ch) {
                '{' -> braces++
                '}' -> {
                    braces--
                    if (braces < 0) return "Unexpected closing brace '}'."
                }
                '(' -> parens++
                ')' -> {
                    parens--
                    if (parens < 0) return "Unexpected closing parenthesis ')'."
                }
            }
        }
        if (inStr) return "Unterminated string literal."
        if (braces != 0) return "Unbalanced curly braces '{' and '}'."
        if (parens != 0) return "Unbalanced parentheses '(' and ')'."

        // Check missing semicolons on standalone printf/scanf/return lines
        val lines = stripped.lines()
        for ((idx, line) in lines.withIndex()) {
            val t = line.trim()
            if (t.isEmpty() || t.startsWith("#")) continue
            if (
                (t.startsWith("printf(") || t.startsWith("scanf(") || t.startsWith("return ")) &&
                t.endsWith(")") || (t.startsWith("return ") && !t.endsWith(";") && !t.endsWith("{"))
            ) {
                if (!t.endsWith(";")) {
                    return "Line ${idx + 1}: expected ';' at end of statement: $t"
                }
            }
        }
        return null
    }

    private fun stripComments(src: String): String {
        val sb = StringBuilder()
        var i = 0
        var inStr = false
        var inChr = false
        while (i < src.length) {
            val c = src[i]
            if (!inChr && c == '"' && (i == 0 || src[i - 1] != '\\')) {
                inStr = !inStr
                sb.append(c)
                i++
                continue
            }
            if (!inStr && c == '\'' && (i == 0 || src[i - 1] != '\\')) {
                inChr = !inChr
                sb.append(c)
                i++
                continue
            }
            if (!inStr && !inChr && i + 1 < src.length) {
                if (c == '/' && src[i + 1] == '/') {
                    while (i < src.length && src[i] != '\n') i++
                    continue
                }
                if (c == '/' && src[i + 1] == '*') {
                    i += 2
                    while (i + 1 < src.length && !(src[i] == '*' && src[i + 1] == '/')) i++
                    i += 2
                    continue
                }
            }
            sb.append(c)
            i++
        }
        return sb.toString()
    }

    private sealed class CVal {
        data class IntVal(var v: Long) : CVal()
        data class FloatVal(var v: Double) : CVal()
        data class CharVal(var v: Char) : CVal()
        data class StrVal(var v: String) : CVal()
        data class ArrayVal(val items: MutableList<CVal>) : CVal()
        data class StructVal(val fields: MutableMap<String, CVal>) : CVal()
        data class PtrVal(val targetName: String, val scope: MutableMap<String, CVal>) : CVal()
    }

    private data class FuncDef(
        val name: String,
        val params: List<Pair<String, Boolean>>, // paramName, isPointer
        val bodyTokens: List<String>,
    )

    private class BreakSignal : RuntimeException()
    private class ReturnSignal(val value: CVal?) : RuntimeException()

    private fun executeSingle(code: String, stdin: String): OfflineCRunResult {
        return try {
            val clean = stripComments(code).lines()
                .filterNot { it.trim().startsWith("#") }
                .joinToString("\n")
            val tokens = tokenize(clean)
            val interp = Interpreter(tokens, stdin)
            interp.runMain()
            OfflineCRunResult(compiled = true, stdout = interp.output.toString())
        } catch (e: Exception) {
            OfflineCRunResult(
                compiled = false,
                stdout = "",
                compileError = e.message ?: "Execution error",
            )
        }
    }

    private fun tokenize(src: String): List<String> {
        val out = mutableListOf<String>()
        var i = 0
        while (i < src.length) {
            val c = src[i]
            if (c.isWhitespace()) {
                i++
                continue
            }
            if (c == '"') {
                val sb = StringBuilder("\"")
                i++
                while (i < src.length) {
                    val ch = src[i]
                    if (ch == '\\' && i + 1 < src.length) {
                        sb.append(ch).append(src[i + 1])
                        i += 2
                    } else if (ch == '"') {
                        sb.append('"')
                        i++
                        break
                    } else {
                        sb.append(ch)
                        i++
                    }
                }
                out.add(sb.toString())
                continue
            }
            if (c == '\'') {
                val sb = StringBuilder("'")
                i++
                while (i < src.length) {
                    val ch = src[i]
                    if (ch == '\\' && i + 1 < src.length) {
                        sb.append(ch).append(src[i + 1])
                        i += 2
                    } else if (ch == '\'') {
                        sb.append('\'')
                        i++
                        break
                    } else {
                        sb.append(ch)
                        i++
                    }
                }
                out.add(sb.toString())
                continue
            }
            if (c.isDigit()) {
                val start = i
                while (i < src.length && (src[i].isDigit() || src[i] == '.')) i++
                out.add(src.substring(start, i))
                continue
            }
            if (c.isLetter() || c == '_') {
                val start = i
                while (i < src.length && (src[i].isLetterOrDigit() || src[i] == '_')) i++
                out.add(src.substring(start, i))
                continue
            }
            val two = if (i + 1 < src.length) src.substring(i, i + 2) else ""
            if (two in setOf("==", "!=", "<=", ">=", "&&", "||", "++", "--", "+=", "-=", "*=", "/=", "->")) {
                out.add(two)
                i += 2
                continue
            }
            out.add(c.toString())
            i++
        }
        return out
    }

    private class Interpreter(
        private val tokens: List<String>,
        stdin: String,
    ) {
        val output = StringBuilder()
        private val stdinTokens = stdin.trim().split(Regex("\\s+")).filter { it.isNotEmpty() }.toMutableList()
        private var stdinCursor = 0
        private val structs = mutableMapOf<String, List<Pair<String, String>>>() // structName -> (type, field)
        private val functions = mutableMapOf<String, FuncDef>()
        private var steps = 0

        init {
            parseTopLevel()
        }

        private fun parseTopLevel() {
            var i = 0
            while (i < tokens.size) {
                if (tokens[i] == "struct" && i + 2 < tokens.size && tokens[i + 2] == "{") {
                    val name = tokens[i + 1]
                    i += 3
                    val fields = mutableListOf<Pair<String, String>>()
                    while (i < tokens.size && tokens[i] != "}") {
                        val typeTok = tokens[i++]
                        while (i < tokens.size && tokens[i] != ";") {
                            val fname = tokens[i++]
                            if (fname != "," && fname != "[" && !fname.all { it.isDigit() } && fname != "]") {
                                fields.add(typeTok to fname)
                            }
                        }
                        if (i < tokens.size && tokens[i] == ";") i++
                    }
                    if (i < tokens.size && tokens[i] == "}") i++
                    if (i < tokens.size && tokens[i] == ";") i++
                    structs[name] = fields
                    continue
                }

                // Skip return type
                while (i < tokens.size && tokens[i] in setOf("int", "void", "float", "double", "char", "long")) {
                    i++
                }
                if (i >= tokens.size) break
                val name = tokens[i++]
                if (i < tokens.size && tokens[i] == "(") {
                    i++ // '('
                    val params = mutableListOf<Pair<String, Boolean>>()
                    while (i < tokens.size && tokens[i] != ")") {
                        var isPtr = false
                        while (i < tokens.size && tokens[i] != "," && tokens[i] != ")") {
                            val t = tokens[i++]
                            if (t == "*") isPtr = true
                            else if (t !in setOf("int", "float", "double", "char", "long", "void", "struct")) {
                                if (i >= tokens.size || tokens[i] == "," || tokens[i] == ")") {
                                    params.add(t to isPtr)
                                }
                            }
                        }
                        if (i < tokens.size && tokens[i] == ",") i++
                    }
                    if (i < tokens.size && tokens[i] == ")") i++
                    if (i < tokens.size && tokens[i] == ";") {
                        i++ // forward declaration
                        continue
                    }
                    if (i < tokens.size && tokens[i] == "{") {
                        val bodyStart = i + 1
                        var depth = 1
                        i++
                        while (i < tokens.size && depth > 0) {
                            if (tokens[i] == "{") depth++
                            else if (tokens[i] == "}") depth--
                            i++
                        }
                        val body = tokens.subList(bodyStart, i - 1)
                        functions[name] = FuncDef(name, params, body)
                    }
                } else {
                    while (i < tokens.size && tokens[i] != ";") i++
                    i++
                }
            }
        }

        fun runMain() {
            val mainFn = functions["main"] ?: throw IllegalStateException("Missing main() function.")
            try {
                execBlock(mainFn.bodyTokens, mutableMapOf())
            } catch (_: ReturnSignal) {
                // Normal exit from main()
            }
        }

        private fun tick() {
            if (++steps > 50_000) {
                throw IllegalStateException("Execution stopped: too many loop iterations (possible infinite loop).")
            }
        }

        private fun execBlock(body: List<String>, scope: MutableMap<String, CVal>) {
            var i = 0
            while (i < body.size) {
                tick()
                i = execStmt(body, i, scope)
            }
        }

        private fun findMatchingBrace(toks: List<String>, openIdx: Int): Int {
            var depth = 0
            var i = openIdx
            while (i < toks.size) {
                if (toks[i] == "{") depth++
                else if (toks[i] == "}") {
                    depth--
                    if (depth == 0) return i
                }
                i++
            }
            return toks.size - 1
        }

        private fun findMatchingParen(toks: List<String>, openIdx: Int): Int {
            var depth = 0
            var i = openIdx
            while (i < toks.size) {
                if (toks[i] == "(") depth++
                else if (toks[i] == ")") {
                    depth--
                    if (depth == 0) return i
                }
                i++
            }
            return toks.size - 1
        }

        private fun execStmt(toks: List<String>, start: Int, scope: MutableMap<String, CVal>): Int {
            tick()
            var i = start
            if (i >= toks.size) return i
            val tok = toks[i]

            if (tok == ";") return i + 1

            if (tok == "{") {
                val end = findMatchingBrace(toks, i)
                execBlock(toks.subList(i + 1, end), scope)
                return end + 1
            }

            if (tok == "break") {
                throw BreakSignal()
            }

            if (tok == "return") {
                val semi = findSemicolon(toks, i + 1)
                val valExpr = if (semi > i + 1) evalExpr(toks.subList(i + 1, semi), scope) else null
                throw ReturnSignal(valExpr)
            }

            if (tok == "if") {
                val openP = i + 1
                val closeP = findMatchingParen(toks, openP)
                val cond = isTruthy(evalExpr(toks.subList(openP + 1, closeP), scope))
                var next = closeP + 1
                val (thenEnd, ranThen) = if (cond) {
                    val e = execStmt(toks, next, scope)
                    e to true
                } else {
                    val e = skipStmt(toks, next)
                    e to false
                }
                next = thenEnd
                if (next < toks.size && toks[next] == "else") {
                    next++
                    next = if (!ranThen) {
                        execStmt(toks, next, scope)
                    } else {
                        skipStmt(toks, next)
                    }
                }
                return next
            }

            if (tok == "while") {
                val openP = i + 1
                val closeP = findMatchingParen(toks, openP)
                val condToks = toks.subList(openP + 1, closeP)
                val bodyStart = closeP + 1
                val bodyEnd = skipStmt(toks, bodyStart)
                try {
                    while (isTruthy(evalExpr(condToks, scope))) {
                        tick()
                        execStmt(toks, bodyStart, scope)
                    }
                } catch (_: BreakSignal) {
                    // break out
                }
                return bodyEnd
            }

            if (tok == "do") {
                val bodyStart = i + 1
                val bodyEnd = skipStmt(toks, bodyStart)
                val whileIdx = bodyEnd // should be "while"
                val openP = whileIdx + 1
                val closeP = findMatchingParen(toks, openP)
                val condToks = toks.subList(openP + 1, closeP)
                try {
                    do {
                        tick()
                        execStmt(toks, bodyStart, scope)
                    } while (isTruthy(evalExpr(condToks, scope)))
                } catch (_: BreakSignal) {
                    // break out
                }
                var after = closeP + 1
                if (after < toks.size && toks[after] == ";") after++
                return after
            }

            if (tok == "for") {
                val openP = i + 1
                val closeP = findMatchingParen(toks, openP)
                val header = toks.subList(openP + 1, closeP)
                val semi1 = header.indexOf(";")
                val semi2 = header.indexOf(";").let { first ->
                    header.subList(first + 1, header.size).indexOf(";") + first + 1
                }
                val initToks = header.subList(0, semi1)
                val condToks = header.subList(semi1 + 1, semi2)
                val stepToks = header.subList(semi2 + 1, header.size)
                val bodyStart = closeP + 1
                val bodyEnd = skipStmt(toks, bodyStart)

                if (initToks.isNotEmpty()) {
                    execStmt(initToks + ";", 0, scope)
                }
                try {
                    while (condToks.isEmpty() || isTruthy(evalExpr(condToks, scope))) {
                        tick()
                        execStmt(toks, bodyStart, scope)
                        if (stepToks.isNotEmpty()) {
                            evalExpr(stepToks, scope)
                        }
                    }
                } catch (_: BreakSignal) {
                    // break
                }
                return bodyEnd
            }

            if (tok == "switch") {
                val openP = i + 1
                val closeP = findMatchingParen(toks, openP)
                val switchVal = asLong(evalExpr(toks.subList(openP + 1, closeP), scope))
                val braceOpen = closeP + 1
                val braceClose = findMatchingBrace(toks, braceOpen)
                val body = toks.subList(braceOpen + 1, braceClose)
                execSwitch(body, switchVal, scope)
                return braceClose + 1
            }

            // Declaration?
            if (tok in setOf("int", "long", "float", "double", "char", "struct")) {
                val semi = findSemicolon(toks, i)
                execDeclaration(toks.subList(i, semi), scope)
                return semi + 1
            }

            // Expression statement
            val semi = findSemicolon(toks, i)
            if (semi > i) {
                evalExpr(toks.subList(i, semi), scope)
            }
            return semi + 1
        }

        private fun execSwitch(body: List<String>, switchVal: Long, scope: MutableMap<String, CVal>) {
            var matched = false
            var idx = 0
            try {
                while (idx < body.size) {
                    val t = body[idx]
                    if (t == "case") {
                        val caseVal = asLong(evalExpr(listOf(body[idx + 1]), scope))
                        idx += 3 // case, val, :
                        if (caseVal == switchVal) matched = true
                        continue
                    }
                    if (t == "default") {
                        idx += 2 // default, :
                        matched = true
                        continue
                    }
                    if (matched) {
                        idx = execStmt(body, idx, scope)
                    } else {
                        idx = skipStmt(body, idx)
                    }
                }
            } catch (_: BreakSignal) {
                // normal break
            }
        }

        private fun skipStmt(toks: List<String>, start: Int): Int {
            var i = start
            if (i >= toks.size) return i
            return when (toks[i]) {
                "{" -> findMatchingBrace(toks, i) + 1
                "if" -> {
                    val closeP = findMatchingParen(toks, i + 1)
                    var next = skipStmt(toks, closeP + 1)
                    if (next < toks.size && toks[next] == "else") {
                        next = skipStmt(toks, next + 1)
                    }
                    next
                }
                "for", "while" -> {
                    val closeP = findMatchingParen(toks, i + 1)
                    skipStmt(toks, closeP + 1)
                }
                else -> findSemicolon(toks, i) + 1
            }
        }

        private fun findSemicolon(toks: List<String>, start: Int): Int {
            var depth = 0
            var i = start
            while (i < toks.size) {
                when (toks[i]) {
                    "{", "(" -> depth++
                    "}", ")" -> depth--
                    ";" -> if (depth <= 0) return i
                }
                i++
            }
            return toks.size
        }

        private fun execDeclaration(decl: List<String>, scope: MutableMap<String, CVal>) {
            var i = 0
            var baseType = decl[i++]
            if (baseType == "long" && i < decl.size && decl[i] == "long") {
                i++
            }
            if (baseType == "struct" && i < decl.size) {
                val structName = decl[i++]
                while (i < decl.size) {
                    val varName = decl[i++]
                    if (varName == ",") continue
                    val fieldMap = mutableMapOf<String, CVal>()
                    for ((ft, fn) in structs[structName].orEmpty()) {
                        fieldMap[fn] = defaultValForType(ft)
                    }
                    val sv = CVal.StructVal(fieldMap)
                    if (i < decl.size && decl[i] == "=") {
                        i++ // =
                        if (i < decl.size && decl[i] == "{") {
                            i++
                            val fields = structs[structName].orEmpty()
                            var fIdx = 0
                            while (i < decl.size && decl[i] != "}") {
                                if (decl[i] == ",") {
                                    i++
                                    continue
                                }
                                val v = evalExpr(listOf(decl[i++]), scope)
                                if (fIdx < fields.size) {
                                    fieldMap[fields[fIdx].second] = v
                                }
                                fIdx++
                            }
                            if (i < decl.size && decl[i] == "}") i++
                        }
                    }
                    scope[varName] = sv
                    if (i < decl.size && decl[i] == ",") i++
                }
                return
            }

            while (i < decl.size) {
                if (decl[i] == "*") i++
                if (i >= decl.size) break
                val name = decl[i++]
                if (i < decl.size && decl[i] == "[") {
                    // Array or string declaration
                    i++ // '['
                    var size = 0
                    if (i < decl.size && decl[i] != "]") {
                        size = asLong(evalExpr(listOf(decl[i++]), scope)).toInt()
                    }
                    if (i < decl.size && decl[i] == "]") i++
                    if (i < decl.size && decl[i] == "=") {
                        i++
                        if (i < decl.size && decl[i].startsWith("\"")) {
                            scope[name] = CVal.StrVal(unescapeString(decl[i++]))
                        } else if (i < decl.size && decl[i] == "{") {
                            i++
                            val items = mutableListOf<CVal>()
                            var depth = 0
                            val curExpr = mutableListOf<String>()
                            while (i < decl.size && !(decl[i] == "}" && depth == 0)) {
                                val t = decl[i++]
                                if (t == "(") depth++
                                else if (t == ")") depth--
                                if (t == "," && depth == 0) {
                                    if (curExpr.isNotEmpty()) items.add(evalExpr(curExpr, scope))
                                    curExpr.clear()
                                } else {
                                    curExpr.add(t)
                                }
                            }
                            if (curExpr.isNotEmpty()) items.add(evalExpr(curExpr, scope))
                            if (i < decl.size && decl[i] == "}") i++
                            while (items.size < size) items.add(defaultValForType(baseType))
                            scope[name] = CVal.ArrayVal(items)
                        }
                    } else {
                        scope[name] = if (baseType == "char") {
                            CVal.StrVal("")
                        } else {
                            CVal.ArrayVal(MutableList(size.coerceAtLeast(1)) { defaultValForType(baseType) })
                        }
                    }
                } else if (i < decl.size && decl[i] == "=") {
                    i++
                    val exprStart = i
                    var depth = 0
                    while (i < decl.size && !(decl[i] == "," && depth == 0)) {
                        if (decl[i] == "(") depth++
                        else if (decl[i] == ")") depth--
                        i++
                    }
                    scope[name] = coerceVal(baseType, evalExpr(decl.subList(exprStart, i), scope))
                } else {
                    scope[name] = defaultValForType(baseType)
                }
                if (i < decl.size && decl[i] == ",") i++
            }
        }

        private fun defaultValForType(type: String): CVal = when (type) {
            "float", "double" -> CVal.FloatVal(0.0)
            "char" -> CVal.CharVal('\u0000')
            else -> CVal.IntVal(0L)
        }

        private fun coerceVal(type: String, value: CVal): CVal = when (type) {
            "float", "double" -> CVal.FloatVal(asDouble(value))
            "char" -> if (value is CVal.CharVal) value else CVal.CharVal(asLong(value).toInt().toChar())
            "int", "long" -> if (value is CVal.PtrVal) value else CVal.IntVal(asLong(value))
            else -> value
        }

        private fun evalExpr(toks: List<String>, scope: MutableMap<String, CVal>): CVal {
            if (toks.isEmpty()) return CVal.IntVal(0)
            val parser = ExprParser(toks, scope)
            return parser.parseExpr()
        }

        private inner class ExprParser(
            private val toks: List<String>,
            private val scope: MutableMap<String, CVal>,
        ) {
            private var pos = 0
            private fun peek(): String? = toks.getOrNull(pos)
            private fun consume(): String = toks[pos++]

            fun parseExpr(): CVal = parseAssignment()

            private fun parseAssignment(): CVal {
                val assignOps = setOf("=", "+=", "-=", "*=", "/=")
                // Scan top-level assignment operator
                var depth = 0
                for (i in pos until toks.size) {
                    val t = toks[i]
                    if (t == "(" || t == "[") depth++
                    else if (t == ")" || t == "]") depth--
                    else if (depth == 0 && t in assignOps) {
                        val lhsToks = toks.subList(pos, i)
                        pos = i + 1
                        val rhs = parseAssignment()
                        return assignLhs(lhsToks, t, rhs)
                    }
                }
                return parseTernary()
            }

            private fun assignLhs(lhs: List<String>, op: String, rhs: CVal): CVal {
                // *ptr = val
                if (lhs.size == 2 && lhs[0] == "*") {
                    val ptr = scope[lhs[1]] as? CVal.PtrVal
                        ?: throw IllegalStateException("Null or invalid pointer dereference '${lhs[1]}'.")
                    val updated = applyAssignOp(ptr.scope[ptr.targetName] ?: CVal.IntVal(0), op, rhs)
                    ptr.scope[ptr.targetName] = updated
                    return updated
                }
                // struct.field = val
                if (lhs.size == 3 && lhs[1] == ".") {
                    val st = scope[lhs[0]] as? CVal.StructVal
                        ?: throw IllegalStateException("'${lhs[0]}' is not a struct.")
                    val updated = applyAssignOp(st.fields[lhs[2]] ?: CVal.IntVal(0), op, rhs)
                    st.fields[lhs[2]] = updated
                    return updated
                }
                // arr[idx] = val
                if (lhs.size >= 4 && lhs[1] == "[" && lhs.last() == "]") {
                    val arrName = lhs[0]
                    val idx = asLong(evalExpr(lhs.subList(2, lhs.size - 1), scope)).toInt()
                    val arr = scope[arrName] as? CVal.ArrayVal
                        ?: throw IllegalStateException("'$arrName' is not an array.")
                    val updated = applyAssignOp(arr.items[idx], op, rhs)
                    arr.items[idx] = updated
                    return updated
                }
                val name = lhs.singleOrNull() ?: throw IllegalStateException("Invalid assignment target.")
                val existing = scope[name]
                val updated = applyAssignOp(existing ?: CVal.IntVal(0), op, rhs)
                scope[name] = when (existing) {
                    is CVal.FloatVal -> CVal.FloatVal(asDouble(updated))
                    is CVal.IntVal -> CVal.IntVal(asLong(updated))
                    else -> updated
                }
                return scope[name]!!
            }

            private fun applyAssignOp(cur: CVal, op: String, rhs: CVal): CVal {
                if (op == "=") return rhs
                val isFloat = cur is CVal.FloatVal || rhs is CVal.FloatVal
                val a = asDouble(cur)
                val b = asDouble(rhs)
                val res = when (op) {
                    "+=" -> a + b
                    "-=" -> a - b
                    "*=" -> a * b
                    "/=" -> a / b
                    else -> b
                }
                return if (isFloat) CVal.FloatVal(res) else CVal.IntVal(res.toLong())
            }

            private fun parseTernary(): CVal {
                val cond = parseOr()
                if (peek() == "?") {
                    consume()
                    val tVal = parseExpr()
                    if (peek() == ":") consume()
                    val fVal = parseTernary()
                    return if (isTruthy(cond)) tVal else fVal
                }
                return cond
            }

            private fun parseOr(): CVal {
                var left = parseAnd()
                while (peek() == "||") {
                    consume()
                    val right = parseAnd()
                    left = CVal.IntVal(if (isTruthy(left) || isTruthy(right)) 1L else 0L)
                }
                return left
            }

            private fun parseAnd(): CVal {
                var left = parseEq()
                while (peek() == "&&") {
                    consume()
                    val right = parseEq()
                    left = CVal.IntVal(if (isTruthy(left) && isTruthy(right)) 1L else 0L)
                }
                return left
            }

            private fun parseEq(): CVal {
                var left = parseRel()
                while (peek() == "==" || peek() == "!=") {
                    val op = consume()
                    val right = parseRel()
                    val eq = if (left is CVal.StrVal && right is CVal.StrVal) {
                        left.v == right.v
                    } else if (left is CVal.FloatVal || right is CVal.FloatVal) {
                        asDouble(left) == asDouble(right)
                    } else {
                        asLong(left) == asLong(right)
                    }
                    left = CVal.IntVal(if (if (op == "==") eq else !eq) 1L else 0L)
                }
                return left
            }

            private fun parseRel(): CVal {
                var left = parseAdd()
                while (peek() in setOf("<", "<=", ">", ">=")) {
                    val op = consume()
                    val right = parseAdd()
                    val cmp = asDouble(left).compareTo(asDouble(right))
                    val ok = when (op) {
                        "<" -> cmp < 0
                        "<=" -> cmp <= 0
                        ">" -> cmp > 0
                        else -> cmp >= 0
                    }
                    left = CVal.IntVal(if (ok) 1L else 0L)
                }
                return left
            }

            private fun parseAdd(): CVal {
                var left = parseMul()
                while (peek() == "+" || peek() == "-") {
                    val op = consume()
                    val right = parseMul()
                    left = if (left is CVal.FloatVal || right is CVal.FloatVal) {
                        val res = if (op == "+") asDouble(left) + asDouble(right) else asDouble(left) - asDouble(right)
                        CVal.FloatVal(res)
                    } else {
                        val res = if (op == "+") asLong(left) + asLong(right) else asLong(left) - asLong(right)
                        CVal.IntVal(res)
                    }
                }
                return left
            }

            private fun parseMul(): CVal {
                var left = parseUnary()
                while (peek() in setOf("*", "/", "%")) {
                    val op = consume()
                    val right = parseUnary()
                    left = if (op == "%") {
                        CVal.IntVal(asLong(left) % asLong(right))
                    } else if (left is CVal.FloatVal || right is CVal.FloatVal) {
                        val res = if (op == "*") asDouble(left) * asDouble(right) else asDouble(left) / asDouble(right)
                        CVal.FloatVal(res)
                    } else {
                        val res = if (op == "*") asLong(left) * asLong(right) else asLong(left) / asLong(right)
                        CVal.IntVal(res)
                    }
                }
                return left
            }

            private fun parseUnary(): CVal {
                return when (peek()) {
                    "-" -> {
                        consume()
                        val v = parseUnary()
                        if (v is CVal.FloatVal) CVal.FloatVal(-v.v) else CVal.IntVal(-asLong(v))
                    }
                    "+" -> {
                        consume()
                        parseUnary()
                    }
                    "!" -> {
                        consume()
                        CVal.IntVal(if (isTruthy(parseUnary())) 0L else 1L)
                    }
                    "&" -> {
                        consume()
                        val name = consume()
                        if (peek() == "[") {
                            consume()
                            val idx = asLong(parseExpr()).toInt()
                            if (peek() == "]") consume()
                            CVal.PtrVal("$name[$idx]", scope)
                        } else if (peek() == ".") {
                            consume()
                            val field = consume()
                            CVal.PtrVal("$name.$field", scope)
                        } else {
                            CVal.PtrVal(name, scope)
                        }
                    }
                    "*" -> {
                        consume()
                        val v = parseUnary()
                        if (v is CVal.PtrVal) {
                            v.scope[v.targetName] ?: CVal.IntVal(0)
                        } else {
                            throw IllegalStateException("Cannot dereference non-pointer value.")
                        }
                    }
                    "++", "--" -> {
                        val op = consume()
                        val name = consume()
                        val delta = if (op == "++") 1L else -1L
                        val nv = asLong(scope[name] ?: CVal.IntVal(0)) + delta
                        val res = CVal.IntVal(nv)
                        scope[name] = res
                        res
                    }
                    else -> parsePostfix()
                }
            }

            private fun parsePostfix(): CVal {
                var v = parsePrimary()
                while (true) {
                    when (peek()) {
                        "++" -> {
                            consume()
                            val prevName = toks.getOrNull(pos - 2)
                            if (prevName != null && scope[prevName] is CVal.IntVal) {
                                val old = asLong(v)
                                scope[prevName] = CVal.IntVal(old + 1)
                                v = CVal.IntVal(old)
                            }
                        }
                        "--" -> {
                            consume()
                            val prevName = toks.getOrNull(pos - 2)
                            if (prevName != null && scope[prevName] is CVal.IntVal) {
                                val old = asLong(v)
                                scope[prevName] = CVal.IntVal(old - 1)
                                v = CVal.IntVal(old)
                            }
                        }
                        else -> break
                    }
                }
                return v
            }

            private fun parsePrimary(): CVal {
                val t = peek() ?: return CVal.IntVal(0)
                if (t == "(") {
                    consume()
                    // Type cast? e.g. (int)strlen(word)
                    if (peek() in setOf("int", "float", "double", "long", "char")) {
                        val castType = consume()
                        if (peek() == "long") consume()
                        if (peek() == ")") consume()
                        return coerceVal(castType, parseUnary())
                    }
                    val v = parseExpr()
                    if (peek() == ")") consume()
                    return v
                }

                consume()
                if (t.startsWith("\"")) return CVal.StrVal(unescapeString(t))
                if (t.startsWith("'")) return CVal.CharVal(unescapeChar(t))
                if (t[0].isDigit()) {
                    return if (t.contains(".")) CVal.FloatVal(t.toDouble()) else CVal.IntVal(t.toLong())
                }

                // Function call
                if (peek() == "(") {
                    return handleCall(t)
                }

                // Array indexing
                if (peek() == "[") {
                    consume()
                    val idx = asLong(parseExpr()).toInt()
                    if (peek() == "]") consume()
                    return when (val v = scope[t]) {
                        is CVal.ArrayVal -> v.items.getOrElse(idx) { CVal.IntVal(0) }
                        is CVal.StrVal -> CVal.CharVal(v.v.getOrElse(idx) { '\u0000' })
                        else -> CVal.IntVal(0)
                    }
                }

                // Struct field access
                if (peek() == ".") {
                    consume()
                    val field = consume()
                    val st = scope[t] as? CVal.StructVal
                    return st?.fields?.get(field) ?: CVal.IntVal(0)
                }

                return scope[t] ?: CVal.IntVal(0)
            }

            private fun handleCall(name: String): CVal {
                consume() // '('
                val args = mutableListOf<CVal>()
                val rawArgTokens = mutableListOf<List<String>>()
                while (peek() != null && peek() != ")") {
                    val startIdx = pos
                    var depth = 0
                    while (pos < toks.size && !((toks[pos] == "," || toks[pos] == ")") && depth == 0)) {
                        if (toks[pos] == "(") depth++
                        else if (toks[pos] == ")") depth--
                        pos++
                    }
                    val slice = toks.subList(startIdx, pos)
                    rawArgTokens.add(slice)
                    args.add(evalExpr(slice, scope))
                    if (peek() == ",") consume()
                }
                if (peek() == ")") consume()

                if (name == "printf") {
                    val fmt = (args.firstOrNull() as? CVal.StrVal)?.v ?: ""
                    output.append(formatPrintf(fmt, args.drop(1)))
                    return CVal.IntVal(0)
                }
                if (name == "scanf") {
                    val fmt = (args.firstOrNull() as? CVal.StrVal)?.v ?: ""
                    return handleScanf(fmt, rawArgTokens.drop(1), scope)
                }
                if (name == "strlen") {
                    val s = (args.firstOrNull() as? CVal.StrVal)?.v ?: ""
                    return CVal.IntVal(s.length.toLong())
                }
                if (name == "strcmp") {
                    val a = (args.getOrNull(0) as? CVal.StrVal)?.v ?: ""
                    val b = (args.getOrNull(1) as? CVal.StrVal)?.v ?: ""
                    return CVal.IntVal(a.compareTo(b).toLong())
                }

                val fn = functions[name]
                    ?: throw IllegalStateException("Unknown function '$name'.")
                val fnScope = mutableMapOf<String, CVal>()
                for ((idx, param) in fn.params.withIndex()) {
                    fnScope[param.first] = args.getOrElse(idx) { CVal.IntVal(0) }
                }
                return try {
                    execBlock(fn.bodyTokens, fnScope)
                    CVal.IntVal(0)
                } catch (ret: ReturnSignal) {
                    ret.value ?: CVal.IntVal(0)
                }
            }
        }

        private fun handleScanf(
            fmt: String,
            argTokens: List<List<String>>,
            scope: MutableMap<String, CVal>,
        ): CVal {
            var count = 0
            val specifiers = Regex("%\\d*[dfscl]").findAll(fmt).map { it.value }.toList()
            for ((idx, arg) in argTokens.withIndex()) {
                if (stdinCursor >= stdinTokens.size) break
                val rawTok = stdinTokens[stdinCursor++]
                val spec = specifiers.getOrNull(idx) ?: "%d"
                val parsed: CVal = when {
                    spec.endsWith("f") -> CVal.FloatVal(rawTok.toDoubleOrNull() ?: 0.0)
                    spec.endsWith("s") -> CVal.StrVal(rawTok)
                    spec.endsWith("c") -> CVal.CharVal(rawTok.firstOrNull() ?: ' ')
                    else -> CVal.IntVal(rawTok.toLongOrNull() ?: 0L)
                }
                // &a[i] or &p.x or &n or strVar
                if (arg.firstOrNull() == "&") {
                    val rest = arg.drop(1)
                    if (rest.size >= 4 && rest[1] == "[") {
                        val arr = scope[rest[0]] as? CVal.ArrayVal
                        val arrIdx = asLong(evalExpr(rest.subList(2, rest.size - 1), scope)).toInt()
                        if (arr != null && arrIdx in arr.items.indices) {
                            arr.items[arrIdx] = parsed
                        }
                    } else if (rest.size == 3 && rest[1] == ".") {
                        val st = scope[rest[0]] as? CVal.StructVal
                        st?.fields?.set(rest[2], parsed)
                    } else if (rest.size == 1) {
                        scope[rest[0]] = parsed
                    }
                } else if (arg.size == 1) {
                    scope[arg[0]] = parsed
                }
                count++
            }
            return CVal.IntVal(count.toLong())
        }

        private fun formatPrintf(fmt: String, args: List<CVal>): String {
            val sb = StringBuilder()
            var i = 0
            var argIdx = 0
            while (i < fmt.length) {
                val c = fmt[i]
                if (c == '%' && i + 1 < fmt.length) {
                    if (fmt[i + 1] == '%') {
                        sb.append('%')
                        i += 2
                        continue
                    }
                    val match = Regex("^%(\\.(\\d+))?(ll)?([dfcs])").find(fmt.substring(i))
                    if (match != null) {
                        val prec = match.groupValues[2].toIntOrNull()
                        val kind = match.groupValues[4]
                        val v = args.getOrNull(argIdx++) ?: CVal.IntVal(0)
                        when (kind) {
                            "d" -> sb.append(asLong(v))
                            "f" -> {
                                val d = asDouble(v)
                                val digits = prec ?: 6
                                sb.append(String.format(java.util.Locale.US, "%.${digits}f", d))
                            }
                            "c" -> sb.append(
                                when (v) {
                                    is CVal.CharVal -> v.v
                                    else -> asLong(v).toInt().toChar()
                                }
                            )
                            "s" -> sb.append((v as? CVal.StrVal)?.v ?: v.toString())
                        }
                        i += match.value.length
                        continue
                    }
                }
                sb.append(c)
                i++
            }
            return sb.toString()
        }

        private fun unescapeString(tok: String): String {
            val inner = tok.substring(1, tok.length - 1)
            val sb = StringBuilder()
            var i = 0
            while (i < inner.length) {
                if (inner[i] == '\\' && i + 1 < inner.length) {
                    when (inner[i + 1]) {
                        'n' -> sb.append('\n')
                        't' -> sb.append('\t')
                        '\\' -> sb.append('\\')
                        '"' -> sb.append('"')
                        '0' -> sb.append('\u0000')
                        else -> sb.append(inner[i + 1])
                    }
                    i += 2
                } else {
                    sb.append(inner[i])
                    i++
                }
            }
            return sb.toString()
        }

        private fun unescapeChar(tok: String): Char {
            val inner = tok.substring(1, tok.length - 1)
            if (inner.startsWith("\\")) {
                return when (inner.getOrNull(1)) {
                    'n' -> '\n'
                    't' -> '\t'
                    '0' -> '\u0000'
                    '\\' -> '\\'
                    else -> inner.getOrNull(1) ?: ' '
                }
            }
            return inner.firstOrNull() ?: ' '
        }

        private fun asLong(v: CVal): Long = when (v) {
            is CVal.IntVal -> v.v
            is CVal.FloatVal -> v.v.toLong()
            is CVal.CharVal -> v.v.code.toLong()
            is CVal.StrVal -> v.v.toLongOrNull() ?: 0L
            else -> 0L
        }

        private fun asDouble(v: CVal): Double = when (v) {
            is CVal.FloatVal -> v.v
            is CVal.IntVal -> v.v.toDouble()
            is CVal.CharVal -> v.v.code.toDouble()
            else -> 0.0
        }

        private fun isTruthy(v: CVal): Boolean = when (v) {
            is CVal.IntVal -> v.v != 0L
            is CVal.FloatVal -> v.v != 0.0
            is CVal.CharVal -> v.v != '\u0000'
            else -> true
        }
    }
}

