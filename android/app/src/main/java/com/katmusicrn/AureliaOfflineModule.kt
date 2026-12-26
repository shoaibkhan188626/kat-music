package com.katmusicrn

import android.content.ContentValues
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import android.media.MediaExtractor
import android.media.MediaFormat
import android.media.MediaMetadataRetriever
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import java.io.File
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.atomic.AtomicBoolean
import javax.net.ssl.HttpsURLConnection

// Foreground imports of user-supplied direct audio files only. No provider cookies,
// redirects, HTML parsing or stream extraction.
class AureliaOfflineModule(private val app: ReactApplicationContext) :
    ReactContextBaseJavaModule(app) {
    override fun getName() = "AureliaOffline"
    private val busy = AtomicBoolean(false)
    @Volatile private var cancelled = false
    @Volatile private var connection: HttpsURLConnection? = null
    private val limit = 256L * 1024 * 1024
    private val reserve = 32L * 1024 * 1024

    @ReactMethod
    fun cancel() {
        cancelled = true
        val pending = connection
        if (pending != null) Thread { runCatching { pending.disconnect() } }.start()
    }

    override fun invalidate() {
        cancel()
        super.invalidate()
    }

    private fun verify(file: File): String {
        val probe = MediaExtractor()
        try {
            probe.setDataSource(file.absolutePath)
            require(probe.trackCount == 1)
            val format = probe.getTrackFormat(0)
            val mime = format.getString(MediaFormat.KEY_MIME) ?: ""
            require(mime.startsWith("audio/"))
            require(format.containsKey(MediaFormat.KEY_DURATION) &&
                format.getLong(MediaFormat.KEY_DURATION) > 0)
        } finally { probe.release() }
        val retriever = MediaMetadataRetriever()
        try {
            retriever.setDataSource(file.absolutePath)
            return when (retriever.extractMetadata(MediaMetadataRetriever.METADATA_KEY_MIMETYPE)) {
                "audio/mpeg" -> "mp3"
                "audio/flac", "audio/x-flac" -> "flac"
                "audio/mp4", "video/mp4", "audio/x-m4a" -> "m4a"
                "audio/ogg", "application/ogg" -> "ogg"
                "audio/wav", "audio/x-wav" -> "wav"
                "audio/aac", "audio/aac-adts" -> "aac"
                else -> error("Unsupported container")
            }
        } finally { retriever.release() }
    }

    @ReactMethod
    fun exportFile(path: String, title: String, promise: Promise) {
        if (Build.VERSION.SDK_INT < 29) {
            promise.reject("UNSUPPORTED", "Public export requires Android 10 or newer.")
            return
        }
        if (!busy.compareAndSet(false, true)) {
            promise.reject("BUSY", "Another file operation is active.")
            return
        }
        Thread {
            val resolver = app.contentResolver
            try {
                val src = File(path).canonicalFile
                require(src.parentFile == File(app.filesDir, "offline-audio").canonicalFile &&
                    src.isFile && src.name.matches(Regex("[0-9a-f]{64}[.](mp3|flac|m4a|aac|ogg|wav)")))
                val name = title.filter { it.isLetterOrDigit() || it in " ._-()" }
                    .trim(' ', '.').take(90).ifEmpty { "Audio" }
                val mime = when (src.extension) {
                    "mp3" -> "audio/mpeg"
                    "m4a" -> "audio/mp4"
                    else -> "audio/" + src.extension
                }
                val values = ContentValues().apply {
                    put(MediaStore.MediaColumns.DISPLAY_NAME, "$name.${src.extension}")
                    put(MediaStore.MediaColumns.MIME_TYPE, mime)
                    put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/Aurelia/")
                    put(MediaStore.MediaColumns.IS_PENDING, 1)
                }
                val uri = requireNotNull(resolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values))
                try {
                    requireNotNull(resolver.openOutputStream(uri)).use { output ->
                        src.inputStream().use { input -> check(input.copyTo(output) == src.length()) }
                    }
                    values.clear()
                    values.put(MediaStore.MediaColumns.IS_PENDING, 0)
                    check(resolver.update(uri, values, null, null) == 1)
                } catch (e: Exception) {
                    runCatching { resolver.delete(uri, null, null) }
                    throw e
                }
                promise.resolve(uri.toString())
            } catch (_: Exception) {
                promise.reject("EXPORT_FAILED", "Export failed. Check the file and available storage.")
            } finally { busy.set(false) }
        }.start()
    }

    @ReactMethod
    fun download(raw: String, quality: String, promise: Promise) {
        if (!busy.compareAndSet(false, true)) {
            promise.reject("BUSY", "Another download is active.")
            return
        }
        cancelled = false
        Thread {
            val dir = File(app.filesDir, "offline-audio")
            val partial = File(dir, "incoming.part")
            var reason = "Use a direct HTTPS link to an authorised audio file."
            try {
                val url = URL(raw)
                val host = url.host.lowercase().trimEnd('.')
                require(url.protocol == "https" && host.isNotBlank() && url.userInfo == null)
                require(listOf("youtube.com", "youtu.be", "youtube-nocookie.com", "googlevideo.com")
                    .none { host == it || host.endsWith(".$it") })
                require(dir.isDirectory || dir.mkdirs())
                val http = url.openConnection() as HttpsURLConnection
                connection = http
                http.instanceFollowRedirects = false
                http.useCaches = false
                http.connectTimeout = 12000
                http.readTimeout = 20000
                http.setRequestProperty("Accept-Encoding", "identity")
                require(http.responseCode == 200)
                val size = http.getHeaderField("Content-Length")?.toLongOrNull() ?: -1L
                reason = "File exceeds 256 MB or there is not enough free storage."
                require(size <= limit && dir.usableSpace > reserve + maxOf(size, 0L))
                val hash = MessageDigest.getInstance("SHA-256")
                var count = 0L
                http.inputStream.use { input ->
                    partial.outputStream().use { output ->
                        val buffer = ByteArray(65536)
                        while (true) {
                            check(!cancelled)
                            val n = input.read(buffer)
                            if (n < 0) break
                            count += n
                            require(count <= limit && dir.usableSpace > reserve)
                            output.write(buffer, 0, n)
                            hash.update(buffer, 0, n)
                        }
                    }
                }
                reason = "The file is incomplete or unsupported. Use an audio-only file."
                require(count > 0 && (size < 0 || count == size))
                val extension = verify(partial)
                val id = hash.digest().joinToString("") { "%02x".format(it.toInt() and 255) }
                reason = "The supplied format does not match the selected quality."
                when (quality) {
                    "flac" -> require(extension == "flac")
                    "mp3320" -> require(extension == "mp3")
                    "aac64", "aac128", "aac256" -> require(extension in listOf("aac", "m4a"))
                    "original" -> Unit
                    else -> error("Unknown quality")
                }
                val target = File(dir, "$id.$extension")
                check(!cancelled)
                reason = "Could not save the audio file."
                if (!target.isFile || target.length() != count) require(partial.renameTo(target))
                promise.resolve(Arguments.createMap().apply {
                    putString("id", "offline-$id")
                    putString("path", target.absolutePath)
                    putDouble("size", count.toDouble())
                })
            } catch (e: Exception) {
                if (e is java.io.IOException) reason = "Transfer interrupted. Check the link or network and retry."
                promise.reject(if (cancelled) "CANCELLED" else "IMPORT_FAILED",
                    if (cancelled) "Download cancelled." else reason)
            } finally {
                runCatching { partial.delete() }
                runCatching { connection?.disconnect() }
                connection = null
                busy.set(false)
            }
        }.start()
    }
}
