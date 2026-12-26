package com.katmusicrn

import android.app.Activity
import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.media.AudioDeviceInfo
import android.media.AudioManager
import android.media.audiofx.BassBoost
import android.media.audiofx.Equalizer
import android.media.audiofx.Virtualizer
import com.doublesymmetry.kotlinaudio.players.PlaybackAudioSession
import android.net.Uri
import android.content.Intent
import androidx.core.content.FileProvider
import androidx.mediarouter.app.MediaRouteChooserDialog
import androidx.mediarouter.media.MediaRouteSelector
import androidx.mediarouter.media.MediaRouter
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReadableArray
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.google.android.gms.cast.MediaInfo
import com.google.android.gms.cast.MediaLoadRequestData
import com.google.android.gms.cast.MediaMetadata
import com.google.android.gms.cast.framework.CastContext
import com.google.android.gms.cast.framework.CastSession
import com.google.android.gms.cast.framework.SessionManagerListener
import com.google.android.gms.cast.framework.media.RemoteMediaClient
import com.google.android.gms.common.images.WebImage
import java.io.BufferedReader
import java.io.File
import java.io.FileInputStream
import java.io.InputStream
import java.io.InputStreamReader
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.util.UUID
import android.net.wifi.WifiManager
import kotlin.concurrent.thread

