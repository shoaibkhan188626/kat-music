package com.katmusicrn

import android.app.PendingIntent
import android.appwidget.AppWidgetManager
import android.appwidget.AppWidgetProvider
import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.media.AudioManager
import android.net.Uri
import android.view.KeyEvent
import android.widget.RemoteViews

class KatWidgetProvider : AppWidgetProvider() {
    override fun onUpdate(context: Context, manager: AppWidgetManager, ids: IntArray) {
        ids.forEach { updateOne(context, manager, it) }
    }

    override fun onReceive(context: Context, intent: Intent) {
        super.onReceive(context, intent)
        val key = when (intent.action) {
            ACTION_PREV -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            ACTION_NEXT -> KeyEvent.KEYCODE_MEDIA_NEXT
            ACTION_PLAY -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            else -> return
        }
        val audio = context.getSystemService(Context.AUDIO_SERVICE) as AudioManager
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_DOWN, key))
        audio.dispatchMediaKeyEvent(KeyEvent(KeyEvent.ACTION_UP, key))
    }

    companion object {
        const val ACTION_PREV = "com.kat.music.rn.WIDGET_PREV"
        const val ACTION_PLAY = "com.kat.music.rn.WIDGET_PLAY"
        const val ACTION_NEXT = "com.kat.music.rn.WIDGET_NEXT"
        const val PREFS = "kat_widget"

        fun refresh(context: Context) {
            val manager = AppWidgetManager.getInstance(context)
            val ids = manager.getAppWidgetIds(
                ComponentName(context, KatWidgetProvider::class.java))
            ids.forEach { updateOne(context, manager, it) }
        }

        private fun pending(context: Context, action: String, code: Int): PendingIntent {
            val intent = Intent(context, KatWidgetProvider::class.java).setAction(action)
            return PendingIntent.getBroadcast(
                context, code, intent,
                PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE)
        }

        private fun updateOne(context: Context, manager: AppWidgetManager, id: Int) {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            val views = RemoteViews(context.packageName, R.layout.widget_kat_music)
            views.setTextViewText(R.id.widget_title,
                prefs.getString("title", "Kat Music") ?: "Kat Music")
            views.setTextViewText(R.id.widget_artist,
                prefs.getString("artist", "Tap to open") ?: "Tap to open")
            val playing = prefs.getBoolean("playing", false)
            views.setImageViewResource(R.id.widget_play,
                if (playing) android.R.drawable.ic_media_pause
                else android.R.drawable.ic_media_play)
            val art = prefs.getString("artwork", null)
            var shown = false
            if (!art.isNullOrEmpty()) {
                try {
                    context.contentResolver.openInputStream(Uri.parse(art))?.use { input ->
                        val bitmap = BitmapFactory.decodeStream(input)
                        if (bitmap != null) {
                            views.setImageViewBitmap(R.id.widget_art, bitmap)
                            shown = true
                        }
                    }
                } catch (_: Exception) {}
            }
            if (!shown) views.setImageViewResource(R.id.widget_art, R.mipmap.ic_launcher)
            views.setOnClickPendingIntent(R.id.widget_prev, pending(context, ACTION_PREV, 1))
            views.setOnClickPendingIntent(R.id.widget_play, pending(context, ACTION_PLAY, 2))
            views.setOnClickPendingIntent(R.id.widget_next, pending(context, ACTION_NEXT, 3))
            val open = Intent(context, MainActivity::class.java)
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            views.setOnClickPendingIntent(R.id.widget_root,
                PendingIntent.getActivity(context, 4, open,
                    PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE))
            manager.updateAppWidget(id, views)
        }
    }
}
