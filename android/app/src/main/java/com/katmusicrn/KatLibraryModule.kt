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
}