class KatExtrasModule(private val react: ReactApplicationContext) :
    ReactContextBaseJavaModule(react) {

    override fun getName() = "KatExtras"

    // ---------- OTA update ----------
    @ReactMethod
    fun appVersion(promise: Promise) {
        try {
            val info = react.packageManager.getPackageInfo(react.packageName, 0)
            val map = Arguments.createMap()
            map.putString("versionName", info.versionName ?: "")
            map.putInt("versionCode",
                if (android.os.Build.VERSION.SDK_INT >= 28) info.longVersionCode.toInt()
                else @Suppress("DEPRECATION") info.versionCode)
            promise.resolve(map)
        } catch (e: Exception) { promise.reject("OTA", e.message, e) }
    }

    @ReactMethod
    fun installApk(path: String, promise: Promise) {
        try {
            val file = File(path)
            if (!file.exists()) { promise.reject("OTA", "APK not found"); return }
            val uri = FileProvider.getUriForFile(
                react, react.packageName + ".fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            }
            react.startActivity(intent)
            promise.resolve(true)
        } catch (e: Exception) { promise.reject("OTA", e.message, e) }
    }

    // ---------- widget ----------
    @ReactMethod
    fun updateWidget(title: String, artist: String, playing: Boolean, artwork: String?) {
        react.getSharedPreferences(KatWidgetProvider.PREFS, Context.MODE_PRIVATE)
            .edit().putString("title", title).putString("artist", artist)
            .putBoolean("playing", playing).putString("artwork", artwork).apply()
        KatWidgetProvider.refresh(react)
    }

    @ReactMethod
    fun pinWidget(promise: Promise) {
        try {
            val manager = AppWidgetManager.getInstance(react)
            val provider = ComponentName(react, KatWidgetProvider::class.java)
            val ok = if (android.os.Build.VERSION.SDK_INT >= 26 &&
                manager.isRequestPinAppWidgetSupported)
                manager.requestPinAppWidget(provider, null, null) else false
            promise.resolve(ok)
        } catch (e: Exception) { promise.reject("WIDGET", e.message, e) }
    }

    @ReactMethod
    fun consumeShortcut(promise: Promise) {
        val activity = currentActivity
        val action = activity?.intent?.getStringExtra("kat_action")
        activity?.intent?.removeExtra("kat_action")
        promise.resolve(action)
    }

    // ---------- album palette for frosted gradient ----------
    @ReactMethod
    fun palette(uri: String?, promise: Promise) {
        thread {
            var bitmap: Bitmap? = null
            var small: Bitmap? = null
            try {
                if (uri.isNullOrEmpty()) { promise.resolve(null); return@thread }
                fun openStream(): InputStream? = when {
                    uri.startsWith("content://") || uri.startsWith("file://") ->
                        react.contentResolver.openInputStream(Uri.parse(uri))
                    uri.startsWith("http") -> java.net.URL(uri).openStream()
                    else -> FileInputStream(File(uri))
                }
                // Bounds first, then downsample: never decode full-size artwork
                // just to build a 24x24 palette (OOM on large embedded art).
                val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
                openStream()?.use { BitmapFactory.decodeStream(it, null, bounds) }
                if (bounds.outWidth <= 0 || bounds.outHeight <= 0) {
                    promise.resolve(null); return@thread
                }
                var sample = 1
                while (bounds.outWidth / (sample * 2) >= 48 &&
                       bounds.outHeight / (sample * 2) >= 48) sample *= 2
                val options = BitmapFactory.Options().apply { inSampleSize = sample }
                bitmap = openStream()?.use {
                    BitmapFactory.decodeStream(it, null, options)
                } ?: run { promise.resolve(null); return@thread }
                small = Bitmap.createScaledBitmap(bitmap!!, 24, 24, true)
                fun avg(y0: Int, y1: Int): String {
                    var r = 0L; var g = 0L; var b = 0L; var n = 0L
                    for (y in y0 until y1) for (x in 0 until 24) {
                        val c = small!!.getPixel(x, y)
                        r += android.graphics.Color.red(c)
                        g += android.graphics.Color.green(c)
                        b += android.graphics.Color.blue(c); n++
                    }
                    fun dark(v: Long) = (v / n * 0.55).toInt().coerceIn(8, 200)
                    return String.format("#%02X%02X%02X", dark(r), dark(g), dark(b))
                }
                val map = Arguments.createMap()
                map.putString("top", avg(0, 8))
                map.putString("mid", avg(8, 16))
                map.putString("bottom", avg(16, 24))
                promise.resolve(map)
            } catch (_: Throwable) {
                // Includes OutOfMemoryError, which Exception would not catch.
                try { promise.resolve(null) } catch (_: Throwable) {}
            } finally {
                try { if (small !== bitmap) small?.recycle() } catch (_: Throwable) {}
                try { bitmap?.recycle() } catch (_: Throwable) {}
            }
        }
    }

    // ---------- cast ----------
    @ReactMethod
    fun showCast(promise: Promise) {
        val activity: Activity = currentActivity ?: run {
            promise.reject("CAST", "No activity"); return
        }
        activity.runOnUiThread {
            try {
                val selector = MediaRouteSelector.Builder()
                    .addControlCategory(
                        com.google.android.gms.cast.CastMediaControlIntent
                            .categoryForCast(KatCastOptionsProvider.RECEIVER_ID))
                    .build()
                val dialog = MediaRouteChooserDialog(activity)
                dialog.routeSelector = selector
                dialog.show()
                promise.resolve(true)
            } catch (e: Exception) { promise.reject("CAST", e.message, e) }
        }
    }

    @ReactMethod
    fun castState(promise: Promise) {
        try {
            val session = CastContext.getSharedInstance(react)
                .sessionManager.currentCastSession
            val map = Arguments.createMap()
            map.putBoolean("connected", session != null && session.isConnected)
            map.putString("device",
                session?.castDevice?.friendlyName ?: "")
            promise.resolve(map)
        } catch (e: Exception) { promise.reject("CAST", e.message, e) }
    }

    @ReactMethod
    fun castCurrent(source: String, title: String, artist: String,
                    album: String, mime: String, promise: Promise) {
        try {
            val session = CastContext.getSharedInstance(react)
                .sessionManager.currentCastSession
            val client = session?.remoteMediaClient
            if (session == null || !session.isConnected || client == null) {
                promise.reject("NO_SESSION",
                    "No Cast device connected — tap Cast and pick a device first")
                return
            }
            val url = CastServer.serve(react, source, mime)
                ?: run { promise.reject("CAST", "Could not serve local file"); return }
            val metadata = MediaMetadata(MediaMetadata.MEDIA_TYPE_MUSIC_TRACK)
            metadata.putString(MediaMetadata.KEY_TITLE, title)
            metadata.putString(MediaMetadata.KEY_ARTIST, artist)
            metadata.putString(MediaMetadata.KEY_ALBUM_TITLE, album)
            val info = MediaInfo.Builder(url)
                .setStreamType(MediaInfo.STREAM_TYPE_BUFFERED)
                .setContentType(if (mime.isNotEmpty()) mime else "audio/mpeg")
                .setMetadata(metadata).build()
            val request = MediaLoadRequestData.Builder()
                .setMediaInfo(info).setAutoplay(true).build()
            client.load(request).setResultCallback { result ->
                if (result.status.isSuccess) promise.resolve(url)
                else { CastServer.stop(); promise.reject("CAST",
                    "Receiver refused the stream (${result.status.statusCode})") }
            }
        } catch (e: Exception) { promise.reject("CAST", e.message, e) }
    }

    @ReactMethod
    fun castControl(action: String, promise: Promise) {
        try {
            val client = CastContext.getSharedInstance(react)
                .sessionManager.currentCastSession?.remoteMediaClient
            if (client == null) { promise.reject("NO_SESSION", "Not casting"); return }
            when (action) {
                "play" -> client.play()
                "pause" -> client.pause()
                "stop" -> { client.stop(); CastServer.stop() }
            }
            promise.resolve(true)
        } catch (e: Exception) { promise.reject("CAST", e.message, e) }
    }

    // ---------- Native equalizer ----------
    // Audio effects require a dedicated playback session.
    // Never attach effects to the global output mix.

    private val eqLock = Any()

    private var equalizer: Equalizer? = null
    private var bass: BassBoost? = null
    private var virtualizer: Virtualizer? = null

    private var attachedSessionId = 0
    private var attachedGeneration = -1L
    private var effectsDisposed = false

    private val playbackSessionListener: (Int) -> Unit = {
        synchronized(eqLock) {
            val current = AudioSessionRegistry.snapshot()

            if (
                attachedSessionId != current.sessionId ||
                attachedGeneration != current.generation
            ) {
                releaseEffects()
            }
        }
    }

    init {
        PlaybackAudioSession.subscribe(playbackSessionListener)
        // Close the LAN cast server as soon as the Cast session ends, so the
        // track URL does not outlive the session that needed it.
        try {
            CastContext.getSharedInstance(react).sessionManager
                .addSessionManagerListener(object : SessionManagerListener<CastSession> {
                    override fun onSessionStarting(session: CastSession) {}
                    override fun onSessionStarted(session: CastSession, sessionId: String) {}
                    override fun onSessionStartFailed(session: CastSession, error: Int) { CastServer.stop() }
                    override fun onSessionEnding(session: CastSession) { CastServer.stop() }
                    override fun onSessionEnded(session: CastSession, error: Int) { CastServer.stop() }
                    override fun onSessionResuming(session: CastSession, sessionId: String) {}
                    override fun onSessionResumed(session: CastSession, wasSuspended: Boolean) {}
                    override fun onSessionResumeFailed(session: CastSession, error: Int) { CastServer.stop() }
                    override fun onSessionSuspended(session: CastSession, reason: Int) {}
                }, CastSession::class.java)
        } catch (_: Throwable) {}
    }

    private fun releaseEffects() {
        try { virtualizer?.release() } catch (_: Exception) {}
        try { bass?.release() } catch (_: Exception) {}
        try { equalizer?.release() } catch (_: Exception) {}

        virtualizer = null
        bass = null
        equalizer = null

        attachedSessionId = 0
        attachedGeneration = -1L
    }

    private fun requireEqualizer(): Equalizer {
        check(!effectsDisposed) {
            "Audio effect module has been disposed"
        }

        val session = AudioSessionRegistry.snapshot()

        if (
            attachedSessionId != session.sessionId ||
            attachedGeneration != session.generation
        ) {
            releaseEffects()
        }

        check(session.sessionId > 0) {
            "Dedicated playback audio session unavailable"
        }

        val existing = equalizer

        if (existing != null && existing.hasControl()) {
            return existing
        }

        releaseEffects()

        val created = Equalizer(0, session.sessionId)

        try {
            check(created.hasControl()) {
                "Equalizer control unavailable"
            }

            check(AudioSessionRegistry.snapshot() == session) {
                "Playback audio session changed"
            }

            equalizer = created
            attachedSessionId = session.sessionId
            attachedGeneration = session.generation

            return created
        } catch (error: Exception) {
            created.release()
            throw error
        }
    }

    @ReactMethod
    fun getAudioSessionState(promise: Promise) {
        synchronized(eqLock) {
            val session = AudioSessionRegistry.snapshot()

            val state = Arguments.createMap()

            state.putBoolean(
                "available",
                !effectsDisposed && session.sessionId > 0
            )

            state.putInt("sessionId", session.sessionId)

            state.putDouble(
                "generation",
                session.generation.toDouble()
            )

            state.putString("scope", "playback-session")

            promise.resolve(state)
        }
    }

    private fun requireSuccess(status: Int) {
        check(status == android.media.audiofx.AudioEffect.SUCCESS) {
            "Audio effect operation failed: $status"
        }
    }

    private fun disableOptionalEffects() {
        try {
            bass?.setEnabled(false)
        } catch (e: Exception) {
            android.util.Log.w("Aurelia", "Bass effect unavailable", e)
        }

        try {
            virtualizer?.setEnabled(false)
        } catch (e: Exception) {
            android.util.Log.w("Aurelia", "Virtualizer unavailable", e)
        }
    }

    private fun equalizerState(eq: Equalizer):
        com.facebook.react.bridge.WritableMap {

        val range = eq.bandLevelRange
        val bands = Arguments.createArray()

        for (i in 0 until eq.numberOfBands.toInt()) {
            val index = i.toShort()
            val band = Arguments.createMap()

            band.putInt("index", i)
            band.putDouble(
                "frequencyHz",
                eq.getCenterFreq(index) / 1000.0
            )
            band.putInt(
                "gainMb",
                eq.getBandLevel(index).toInt()
            )

            bands.pushMap(band)
        }

        return Arguments.createMap().apply {
            putBoolean("enabled", eq.enabled)
            putBoolean("hasControl", eq.hasControl())
            putString("scope", "playback-session")
            putInt("sessionId", attachedSessionId)
            putDouble("generation", attachedGeneration.toDouble())
            putInt("minGainMb", range[0].toInt())
            putInt("maxGainMb", range[1].toInt())
            putArray("bands", bands)
        }
    }

    @ReactMethod
    fun getEqualizerState(promise: Promise) {
        synchronized(eqLock) {
            try {
                promise.resolve(
                    equalizerState(requireEqualizer())
                )
            } catch (e: Exception) {
                promise.reject("EQ_STATE", e.message, e)
            }
        }
    }

    @ReactMethod
    fun setEqPreset(preset: String, promise: Promise) {
        synchronized(eqLock) {
            try {
                val gains = when (preset) {
                    "flat" -> Triple(0, 0, 0)
                    "bass" -> Triple(500, -100, 100)
                    "vocal" -> Triple(-200, 400, 100)
                    "treble" -> Triple(-100, 0, 500)
                    "live" -> Triple(250, 100, 300)
                    else -> throw IllegalArgumentException(
                        "Unknown equalizer preset"
                    )
                }

                val eq = requireEqualizer()
                val range = eq.bandLevelRange

                disableOptionalEffects()

                for (i in 0 until eq.numberOfBands.toInt()) {
                    val index = i.toShort()
                    val hz = eq.getCenterFreq(index) / 1000

                    val gain = when {
                        hz < 250 -> gains.first
                        hz > 4000 -> gains.third
                        else -> gains.second
                    }

                    eq.setBandLevel(
                        index,
                        gain.coerceIn(
                            range[0].toInt(),
                            range[1].toInt()
                        ).toShort()
                    )
                }

                requireSuccess(eq.setEnabled(preset != "flat"))

                // Optional effects must not prevent basic EQ operation.
                if (preset == "bass") {
                    try {
                        if (bass == null) {
                            bass = BassBoost(0, attachedSessionId)
                        }

                        bass?.let { effect ->
                            if (effect.strengthSupported) {
                                effect.setStrength(300.toShort())
                            }

                            requireSuccess(effect.setEnabled(true))
                        }
                    } catch (e: Exception) {
                        android.util.Log.w(
                            "Aurelia",
                            "Optional bass boost unavailable",
                            e
                        )
                    }
                }

                if (preset == "live") {
                    try {
                        if (virtualizer == null) {
                            virtualizer = Virtualizer(0, attachedSessionId)
                        }

                        virtualizer?.let { effect ->
                            if (effect.strengthSupported) {
                                effect.setStrength(300.toShort())
                            }

                            requireSuccess(effect.setEnabled(true))
                        }
                    } catch (e: Exception) {
                        android.util.Log.w(
                            "Aurelia",
                            "Optional virtualizer unavailable",
                            e
                        )
                    }
                }

                promise.resolve(preset)
            } catch (e: Exception) {
                promise.reject("EQ", e.message, e)
            }
        }
    }

    @ReactMethod
    fun setEqBandGain(
        band: Int,
        gainMb: Int,
        promise: Promise
    ) {
        synchronized(eqLock) {
            try {
                val eq = requireEqualizer()

                require(band in 0 until eq.numberOfBands.toInt()) {
                    "Invalid frequency band"
                }

                val range = eq.bandLevelRange

                val safeGain = gainMb.coerceIn(
                    range[0].toInt(),
                    range[1].toInt()
                )

                disableOptionalEffects()

                eq.setBandLevel(
                    band.toShort(),
                    safeGain.toShort()
                )

                requireSuccess(eq.setEnabled(true))

                promise.resolve(equalizerState(eq))
            } catch (e: Exception) {
                promise.reject("EQ_BAND", e.message, e)
            }
        }
    }

    @ReactMethod
    fun setEqualizerEnabled(
        enabled: Boolean,
        promise: Promise
    ) {
        synchronized(eqLock) {
            try {
                val eq = requireEqualizer()

                if (!enabled) {
                    disableOptionalEffects()
                }

                requireSuccess(eq.setEnabled(enabled))

                promise.resolve(equalizerState(eq))
            } catch (e: Exception) {
                promise.reject("EQ_ENABLE", e.message, e)
            }
        }
    }

    @ReactMethod
    fun resetEqualizer(promise: Promise) {
        synchronized(eqLock) {
            try {
                val eq = requireEqualizer()
                val range = eq.bandLevelRange

                disableOptionalEffects()

                val neutral = 0.coerceIn(
                    range[0].toInt(),
                    range[1].toInt()
                ).toShort()

                for (i in 0 until eq.numberOfBands.toInt()) {
                    eq.setBandLevel(i.toShort(), neutral)
                }

                requireSuccess(eq.setEnabled(false))

                promise.resolve(equalizerState(eq))
            } catch (e: Exception) {
                promise.reject("EQ_RESET", e.message, e)
            }
        }
    }

    override fun invalidate() {
        PlaybackAudioSession.unsubscribe(playbackSessionListener)


        synchronized(eqLock) {
            effectsDisposed = true
            releaseEffects()
        }

        super.invalidate()
    }

    private fun requireExpectedSession(
        sessionId: Int,
        generation: Double
    ) {
        val current = AudioSessionRegistry.snapshot()

        check(
            !effectsDisposed &&
            sessionId > 0 &&
            current.sessionId == sessionId &&
            current.generation.toDouble() == generation
        ) {
            "Playback audio session changed"
        }
    }

    private fun sessionOperation(
        sessionId: Int,
        generation: Double,
        promise: Promise,
        operation: () -> Unit
    ) {
        PlaybackAudioSession.withSessionLock {
            synchronized(eqLock) {
                try {
                    requireExpectedSession(
                        sessionId,
                        generation
                    )

                    operation()
                } catch (error: Exception) {
                    promise.reject(
                        "EQ_SESSION",
                        error.message,
                        error
                    )
                }
            }
        }
    }

    @ReactMethod
    fun setSessionEqPreset(
        preset: String,
        sessionId: Int,
        generation: Double,
        promise: Promise
    ) {
        sessionOperation(sessionId, generation, promise) {
            setEqPreset(preset, promise)
        }
    }

    @ReactMethod
    fun getSessionEqualizerState(
        sessionId: Int,
        generation: Double,
        promise: Promise
    ) {
        sessionOperation(sessionId, generation, promise) {
            getEqualizerState(promise)
        }
    }

    @ReactMethod
    fun setSessionEqBandGain(
        band: Int,
        gainMb: Int,
        sessionId: Int,
        generation: Double,
        promise: Promise
    ) {
        sessionOperation(sessionId, generation, promise) {
            setEqBandGain(band, gainMb, promise)
        }
    }

    @ReactMethod
    fun resetSessionEqualizer(
        sessionId: Int,
        generation: Double,
        promise: Promise
    ) {
        sessionOperation(sessionId, generation, promise) {
            resetEqualizer(promise)
        }
    }

    @ReactMethod
    fun applySessionEqProfile(
        gains: ReadableArray,
        sessionId: Int,
        generation: Double,
        promise: Promise
    ) {
        sessionOperation(sessionId, generation, promise) {
            val eq = requireEqualizer()
            val count = eq.numberOfBands.toInt()
            val range = eq.bandLevelRange

            require(gains.size() == count) {
                "Profile band count mismatch"
            }

            val levels = ShortArray(count)
            val seen = HashSet<Int>()

            for (i in 0 until gains.size()) {
                val band = gains.getMap(i)
                    ?: error("Invalid profile band")

                val index = band.getInt("index")

                require(
                    index in 0 until count &&
                    seen.add(index)
                ) {
                    "Invalid or duplicate profile band"
                }

                levels[index] = band.getInt("gainMb")
                    .coerceIn(
                        range[0].toInt(),
                        range[1].toInt()
                    ).toShort()
            }

            val original = ShortArray(count) {
                eq.getBandLevel(it.toShort())
            }

            val wasEnabled = eq.enabled
            val bassEnabled = bass?.enabled == true
            val virtualizerEnabled =
                virtualizer?.enabled == true

            try {
                disableOptionalEffects()

                for (i in 0 until count) {
                    requireExpectedSession(
                        sessionId,
                        generation
                    )

                    eq.setBandLevel(
                        i.toShort(),
                        levels[i]
                    )
                }

                requireSuccess(eq.setEnabled(true))

                requireExpectedSession(
                    sessionId,
                    generation
                )

                promise.resolve(equalizerState(eq))
            } catch (error: Exception) {
                try {
                    requireExpectedSession(
                        sessionId,
                        generation
                    )

                    for (i in 0 until count) {
                        eq.setBandLevel(
                            i.toShort(),
                            original[i]
                        )
                    }

                    requireSuccess(
                        eq.setEnabled(wasEnabled)
                    )

                    bass?.setEnabled(bassEnabled)

                    virtualizer?.setEnabled(
                        virtualizerEnabled
                    )
                } catch (rollback: Exception) {
                    android.util.Log.w(
                        "Aurelia",
                        "EQ profile rollback failed",
                        rollback
                    )
                }

                throw error
            }
        }
    }

    // ---------- audio output ----------
    @ReactMethod
    fun outputDevices(promise: Promise) {
        try {
            val audio = react.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val names = audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                .map { device ->
                    val kind = when (device.type) {
                        AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                        AudioDeviceInfo.TYPE_BLE_HEADSET -> "Bluetooth"
                        AudioDeviceInfo.TYPE_WIRED_HEADPHONES,
                        AudioDeviceInfo.TYPE_WIRED_HEADSET,
                        AudioDeviceInfo.TYPE_USB_HEADSET -> "Wired"
                        AudioDeviceInfo.TYPE_BUILTIN_SPEAKER -> "Speaker"
                        AudioDeviceInfo.TYPE_HDMI -> "HDMI"
                        else -> "Output"
                    }
                    val label = device.productName?.toString()?.trim()
                    if (label.isNullOrEmpty() || label == "vivo") kind
                    else "$kind · $label"
                }.distinct()
            promise.resolve(names.joinToString("\n"))
        } catch (e: Exception) { promise.reject("OUTPUT", e.message, e) }
    }

    // Route playback: "speaker" forces built-in speaker, "bluetooth"
    // prefers a connected Bluetooth device, "auto" clears the override.
    // Uses communication-device routing (API 31+); media follows the
    // selected device on modern Android. Returns the applied route.
    @ReactMethod
    fun setOutputRoute(route: String, promise: Promise) {
        try {
            val audio = react.getSystemService(Context.AUDIO_SERVICE) as AudioManager
            if (android.os.Build.VERSION.SDK_INT < 31) {
                @Suppress("DEPRECATION")
                audio.isSpeakerphoneOn = route == "speaker"
                promise.resolve(route)
                return
            }
            when (route) {
                "auto" -> { audio.clearCommunicationDevice(); promise.resolve("auto") }
                "speaker", "bluetooth" -> {
                    val want = if (route == "speaker")
                        listOf(AudioDeviceInfo.TYPE_BUILTIN_SPEAKER)
                    else
                        listOf(AudioDeviceInfo.TYPE_BLUETOOTH_A2DP,
                               AudioDeviceInfo.TYPE_BLE_HEADSET,
                               AudioDeviceInfo.TYPE_BLUETOOTH_SCO)
                    val device = audio.availableCommunicationDevices
                        .firstOrNull { it.type in want }
                        ?: audio.getDevices(AudioManager.GET_DEVICES_OUTPUTS)
                            .firstOrNull { it.type in want }
                    if (device == null) {
                        promise.reject("OUTPUT", "No $route device available", null)
                    } else {
                        val ok = audio.setCommunicationDevice(device)
                        if (ok) promise.resolve(route)
                        else promise.reject("OUTPUT", "Route change refused", null)
                    }
                }
                else -> promise.reject("OUTPUT", "Unknown route $route", null)
            }
        } catch (e: Exception) { promise.reject("OUTPUT", e.message, e) }
    }
}

class KatCastOptionsProvider :
    com.google.android.gms.cast.framework.OptionsProvider {
    override fun getCastOptions(context: Context):
        com.google.android.gms.cast.framework.CastOptions {
        return com.google.android.gms.cast.framework.CastOptions.Builder()
            .setReceiverApplicationId(RECEIVER_ID).build()
    }
    override fun getAdditionalSessionProviders(context: Context) = null
    companion object { const val RECEIVER_ID = "CC1AD845" }
}

/** Tiny LAN HTTP server so a Cast receiver can stream the local file.
 *  Each serve() mints a fresh random token; only /track/<token> is served,
 *  everything else 404s. stop() (session end / stop / load failure) closes
 *  the socket and invalidates the token. */
object CastServer {
    private var server: ServerSocket? = null
    @Volatile private var source: String = ""
    @Volatile private var mime: String = "audio/mpeg"
    @Volatile private var token: String = ""

    @Synchronized
    fun serve(context: Context, src: String, type: String): String? {
        source = src
        mime = if (type.isNotEmpty()) type else "audio/mpeg"
        token = UUID.randomUUID().toString()
        if (server == null || server!!.isClosed) {
            val socket = ServerSocket(0)
            server = socket
            thread(isDaemon = true) {
                while (!socket.isClosed) {
                    try { handle(context, socket.accept()) }
                    catch (_: Exception) {}
                }
            }
        }
        val ip = wifiIp(context) ?: run { stop(); return null }
        return "http://$ip:${server!!.localPort}/track/$token"
    }

    @Synchronized
    fun stop() {
        token = ""
        source = ""
        try { server?.close() } catch (_: Exception) {}
        server = null
    }

    /** Wi-Fi interface address only — never mobile data / VPN interfaces. */
    private fun wifiIp(context: Context): String? {
        try {
            @Suppress("DEPRECATION")
            val wifi = context.applicationContext
                .getSystemService(Context.WIFI_SERVICE) as? WifiManager
            @Suppress("DEPRECATION")
            val raw = wifi?.connectionInfo?.ipAddress ?: 0
            if (raw != 0) {
                return "${raw and 0xff}.${(raw shr 8) and 0xff}." +
                    "${(raw shr 16) and 0xff}.${(raw shr 24) and 0xff}"
            }
        } catch (_: Exception) {}
        // Fallback: wlan* interface only.
        val interfaces = NetworkInterface.getNetworkInterfaces() ?: return null
        for (iface in interfaces) {
            if (!iface.isUp || iface.isLoopback) continue
            if (!iface.name.startsWith("wlan", ignoreCase = true)) continue
            for (addr in iface.inetAddresses) {
                if (addr is Inet4Address && !addr.isLoopbackAddress)
                    return addr.hostAddress
            }
        }
        return null
    }

    private fun open(context: Context): Pair<InputStream, Long>? {
        return try {
            if (source.startsWith("content://")) {
                val uri = Uri.parse(source)
                val length = context.contentResolver
                    .openAssetFileDescriptor(uri, "r")?.use { it.length } ?: -1L
                val stream = context.contentResolver.openInputStream(uri)
                    ?: return null
                stream to length
            } else {
                val file = File(source.removePrefix("file://"))
                FileInputStream(file) to file.length()
            }
        } catch (_: Exception) { null }
    }

    private fun handle(context: Context, socket: Socket) {
        thread(isDaemon = true) {
            try {
                val reader = BufferedReader(InputStreamReader(socket.getInputStream()))
                var rangeStart = 0L
                var line = reader.readLine()
                val requestPath = line?.split(" ")?.getOrNull(1) ?: ""
                while (!line.isNullOrEmpty()) {
                    if (line.startsWith("Range:", true)) {
                        val match = Regex("bytes=(\\d+)-").find(line)
                        rangeStart = match?.groupValues?.get(1)?.toLongOrNull() ?: 0L
                    }
                    line = reader.readLine()
                }
                val out = socket.getOutputStream()
                val expected = "/track/$token"
                if (token.isEmpty() || requestPath.substringBefore("?") != expected) {
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    out.flush(); socket.close(); return@thread
                }
                val opened = open(context)
                if (opened == null) {
                    out.write("HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n".toByteArray())
                    out.flush(); socket.close(); return@thread
                }
                val (stream, length) = opened
                if (rangeStart > 0) stream.skip(rangeStart)
                val remaining = if (length > 0) length - rangeStart else -1L
                val header = StringBuilder()
                header.append(
                    if (rangeStart > 0) "HTTP/1.1 206 Partial Content\r\n"
                    else "HTTP/1.1 200 OK\r\n")
                header.append("Content-Type: $mime\r\n")
                header.append("Accept-Ranges: bytes\r\n")
                if (remaining >= 0) header.append("Content-Length: $remaining\r\n")
                if (rangeStart > 0 && length > 0)
                    header.append("Content-Range: bytes $rangeStart-${length - 1}/$length\r\n")
                header.append("Connection: close\r\n\r\n")
                out.write(header.toString().toByteArray())
                stream.copyTo(out, 64 * 1024)
                out.flush()
                stream.close()
                socket.close()
            } catch (_: Exception) {
                try { socket.close() } catch (_: Exception) {}
            }
        }
    }
}
