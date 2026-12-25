package com.katmusicrn

import android.media.audiofx.Visualizer
import com.doublesymmetry.kotlinaudio.players.PlaybackAudioSession
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.modules.core.DeviceEventManagerModule
import kotlin.math.ln
import kotlin.math.max
import kotlin.math.min
import kotlin.math.sqrt

/**
 * Real FFT visualizer.
 *
 * Attaches android.media.audiofx.Visualizer exclusively to Aurelia's
 * dedicated playback audio session. Requires RECORD_AUDIO
 * (granted in JS before start) + MODIFY_AUDIO_SETTINGS.
 *
 * Emits "KatFft" events: { bands: [32 normalized 0..1 values], peak: 0..1 }
 * Bands are log-spaced from ~40 Hz to ~16 kHz, dB-scaled, with native
 * attack/release smoothing so JS only has to paint.
 */
class KatVisualizerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), Visualizer.OnDataCaptureListener {

  override fun getName(): String = "KatVisualizer"

  private val captureLock = Any()

  @Volatile
  private var visualizer: Visualizer? = null

  private val bands = 32
  private val smoothed = FloatArray(bands) { 0.08f }

  @Volatile private var running = false

  private var requested = false
  private var disposed = false

  private var attachedSession:
      PlaybackAudioSession.Snapshot? = null

  private val sessionListener: (Int) -> Unit = {
    synchronized(captureLock) {
      if (requested && !disposed) {
        try {
          attachCurrentSession()
        } catch (error: Exception) {
          releaseCapture()

          android.util.Log.w(
              "Aurelia",
              "FFT session attachment failed",
              error
          )
        }
      }
    }
  }

  init {
    PlaybackAudioSession.subscribe(sessionListener)
  }

  private fun releaseCapture() {
    running = false

    val previous = visualizer

    visualizer = null
    attachedSession = null

    try {
      previous?.enabled = false
    } catch (_: Exception) {}

    try {
      previous?.release()
    } catch (_: Exception) {}

    smoothed.fill(0.08f)
  }

  private fun requireSuccess(status: Int) {
    check(status == Visualizer.SUCCESS) {
      "Visualizer operation failed: $status"
    }
  }

  private fun attachCurrentSession(): Boolean {
    val session = PlaybackAudioSession.snapshot()

    if (
        running &&
        attachedSession == session &&
        visualizer != null
    ) {
      return true
    }

    releaseCapture()

    if (
        disposed ||
        !requested ||
        session.sessionId <= 0
    ) {
      return false
    }

    val created = Visualizer(session.sessionId)

    try {
      requireSuccess(
          created.setCaptureSize(
              Visualizer.getCaptureSizeRange()[1]
          )
      )

      requireSuccess(
          created.setDataCaptureListener(
              this,
              Visualizer.getMaxCaptureRate(),
              false,
              true
          )
      )

      check(
          PlaybackAudioSession.snapshot() == session
      ) {
        "Playback session changed"
      }

      requireSuccess(created.setEnabled(true))

      visualizer = created
      attachedSession = session
      running = true

      return true
    } catch (error: Exception) {
      try {
        created.release()
      } catch (_: Exception) {}

      throw error
    }
  }

  @ReactMethod
  fun start(promise: Promise) {
    PlaybackAudioSession.withSessionLock {
      synchronized(captureLock) {
        try {
          check(!disposed) {
            "Visualizer module disposed"
          }

          requested = true

          // If playback has not created a session yet,
          // the session listener will attach later.
          attachCurrentSession()

          promise.resolve(true)
        } catch (error: Exception) {
          requested = false
          releaseCapture()

          promise.reject(
              "FFT_START_FAILED",
              error.message,
              error
          )
        }
      }
    }
  }

  @ReactMethod
  fun stop() {
    synchronized(captureLock) {
      requested = false
      releaseCapture()
    }
  }

  override fun invalidate() {
    PlaybackAudioSession.unsubscribe(sessionListener)

    synchronized(captureLock) {
      disposed = true
      requested = false
      releaseCapture()
    }

    super.invalidate()
  }

  // RN event-emitter boilerplate (NativeEventEmitter warns without these)
  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Int) {}

  override fun onWaveFormDataCapture(viz: Visualizer?, waveform: ByteArray?, samplingRate: Int) {}

  override fun onFftDataCapture(viz: Visualizer?, fft: ByteArray?, samplingRate: Int) {
    synchronized(captureLock) {
      if (
          !running ||
          viz !== visualizer ||
          attachedSession != PlaybackAudioSession.snapshot() ||
          fft == null ||
          fft.size < 4
      ) return
    val n = fft.size / 2 // number of frequency bins
    val sampleRateHz = if (samplingRate > 0) samplingRate / 1000.0 else 44100.0
    val nyquist = sampleRateHz / 2.0
    val minFreq = 40.0
    val maxFreq = min(16000.0, nyquist)

    val out = Arguments.createArray()
    var peak = 0f
    for (b in 0 until bands) {
      // Log-spaced band edges
      val f0 = minFreq * Math.pow(maxFreq / minFreq, b.toDouble() / bands)
      val f1 = minFreq * Math.pow(maxFreq / minFreq, (b + 1).toDouble() / bands)
      var bin0 = max(1, (f0 / nyquist * n).toInt())
      var bin1 = max(bin0 + 1, (f1 / nyquist * n).toInt())
      if (bin1 > n) bin1 = n
      var mag = 0.0
      for (bin in bin0 until bin1) {
        val re = fft[bin * 2].toDouble()
        val im = fft[bin * 2 + 1].toDouble()
        val m = sqrt(re * re + im * im)
        if (m > mag) mag = m
      }
      // dB scale: magnitude 0..~180 -> 0..1, floor at -55 dB
      val db = 20.0 * (ln(max(mag, 0.001)) / ln(10.0))
      var level = ((db + 5.0) / 50.0).toFloat() // -5dB..45dB window
      if (level < 0f) level = 0f
      if (level > 1f) level = 1f
      // Fast attack, slower release — bars jump on beats, fall smoothly
      val prev = smoothed[b]
      smoothed[b] = if (level > prev) prev + (level - prev) * 0.85f
                    else prev + (level - prev) * 0.35f
      val v = max(0.06f, smoothed[b])
      if (v > peak) peak = v
      out.pushDouble(v.toDouble())
    }
    val params = Arguments.createMap()
    params.putArray("bands", out)
    params.putDouble("peak", peak.toDouble())
    try {
      reactApplicationContext
          .getJSModule(DeviceEventManagerModule.RCTDeviceEventEmitter::class.java)
          .emit("KatFft", params)
    } catch (_: Exception) {}
    }
  }
}
