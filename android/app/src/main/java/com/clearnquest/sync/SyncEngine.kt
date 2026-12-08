package com.clearnquest.sync

import android.content.Context
import android.net.ConnectivityManager
import android.net.Network
import android.net.NetworkCapabilities
import android.net.NetworkRequest
import com.clearnquest.data.LocalDatabaseHelper
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.launch
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStreamWriter
import java.net.HttpURLConnection
import java.net.URL
import java.util.UUID
import java.util.concurrent.atomic.AtomicBoolean

data class SyncOutcome(
    val success: Boolean,
    val message: String,
    val pushedCount: Int = 0,
    val rejectedCount: Int = 0,
)

class SyncEngine(
    private val context: Context,
    private val db: LocalDatabaseHelper,
) {
    private val deviceId: String = "android-${android.os.Build.MODEL}-${UUID.nameUUIDFromBytes(context.packageName.toByteArray()).toString().take(8)}"
    private val syncInFlight = AtomicBoolean(false)

    fun isOnline(): Boolean {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return false
        val network = cm.activeNetwork ?: return false
        val caps = cm.getNetworkCapabilities(network) ?: return false
        return caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
    }

    fun registerAutoSyncCallback(
        onNetworkChanged: (Boolean) -> Unit = {},
        onSynced: (SyncOutcome) -> Unit,
    ): ConnectivityManager.NetworkCallback? {
        val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            ?: return null
        val callback = object : ConnectivityManager.NetworkCallback() {
            override fun onAvailable(network: Network) {
                onNetworkChanged(true)
                val activeKey = db.getActiveAccountKey()
                val state = db.getStudentState(activeKey)
                if (SyncPolicy.shouldTriggerAutoSync(state.accessToken, online = true)) {
                    CoroutineScope(Dispatchers.IO).launch {
                        val outcome = syncNow()
                        onSynced(outcome)
                    }
                }
            }

            override fun onLost(network: Network) {
                onNetworkChanged(isOnline())
            }
        }
        val req = NetworkRequest.Builder()
            .addCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET)
            .build()
        runCatching { cm.registerNetworkCallback(req, callback) }
        return callback
    }

    fun loginOnline(identifier: String, password: String): Result<String> = runCatching {
        val state = db.getStudentState()
        val payload = JSONObject()
            .put("identifier", identifier.trim())
            .put("password", password)
        val res = httpPost("${state.serverUrl}/api/v1/auth/login", payload.toString(), null)
        saveAuthResponse(res)
        "Signed in as ${res.getJSONObject("user").getString("fullName")}"
    }

    fun registerOnline(
        fullName: String,
        username: String,
        email: String,
        password: String,
        grade: Int,
        avatar: String,
    ): Result<String> = runCatching {
        val state = db.getStudentState()
        val payload = JSONObject()
            .put("fullName", fullName.trim())
            .put("username", username.trim())
            .put("email", email.trim())
            .put("password", password)
            .put("role", "STUDENT")
            .put("standardGrade", grade)
            .put("avatarEmoji", avatar)
        val res = httpPost("${state.serverUrl}/api/v1/auth/register", payload.toString(), null)
        saveAuthResponse(res)
        "Registered & signed in as $fullName!"
    }

    private fun saveAuthResponse(res: JSONObject) {
        val access = res.getString("accessToken")
        val refresh = res.getString("refreshToken")
        val user = res.getJSONObject("user")
        val sp = user.optJSONObject("studentProfile")
            ?: throw IllegalStateException("Only student accounts can sync on the Home Tablet app.")
        db.saveAuthSession(
            userId = user.getString("id"),
            studentId = sp.getString("id"),
            username = user.getString("username"),
            fullName = user.getString("fullName"),
            grade = sp.optInt("standardGrade", 6),
            avatar = sp.optString("avatarEmoji", "ðŸ¦Š"),
            accessToken = access,
            refreshToken = refresh,
            totalXp = sp.optInt("totalXp", 0),
            coins = sp.optInt("coins", 20),
            currentLevel = sp.optInt("currentLevel", 1),
            streakDays = sp.optInt("streakDays", 1),
        )
    }

    fun syncNow(): SyncOutcome {
        val targetAccountKey = db.getActiveAccountKey()
        val state = db.getStudentState(targetAccountKey)
        if (state.accessToken.isBlank()) {
            return SyncOutcome(false, "Offline mode active. Sign in on the Sync tab to sync with School.")
        }
        if (!isOnline()) {
            return SyncOutcome(false, "No internet connection. Progress is safely saved offline.")
        }
        if (!syncInFlight.compareAndSet(false, true)) {
            return SyncOutcome(true, "Sync already in progress...")
        }

        return try {
            val movedGuestEvents = db.movePendingGuestOutboxToAccount(targetAccountKey)
            // Retry rejected Daily Challenge events after the C runner fix.
            db.retryRejectedDailyChallengeOutbox(targetAccountKey)
            val pending = db.getPendingOutbox(targetAccountKey)
            var pushed = 0
            var rejectedCount = 0
            if (pending.isNotEmpty()) {
                val eventsArr = JSONArray()
                for (ev in pending) {
                    val obj = JSONObject()
                        .put("clientEventId", ev.clientEventId)
                        .put("lessonId", ev.lessonId)
                        .put("activityId", ev.activityId)
                        .put("activityType", ev.activityType)
                        .put("passed", ev.passed)
                        .put("scorePercent", ev.scorePercent)
                        .put("durationSeconds", ev.durationSeconds)
                        .put("completedAtIso", ev.completedAtIso)
                    if (!ev.submittedCode.isNullOrBlank()) obj.put("submittedCode", ev.submittedCode)
                    if (ev.selectedIndex != null) obj.put("selectedIndex", ev.selectedIndex)
                    if (!ev.answersJson.isNullOrBlank()) {
                        runCatching { obj.put("answersJson", JSONObject(ev.answersJson)) }
                    }
                    eventsArr.put(obj)
                }

                val pushBody = JSONObject()
                    .put("deviceId", deviceId)
                    .put("events", eventsArr)
                val pushRes = httpPost("${state.serverUrl}/api/v1/sync/push", pushBody.toString(), state.accessToken)
                val resultsArr = pushRes.optJSONArray("results") ?: JSONArray()
                val rawResults = (0 until resultsArr.length()).map { i ->
                    val r = resultsArr.getJSONObject(i)
                    Triple(
                        r.getString("clientEventId"),
                        r.getString("status"),
                        r.optString("message", r.getString("status")),
                    )
                }
                val partition = SyncPolicy.partitionPushResults(rawResults)
                if (partition.ackedIds.isNotEmpty()) {
                    db.markOutboxSynced(partition.ackedIds, "SYNCED", targetAccountKey)
                }
                if (partition.rejectedReasons.isNotEmpty()) {
                    db.markOutboxRejected(partition.rejectedReasons, targetAccountKey)
                    rejectedCount = partition.rejectedReasons.size
                }
                pushed = partition.ackedIds.size
            }

            // Pull latest authoritative state & curriculum updates
            val pullRes = httpGet(
                "${state.serverUrl}/api/v1/sync/pull?since_seq=${state.lastPulledSeq}",
                state.accessToken
            )
            val sp = pullRes.getJSONObject("student")
            val unlocked = pullRes.optJSONArray("unlockedLessonIds").toStringList()
            val completed = pullRes.optJSONArray("completedActivityIds").toStringList()
            val badgesArr = pullRes.optJSONArray("earnedBadges") ?: JSONArray()
            val badgeCodes = (0 until badgesArr.length()).map { badgesArr.getJSONObject(it).getString("code") }

            val curriculumArr = pullRes.optJSONArray("curriculum")
            val passedLessons = extractPassedLessons(curriculumArr)
            val dailyObj = if (!pullRes.isNull("dailyChallenge")) pullRes.optJSONObject("dailyChallenge") else null

            db.applyServerPullSnapshot(
                targetAccountKey = targetAccountKey,
                totalXp = sp.optInt("totalXp", state.totalXp),
                coins = sp.optInt("coins", state.coins),
                currentLevel = sp.optInt("currentLevel", state.currentLevel),
                streakDays = sp.optInt("streakDays", state.streakDays),
                serverSeq = pullRes.optInt("serverSeq", state.lastPulledSeq),
                syncedAtIso = pullRes.optString("syncedAtIso", ""),
                unlockedLessonIds = unlocked,
                completedActivityIds = completed,
                earnedBadgeCodes = badgeCodes,
                passedLessons = passedLessons,
                dailyChallengeId = dailyObj?.optString("id"),
                dailyChallengeCompletedToday = dailyObj?.optBoolean("completedToday", false) ?: false,
            )

            // Save pulled curriculum and Daily Challenge into local SQLite cache.
            // Preserve existing offline curriculum if the server returns no tracks.

            val cached = runCatching {
                JSONObject(db.loadCachedCurriculumJsonOrAssets(context))
            }.getOrElse {
                JSONObject()
            }

            // Update tracks only when the server provides curriculum entries.
            if (curriculumArr != null && curriculumArr.length() > 0) {
                cached.put("tracks", curriculumArr)

                val baselineAssets = runCatching {
                    val raw = context.assets
                        .open("curriculum_bundle.json")
                        .bufferedReader()
                        .use { it.readText() }
                    JSONObject(raw)
                }.getOrElse {
                    JSONObject()
                }

                val allBadges = baselineAssets.optJSONArray("badges")
                    ?: cached.optJSONArray("badges")
                    ?: badgesArr

                cached.put("badges", allBadges)
            }

            // Always update the Daily Challenge when the server provides one.
            if (dailyObj != null) {
                cached.put("dailyChallenge", dailyObj)
            }

            // Save the complete bundle in SQLite.
            db.saveCachedCurriculumJson(cached.toString())

            
            val summaryMsg = when {
                rejectedCount > 0 ->
                    "Synced $pushed events ($rejectedCount rejected by server check). Account updated!"
                pushed > 0 ->
                    "Synced $pushed offline events with School!"
                else ->
                    "Up to date with School!"
            }

            SyncOutcome(
                success = true,
                message = summaryMsg,
                pushedCount = pushed,
                rejectedCount = rejectedCount,
            )
        } catch (e: Exception) {
            SyncOutcome(false, "Sync queued (${e.message ?: "server unreachable"}). Saved offline.")
        } finally {
            syncInFlight.set(false)
        }
    }

    private fun extractPassedLessons(curriculumArr: JSONArray?): Map<String, Int> {
        val result = mutableMapOf<String, Int>()
        if (curriculumArr == null) return result
        for (i in 0 until curriculumArr.length()) {
            val track = curriculumArr.optJSONObject(i) ?: continue
            val levels = track.optJSONArray("levels") ?: continue
            for (j in 0 until levels.length()) {
                val lvl = levels.optJSONObject(j) ?: continue
                val lessons = lvl.optJSONArray("lessons") ?: continue
                for (k in 0 until lessons.length()) {
                    val les = lessons.optJSONObject(k) ?: continue
                    if (les.optBoolean("topicTestPassed", false)) {
                        val score = if (les.isNull("bestTestScore")) 100 else les.optInt("bestTestScore", 100)
                        result[les.getString("id")] = score
                    }
                }
            }
        }
        return result
    }

    private fun JSONArray?.toStringList(): List<String> {
        if (this == null) return emptyList()
        return (0 until length()).map { getString(it) }
    }

    private fun httpPost(urlStr: String, jsonBody: String, bearerToken: String?): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            connectTimeout = 6000
            readTimeout = 8000
            doOutput = true
            setRequestProperty("Content-Type", "application/json")
            if (!bearerToken.isNullOrBlank()) {
                setRequestProperty("Authorization", "Bearer $bearerToken")
            }
        }
        try {
            OutputStreamWriter(conn.outputStream, Charsets.UTF_8).use { it.write(jsonBody) }
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = BufferedReader(InputStreamReader(stream)).use { it.readText() }
            if (code !in 200..299) {
                val msg = runCatching { JSONObject(body).optString("message") }.getOrNull()
                throw IllegalStateException(msg?.ifBlank { null } ?: "HTTP $code")
            }
            return JSONObject(body)
        } finally {
            conn.disconnect()
        }
    }

    private fun httpGet(urlStr: String, bearerToken: String): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            requestMethod = "GET"
            connectTimeout = 6000
            readTimeout = 8000
            setRequestProperty("Authorization", "Bearer $bearerToken")
        }
        try {
            val code = conn.responseCode
            val stream = if (code in 200..299) conn.inputStream else conn.errorStream
            val body = BufferedReader(InputStreamReader(stream)).use { it.readText() }
            if (code !in 200..299) {
                throw IllegalStateException("HTTP $code")
            }
            return JSONObject(body)
        } finally {
            conn.disconnect()
        }
    }
}


