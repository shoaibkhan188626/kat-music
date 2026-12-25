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
import android.net.Uri
import androidx.mediarouter.app.MediaRouteChooserDialog
import androidx.mediarouter.media.MediaRouteSelector
import androidx.mediarouter.media.MediaRouter
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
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
import kotlin.concurrent.thread

class KatExtrasModule(private val react: ReactApplicationContext) :
    ReactContextBaseJavaModule(react) {

    override fun getName() = "KatExtras"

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
            try {
                if (uri.isNullOrEmpty()) { promise.resolve(null); return@thread }
                val bitmap = react.contentResolver.openInputStream(Uri.parse(uri))?.use {
                    BitmapFactory.decodeStream(it)
                } ?: run { promise.resolve(null); return@thread }
                val small = Bitmap.createScaledBitmap(bitmap, 24, 24, true)
                fun avg(y0: Int, y1: Int): String {
                    var r = 0L; var g = 0L; var b = 0L; var n = 0L
                    for (y in y0 until y1) for (x in 0 until 24) {
                        val c = small.getPixel(x, y)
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
            } catch (e: Exception) { promise.resolve(null) }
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
                else promise.reject("CAST",
                    "Receiver refused the stream (${result.status.statusCode})")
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
                "stop" -> client.stop()
            }
            promise.resolve(true)
        } catch (e: Exception) { promise.reject("CAST", e.message, e) }
    }

    // ---------- EQ presets (global output mix, like the visualizer) ----------
    private var equalizer: Equalizer? = null
    private var bass: BassBoost? = null
    private var virtualizer: Virtualizer? = null

    @ReactMethod
    fun setEqPreset(preset: String, promise: Promise) {
        try {
            if (equalizer == null) {
                equalizer = Equalizer(0, 0)
                bass = BassBoost(0, 0)
                virtualizer = Virtualizer(0, 0)
            }
            val eq = equalizer!!
            val range = eq.bandLevelRange
            fun level(fraction: Double): Short =
                (range[0] + (range[1] - range[0]) * fraction).toInt().toShort()
            // fraction per band region: low, mid, high
            val (low, mid, high) = when (preset) {
                "bass" -> Triple(0.85, 0.45, 0.55)
                "vocal" -> Triple(0.35, 0.85, 0.6)
                "treble" -> Triple(0.4, 0.5, 0.9)
                "live" -> Triple(0.7, 0.55, 0.75)
                else -> Triple(0.5, 0.5, 0.5)
            }
            val bands = eq.numberOfBands.toInt()
            for (i in 0 until bands) {
                val freq = eq.getCenterFreq(i.toShort()) / 1000
                val f = when {
                    freq < 250 -> low
                    freq > 4000 -> high
                    else -> mid
                }
                eq.setBandLevel(i.toShort(), level(f))
            }
            eq.enabled = preset != "flat"
            bass?.setStrength(if (preset == "bass") 700 else 0)
            bass?.enabled = preset == "bass"
            virtualizer?.setStrength(if (preset == "live") 600 else 0)
            virtualizer?.enabled = preset == "live"
            promise.resolve(preset)
        } catch (e: Exception) { promise.reject("EQ", e.message, e) }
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

/** Tiny LAN HTTP server so a Cast receiver can stream the local file. */
object CastServer {
    private var server: ServerSocket? = null
    private var source: String = ""
    private var mime: String = "audio/mpeg"

    fun serve(context: Context, src: String, type: String): String? {
        source = src
        mime = if (type.isNotEmpty()) type else "audio/mpeg"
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
        val ip = lanIp() ?: return null
        return "http://$ip:${server!!.localPort}/track"
    }

    private fun lanIp(): String? {
        val interfaces = NetworkInterface.getNetworkInterfaces() ?: return null
        for (iface in interfaces) {
            if (!iface.isUp || iface.isLoopback) continue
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
                while (!line.isNullOrEmpty()) {
                    if (line.startsWith("Range:", true)) {
                        val match = Regex("bytes=(\\d+)-").find(line)
                        rangeStart = match?.groupValues?.get(1)?.toLongOrNull() ?: 0L
                    }
                    line = reader.readLine()
                }
                val opened = open(context)
                val out = socket.getOutputStream()
                if (opened == null) {
                    out.write("HTTP/1.1 404 Not Found\r\n\r\n".toByteArray())
                    socket.close(); return@thread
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
