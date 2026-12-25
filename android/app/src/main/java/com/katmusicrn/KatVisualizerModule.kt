package com.katmusicrn

import android.media.audiofx.Visualizer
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
 * Attaches android.media.audiofx.Visualizer to audio session 0 (the global
 * output mix), so the bars react to the actual song playing — bass hits,
 * vocals, drops — instead of a simulated sine loop. Requires RECORD_AUDIO
 * (granted in JS before start) + MODIFY_AUDIO_SETTINGS.
 *
 * Emits "KatFft" events: { bands: [32 normalized 0..1 values], peak: 0..1 }
 * Bands are log-spaced from ~40 Hz to ~16 kHz, dB-scaled, with native
 * attack/release smoothing so JS only has to paint.
 */
class KatVisualizerModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext), Visualizer.OnDataCaptureListener {

  override fun getName(): String = "KatVisualizer"

  private var visualizer: Visualizer? = null
  private val bands = 32
  private val smoothed = FloatArray(bands) { 0.08f }
  @Volatile private var running = false

  @ReactMethod
  fun start(promise: Promise) {
    if (running) { promise.resolve(true); return }
    try {
      val viz = Visualizer(0)
      val range = Visualizer.getCaptureSizeRange()
      viz.captureSize = range[1] // max, typically 1024
      viz.setDataCaptureListener(
          this,
          Visualizer.getMaxCaptureRate(), // mHz, typically 20000 = 20 fps
          false, // waveform off
          true   // FFT on
      )
      viz.enabled = true
      visualizer = viz
      running = true
      promise.resolve(true)
    } catch (e: Exception) {
      running = false
      try { visualizer?.release() } catch (_: Exception) {}
      visualizer = null
      promise.reject("FFT_START_FAILED", e.message, e)
    }
  }

  @ReactMethod
  fun stop() {
    running = false
    try {
      visualizer?.enabled = false
      visualizer?.release()
    } catch (_: Exception) {}
    visualizer = null
    for (i in smoothed.indices) smoothed[i] = 0.08f
  }

  // RN event-emitter boilerplate (NativeEventEmitter warns without these)
  @ReactMethod fun addListener(eventName: String) {}
  @ReactMethod fun removeListeners(count: Int) {}

  override fun onWaveFormDataCapture(viz: Visualizer?, waveform: ByteArray?, samplingRate: Int) {}

  override fun onFftDataCapture(viz: Visualizer?, fft: ByteArray?, samplingRate: Int) {
    if (!running || fft == null || fft.size < 4) return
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
