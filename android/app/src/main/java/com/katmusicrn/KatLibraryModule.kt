package com.katmusicrn

import android.content.ContentUris
import android.net.Uri
import android.provider.MediaStore
import com.facebook.react.bridge.Arguments
import com.facebook.react.bridge.Promise
import com.facebook.react.bridge.ReactApplicationContext
import com.facebook.react.bridge.ReactContextBaseJavaModule
import com.facebook.react.bridge.ReactMethod
import com.facebook.react.bridge.WritableArray

class KatLibraryModule(reactContext: ReactApplicationContext) :
    ReactContextBaseJavaModule(reactContext) {

  override fun getName(): String = "KatLibrary"

  @ReactMethod
  fun scan(promise: Promise) {
    Thread {
      try {
        val result: WritableArray = Arguments.createArray()
        val collection = MediaStore.Audio.Media.EXTERNAL_CONTENT_URI
        val projection = arrayOf(
            MediaStore.Audio.Media._ID,
            MediaStore.Audio.Media.TITLE,
            MediaStore.Audio.Media.ARTIST,
            MediaStore.Audio.Media.ALBUM,
            MediaStore.Audio.Media.ALBUM_ID,
            MediaStore.Audio.Media.DURATION,
            MediaStore.Audio.Media.DATA,
            MediaStore.Audio.Media.SIZE,
            MediaStore.Audio.Media.DATE_ADDED,
            MediaStore.Audio.Media.MIME_TYPE,
            MediaStore.Audio.Media.YEAR,
            MediaStore.Audio.Media.TRACK
        )
        val selection = "${MediaStore.Audio.Media.IS_MUSIC} != 0 AND ${MediaStore.Audio.Media.DURATION} > 1000"
        reactApplicationContext.contentResolver.query(
            collection, projection, selection, null,
            "${MediaStore.Audio.Media.TITLE} COLLATE NOCASE ASC"
        )?.use { cursor ->
          val idCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media._ID)
          val titleCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TITLE)
          val artistCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ARTIST)
          val albumCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM)
          val albumIdCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.ALBUM_ID)
          val durCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DURATION)
          val dataCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATA)
          val sizeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.SIZE)
          val addedCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.DATE_ADDED)
          val mimeCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.MIME_TYPE)
          val yearCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.YEAR)
          val trackCol = cursor.getColumnIndexOrThrow(MediaStore.Audio.Media.TRACK)
          while (cursor.moveToNext()) {
            val id = cursor.getLong(idCol)
            val albumId = cursor.getLong(albumIdCol)
            val uri = ContentUris.withAppendedId(collection, id)
            val artwork = Uri.parse("content://media/external/audio/albumart/$albumId")
            val map = Arguments.createMap()
            map.putString("id", id.toString())
            map.putString("title", cursor.getString(titleCol) ?: "Unknown title")
            map.putString("artist", cursor.getString(artistCol) ?: "Unknown artist")
            map.putString("album", cursor.getString(albumCol) ?: "Unknown album")
            map.putDouble("duration", cursor.getLong(durCol) / 1000.0)
            map.putString("url", uri.toString())
            if (albumId > 0) { map.putString("artwork", artwork.toString()) } else { map.putNull("artwork") }
            map.putString("path", cursor.getString(dataCol) ?: "")
            map.putDouble("size", cursor.getLong(sizeCol).toDouble())
            map.putDouble("dateAdded", cursor.getLong(addedCol).toDouble())
            map.putString("mime", cursor.getString(mimeCol) ?: "")
            map.putInt("year", cursor.getInt(yearCol))
            map.putInt("trackNo", cursor.getInt(trackCol))
            result.pushMap(map)
          }
        }
        promise.resolve(result)
      } catch (e: Exception) {
        promise.reject("SCAN_FAILED", e.message, e)
      }
    }.start()
  }

    @com.facebook.react.bridge.ReactMethod
    fun readAudioMetadata(
        path: String,
        promise: com.facebook.react.bridge.Promise
    ) {
        Thread {
            val retriever = android.media.MediaMetadataRetriever()

            try {
                val file = java.io.File(path)

                if (!file.isFile) {
                    throw java.io.FileNotFoundException(path)
                }

                retriever.setDataSource(file.absolutePath)

                val result = com.facebook.react.bridge.Arguments.createMap()

                fun putMetadata(name: String, key: Int) {
                    val value = retriever.extractMetadata(key)?.trim()

                    if (!value.isNullOrEmpty()) {
                        result.putString(name, value)
                    }
                }

                putMetadata(
                    "title",
                    android.media.MediaMetadataRetriever.METADATA_KEY_TITLE
                )

                putMetadata(
                    "artist",
                    android.media.MediaMetadataRetriever.METADATA_KEY_ARTIST
                )

                putMetadata(
                    "album",
                    android.media.MediaMetadataRetriever.METADATA_KEY_ALBUM
                )

                putMetadata(
                    "mime",
                    android.media.MediaMetadataRetriever.METADATA_KEY_MIMETYPE
                )

                val duration = retriever.extractMetadata(
                    android.media.MediaMetadataRetriever.METADATA_KEY_DURATION
                )?.toLongOrNull()

                if (duration != null && duration > 0) {
                    result.putDouble("duration", duration / 1000.0)
                }

                result.putDouble("size", file.length().toDouble())

                try {
                    val embedded = retriever.embeddedPicture

                    if (embedded != null && embedded.size <= 20 * 1024 * 1024) {
                        val options = android.graphics.BitmapFactory.Options()
                        options.inJustDecodeBounds = true

                        android.graphics.BitmapFactory.decodeByteArray(
                            embedded, 0, embedded.size, options
                        )

                        if (options.outWidth > 0 && options.outHeight > 0) {
                            var sample = 1

                            while (
                                options.outWidth / sample > 1024 ||
                                options.outHeight / sample > 1024
                            ) {
                                sample *= 2
                            }

                            options.inSampleSize = sample
                            options.inJustDecodeBounds = false

                            val bitmap = android.graphics.BitmapFactory.decodeByteArray(
                                embedded, 0, embedded.size, options
                            )

                            if (bitmap != null) {
                                try {
                                    val context = reactApplicationContext

                                    val directory = java.io.File(
                                        context.filesDir,
                                        "aurelia-artwork"
                                    )

                                    directory.mkdirs()

                                    val identity = file.absolutePath +
                                        ":" + file.length() +
                                        ":" + file.lastModified()

                                    val digest = java.security.MessageDigest
                                        .getInstance("SHA-256")
                                        .digest(identity.toByteArray(Charsets.UTF_8))
                                        .joinToString("") {
                                            "%02x".format(it.toInt() and 0xff)
                                        }

                                    val artwork = java.io.File(
                                        directory,
                                        "$digest.jpg"
                                    )

                                    val temporary = java.io.File(
                                        directory,
                                        "$digest.tmp"
                                    )

                                    try {
                                        val saved = java.io.FileOutputStream(
                                            temporary
                                        ).use { stream ->
                                            bitmap.compress(
                                                android.graphics.Bitmap.CompressFormat.JPEG,
                                                90,
                                                stream
                                            )
                                        }

                                        if (saved && temporary.renameTo(artwork)) {
                                            result.putString(
                                                "artwork",
                                                android.net.Uri.fromFile(artwork).toString()
                                            )
                                        } else if (artwork.isFile) {
                                            result.putString(
                                                "artwork",
                                                android.net.Uri.fromFile(artwork).toString()
                                            )
                                        }
                                    } finally {
                                        temporary.delete()
                                    }
                                } finally {
                                    bitmap.recycle()
                                }
                            }
                        }
                    }
                } catch (error: Exception) {
                    android.util.Log.w(
                        "Aurelia",
                        "Embedded artwork extraction failed",
                        error
                    )
                }

                promise.resolve(result)
            } catch (error: Exception) {
                promise.reject("AUDIO_METADATA_FAILED", error)
            } finally {
                try {
                    retriever.release()
                } catch (_: Exception) {
                }
            }
        }.start()
    }
}
