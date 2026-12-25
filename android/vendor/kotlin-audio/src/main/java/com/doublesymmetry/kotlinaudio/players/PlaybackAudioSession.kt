package com.doublesymmetry.kotlinaudio.players

import java.util.concurrent.CopyOnWriteArraySet

object PlaybackAudioSession {

    data class Snapshot(
        val sessionId: Int,
        val generation: Long
    )

    private val lock = Any()
    private var owner: Any? = null

    @Volatile
    private var state = Snapshot(0, 0L)

    private val listeners =
        CopyOnWriteArraySet<(Int) -> Unit>()

    fun current(): Int = state.sessionId

    fun snapshot(): Snapshot = state

    fun <T> withSessionLock(operation: () -> T): T {
        return synchronized(lock) {
            operation()
        }
    }

    fun claim(token: Any, id: Int) {
        synchronized(lock) {
            val changedOwner = owner !== token
            owner = token
            update(id, changedOwner)
        }
    }

    fun publish(token: Any, id: Int) {
        synchronized(lock) {
            if (owner === token) {
                update(id, false)
            }
        }
    }

    fun release(token: Any) {
        synchronized(lock) {
            if (owner === token) {
                owner = null
                update(0, true)
            }
        }
    }

    private fun update(id: Int, force: Boolean) {
        val normalized = if (id > 0) id else 0

        if (!force && state.sessionId == normalized) {
            return
        }

        state = Snapshot(
            normalized,
            state.generation + 1L
        )

        for (listener in listeners) {
            try {
                listener(normalized)
            } catch (error: Exception) {
                android.util.Log.w(
                    "Aurelia",
                    "Playback session listener failed",
                    error
                )
            }
        }
    }

    fun subscribe(listener: (Int) -> Unit) {
        synchronized(lock) {
            listeners.add(listener)
            listener(state.sessionId)
        }
    }

    fun unsubscribe(listener: (Int) -> Unit) {
        synchronized(lock) {
            listeners.remove(listener)
        }
    }
}
