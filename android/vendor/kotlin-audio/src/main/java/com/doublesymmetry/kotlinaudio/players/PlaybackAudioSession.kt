package com.doublesymmetry.kotlinaudio.players

import java.util.concurrent.CopyOnWriteArraySet

object PlaybackAudioSession {

    private val lock = Any()

    private var owner: Any? = null

    @Volatile
    private var sessionId: Int = 0

    private val listeners =
        CopyOnWriteArraySet<(Int) -> Unit>()

    fun current(): Int = sessionId

    fun claim(token: Any, id: Int) {
        synchronized(lock) {
            owner = token
            update(id)
        }
    }

    fun publish(token: Any, id: Int) {
        synchronized(lock) {
            if (owner === token) {
                update(id)
            }
        }
    }

    fun release(token: Any) {
        synchronized(lock) {
            if (owner === token) {
                owner = null
                update(0)
            }
        }
    }

    private fun update(id: Int) {
        val normalized = if (id > 0) id else 0

        if (sessionId == normalized) return

        sessionId = normalized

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
            listener(sessionId)
        }
    }

    fun unsubscribe(listener: (Int) -> Unit) {
        synchronized(lock) {
            listeners.remove(listener)
        }
    }
}