package com.katmusicrn

import android.content.Intent
import android.net.Uri
import android.view.ViewGroup.LayoutParams.MATCH_PARENT
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import android.webkit.WebChromeClient
import com.facebook.react.bridge.Arguments
import com.facebook.react.uimanager.events.RCTEventEmitter
import android.widget.FrameLayout
import com.facebook.react.bridge.LifecycleEventListener
import com.facebook.react.uimanager.SimpleViewManager
import com.facebook.react.uimanager.ThemedReactContext
import com.facebook.react.uimanager.annotations.ReactProp

class AureliaYouTubeManager : SimpleViewManager<AureliaYouTubeView>() {
    override fun getName() = "AureliaYouTube"
    override fun createViewInstance(context: ThemedReactContext) = AureliaYouTubeView(context)

    override fun getExportedCustomDirectEventTypeConstants(): MutableMap<String, Any> =
        mutableMapOf("topAureliaState" to mapOf("registrationName" to "onAureliaState"))

    @ReactProp(name = "videoId")
    fun setVideoId(view: AureliaYouTubeView, id: String?) = view.showVideo(id)

    override fun onDropViewInstance(view: AureliaYouTubeView) {
        view.dispose()
        super.onDropViewInstance(view)
    }
}

// Only the official visible iframe owns YouTube playback. No JS bridge or media URL.
class AureliaYouTubeView(private val host: ThemedReactContext) :
    FrameLayout(host), LifecycleEventListener {
    private var player: WebView? = null
    private var videoId: String? = null
    private var foreground = true

    init { host.addLifecycleEventListener(this) }

    fun showVideo(id: String?) {
        if (videoId == id) return
        releasePlayer()
        videoId = id?.takeIf { it.matches(Regex("[A-Za-z0-9_-]{11}")) }
        mount()
    }

    private fun mount() {
        val id = videoId ?: return
        if (!foreground || !isAttachedToWindow || player != null) return
        val web = try { WebView(host) } catch (_: RuntimeException) {
            signal("unavailable", id)
            return
        }
        player = web
        web.settings.apply {
            javaScriptEnabled = true
            domStorageEnabled = true
            allowFileAccess = false
            allowContentAccess = false
            mediaPlaybackRequiresUserGesture = true
        }
        // The fixed parent document emits only discrete state changes.
        // No Java objects are exposed to the online page.
        web.webChromeClient = object : WebChromeClient() {
            override fun onReceivedTitle(view: WebView, title: String?) {
                if (view !== player || !foreground) return
                when (title) {
                    "aurelia-playing" -> signal("playing", id)
                    "aurelia-error" -> signal("unavailable", id)
                }
            }
        }
        web.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest): Boolean {
                if (!request.isForMainFrame) return false
                val uri: Uri = request.url
                if (request.hasGesture() && uri.scheme == "https") {
                    runCatching { host.startActivity(Intent(Intent.ACTION_VIEW, uri)
                        .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)) }
                }
                return true
            }
        }
        addView(web, LayoutParams(MATCH_PARENT, MATCH_PARENT))
        val origin = "https://${host.packageName}/"
        val html = """
            <!doctype html><meta name="viewport" content="width=device-width,initial-scale=1">
            <style>body{margin:0;background:black}iframe{display:block;width:100vw;height:100vh;border:0}</style>
            <div id="player"></div>
            <script>
              function onYouTubeIframeAPIReady() {
                new YT.Player("player", {
                  videoId: "$id", width:"100%", height:"100%",
                  playerVars:{origin:"https://${host.packageName}",playsinline:1,controls:1},
                  events:{
                    onStateChange:function(e){if(e.data===1)document.title="aurelia-playing";},
                    onError:function(){document.title="aurelia-error";}
                  }
                });
              }
            </script>
            <script src="https://www.youtube.com/iframe_api"></script>
        """.trimIndent()
        web.loadDataWithBaseURL(origin, html, "text/html", "UTF-8", null)
    }

    @Suppress("DEPRECATION")
    private fun signal(state: String, video: String) {
        val payload = Arguments.createMap().apply {
            putString("state", state)
            putString("videoId", video)
        }
        host.getJSModule(RCTEventEmitter::class.java)
            .receiveEvent(this.id, "topAureliaState", payload)
    }

    private fun releasePlayer() {
        val web = player ?: return
        player = null
        removeView(web)
        web.stopLoading()
        web.destroy()
    }

    override fun onAttachedToWindow() { super.onAttachedToWindow(); mount() }
    override fun onDetachedFromWindow() { releasePlayer(); super.onDetachedFromWindow() }
    override fun onHostPause() { foreground = false; releasePlayer() }
    override fun onHostResume() { foreground = true; mount() }
    override fun onHostDestroy() = dispose()
    fun dispose() {
        foreground = false
        host.removeLifecycleEventListener(this)
        releasePlayer()
    }
}
