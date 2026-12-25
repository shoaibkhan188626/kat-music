package com.katmusicrn

import java.util.concurrent.CopyOnWriteArraySet

object AudioSessionRegistry {

    data class Snapshot(
        val sessionId: Int,
        val generation: Long
    )

    private val lock = Any()

    @Volatile
    private var current = Snapshot(0, 0L)

    private val listeners =
        CopyOnWriteArraySet<(Snapshot) -> Unit>()

    fun snapshot(): Snapshot = current

    fun publish(sessionId: Int) {
        require(sessionId > 0) {
            "A dedicated audio session must be positive"
        }

        update(sessionId)
    }

    fun clear() {
        update(0)
    }

    private fun update(sessionId: Int) {
        val next = synchronized(lock) {
            if (current.sessionId == sessionId) {
                return
            }

            Snapshot(
                sessionId,
                current.generation + 1L
            ).also {
                current = it
            }
        }

        for (listener in listeners) {
            try {
                listener(next)
            } catch (error: Exception) {
                android.util.Log.w(
                    "Aurelia",
                    "Audio session listener failed",
                    error
                )
            }
        }
    }

    fun addListener(listener: (Snapshot) -> Unit) {
        listeners.add(listener)
    }

    fun removeListener(listener: (Snapshot) -> Unit) {
        listeners.remove(listener)
    }
}