package com.clearnquest.sync

data class PushPartition(
    val ackedIds: List<String>,
    val rejectedReasons: Map<String, String>,
)

object SyncPolicy {
    fun partitionPushResults(results: List<Triple<String, String, String>>): PushPartition {
        val acked = mutableListOf<String>()
        val rejected = mutableMapOf<String, String>()
        for ((clientEventId, status, message) in results) {
            if (status == "ACKED" || status == "DUPLICATE_IGNORED") {
                acked.add(clientEventId)
            } else if (status.startsWith("REJECTED")) {
                rejected[clientEventId] = message.ifBlank { status }
            }
        }
        return PushPartition(ackedIds = acked, rejectedReasons = rejected)
    }

    fun shouldTriggerAutoSync(accessToken: String, online: Boolean): Boolean =
        accessToken.isNotBlank() && online
}

