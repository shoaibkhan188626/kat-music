package com.katmusicrn

import com.doublesymmetry.kotlinaudio.players.PlaybackAudioSession

object AudioSessionRegistry {

    data class Snapshot(
        val sessionId: Int,
        val generation: Long
    )

    fun snapshot(): Snapshot {
        val session = PlaybackAudioSession.snapshot()

        return Snapshot(
            session.sessionId,
            session.generation
        )
    }
}
