package id.tetuko.app

import android.content.Intent
import android.content.res.Configuration
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.os.SystemClock
import android.util.Base64
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebView
import androidx.activity.OnBackPressedCallback
import androidx.activity.SystemBarStyle
import androidx.activity.enableEdgeToEdge
import androidx.core.content.FileProvider
import androidx.core.splashscreen.SplashScreen.Companion.installSplashScreen
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import java.io.File

class MainActivity : TauriActivity() {

  inner class TetukoBridge {
    @JavascriptInterface
    fun setTheme(dark: Boolean) {
      mainHandler.post {
        appThemeIsDark = dark
        applySystemBarTheme()
      }
    }

    /** Halaman dengan kepala gelap (login) butuh ikon status bar terang walaupun temanya terang. */
    @JavascriptInterface
    fun setDarkHeader(dark: Boolean) {
      mainHandler.post {
        darkHeader = dark
        applySystemBarTheme()
      }
    }

    /** Jarak aman layar dalam dp (sama dengan px CSS). */
    @JavascriptInterface
    fun getInsets(): String = insets

    @JavascriptInterface
    fun hideSplash() { pageReady = true }

    @JavascriptInterface
    fun vibrate(durationMs: Int) {
      val vibrator = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S) {
        (getSystemService(android.content.Context.VIBRATOR_MANAGER_SERVICE) as android.os.VibratorManager).defaultVibrator
      } else {
        @Suppress("DEPRECATION") (getSystemService(android.content.Context.VIBRATOR_SERVICE) as android.os.Vibrator)
      }
      val length = durationMs.coerceIn(1, 500).toLong()
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
        vibrator.vibrate(android.os.VibrationEffect.createOneShot(length, android.os.VibrationEffect.DEFAULT_AMPLITUDE))
      } else {
        @Suppress("DEPRECATION") vibrator.vibrate(length)
      }
    }

    /**
     * Membuka pemasang untuk APK yang sudah diunduh dan diperiksa.
     * Hasil: "ok", "izin" (pengguna diarahkan ke izin pasang aplikasi, lalu dilanjutkan otomatis), atau pesan kesalahan.
     */
    @JavascriptInterface
    fun installUpdate(path: String?): String {
      val apk = File(path ?: return "Berkas pembaruan tidak ada.").canonicalFile
      val folder = File(cacheDir, "updates").canonicalFile
      if (apk.parentFile != folder || apk.extension != "apk" || !apk.exists()) return "Berkas pembaruan tidak ditemukan."
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && !packageManager.canRequestPackageInstalls()) {
        pendingApk = apk
        mainHandler.post {
          startActivity(Intent(android.provider.Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES, android.net.Uri.parse("package:$packageName")))
        }
        return "izin"
      }
      mainHandler.post { openInstaller(apk) }
      return "ok"
    }

    @JavascriptInterface
    fun startForegroundService(title: String?, content: String?) {
      mainHandler.post {
        try {
          TetukoForegroundService.start(this@MainActivity, title, content)
          getSharedPreferences("tetuko_automasi", android.content.Context.MODE_PRIVATE)
            .edit().putBoolean("scheduler_aktif", true).apply()
        } catch (e: Exception) { e.printStackTrace() }
      }
    }

    @JavascriptInterface
    fun stopForegroundService() {
      mainHandler.post {
        try {
          TetukoForegroundService.stop(this@MainActivity)
          getSharedPreferences("tetuko_automasi", android.content.Context.MODE_PRIVATE)
            .edit().putBoolean("scheduler_aktif", false).apply()
        } catch (e: Exception) { e.printStackTrace() }
      }
    }

    /** True satu kali bila jadwal dihentikan lewat tombol di notifikasi. */
    @JavascriptInterface
    fun ambilPenghentian(): Boolean {
      val prefs = getSharedPreferences(TetukoForegroundService.PREF, android.content.Context.MODE_PRIVATE)
      val berhenti = prefs.getBoolean(TetukoForegroundService.PREF_DIHENTIKAN, false)
      if (berhenti) prefs.edit().remove(TetukoForegroundService.PREF_DIHENTIKAN).apply()
      return berhenti
    }

    @JavascriptInterface
    fun requestNotificationPermission() {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.TIRAMISU &&
          checkSelfPermission(android.Manifest.permission.POST_NOTIFICATIONS) != android.content.pm.PackageManager.PERMISSION_GRANTED) {
        mainHandler.post { requestPermissions(arrayOf(android.Manifest.permission.POST_NOTIFICATIONS), 9913) }
      }
    }

    @JavascriptInterface
    fun requestBatteryOptimizationExemption() {
      mainHandler.post {
        try {
          if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            val pm = getSystemService(android.content.Context.POWER_SERVICE) as? android.os.PowerManager
            if (pm != null && !pm.isIgnoringBatteryOptimizations(packageName)) {
              val intent = android.content.Intent(android.provider.Settings.ACTION_REQUEST_IGNORE_BATTERY_OPTIMIZATIONS).apply {
                data = android.net.Uri.parse("package:$packageName")
              }
              startActivity(intent)
            }
          }
        } catch (e: Exception) { e.printStackTrace() }
      }
    }

    @JavascriptInterface
    fun isIgnoringBatteryOptimizations(): Boolean {
      if (Build.VERSION.SDK_INT < Build.VERSION_CODES.M) return true
      val pm = getSystemService(android.content.Context.POWER_SERVICE) as? android.os.PowerManager
      return pm?.isIgnoringBatteryOptimizations(packageName) == true
    }

    @JavascriptInterface
    fun showNotification(title: String, message: String): Boolean {
      mainHandler.post {
        try { TetukoNotificationHelper.showNotification(this@MainActivity, title, message) } catch (e: Exception) { e.printStackTrace() }
      }
      return true
    }

    @JavascriptInterface
    fun saveReportBase64(base64: String?, filename: String?, mime: String?): Boolean {
      if (base64.isNullOrBlank()) return false
      val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (e: Exception) { return false }
      val safeName = safeReportName(filename)
      val mimeType = mime ?: "application/octet-stream"
      return writeBytesToDownloads(bytes, safeName, mimeType)
    }

    @JavascriptInterface
    fun openReportBase64(base64: String?, filename: String?, mime: String?) {
      if (base64.isNullOrBlank()) return
      val bytes = try { Base64.decode(base64, Base64.DEFAULT) } catch (e: Exception) { return }
      val safeName = safeReportName(filename)
      val mimeType = mime ?: "application/octet-stream"
      mainHandler.post {
        try {
          val dir = File(cacheDir, "laporan")
          if (!dir.exists()) dir.mkdirs()
          val file = File(dir, safeName)
          file.writeBytes(bytes)
          val uri = FileProvider.getUriForFile(this@MainActivity, "$packageName.fileprovider", file)
          val viewIntent = Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, mimeType)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
          }
          startActivity(viewIntent)
        } catch (e: Exception) {
          e.printStackTrace()
          // Tidak ada aplikasi pembuka (mis. CSV tanpa handler): simpan ke Unduhan.
          writeBytesToDownloads(bytes, safeName, mimeType)
        }
      }
    }
  }

  private fun openInstaller(apk: File) {
    val uri = FileProvider.getUriForFile(this, "$packageName.fileprovider", apk)
    startActivity(Intent(Intent.ACTION_VIEW).apply {
      setDataAndType(uri, "application/vnd.android.package-archive")
      addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION or Intent.FLAG_ACTIVITY_NEW_TASK)
    })
  }

  private fun safeReportName(filename: String?): String {
    val base = (filename ?: "laporan.pdf").replace(Regex("[^A-Za-z0-9._-]"), "_")
    return if (base.isBlank() || base == "." || base == "..") "laporan.pdf" else base
  }

  private fun writeBytesToDownloads(bytes: ByteArray, safeName: String, mimeType: String): Boolean {
    return try {
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) {
        val isImage = mimeType.startsWith("image/")
        val collection = if (isImage) android.provider.MediaStore.Images.Media.EXTERNAL_CONTENT_URI
          else android.provider.MediaStore.Downloads.EXTERNAL_CONTENT_URI
        val savedLabel = if (isImage) "Galeri" else "folder Unduhan"
        val values = android.content.ContentValues().apply {
          put(android.provider.MediaStore.MediaColumns.DISPLAY_NAME, safeName)
          put(android.provider.MediaStore.MediaColumns.MIME_TYPE, mimeType)
          put(android.provider.MediaStore.MediaColumns.IS_PENDING, 1)
        }
        val uri = contentResolver.insert(collection, values) ?: throw java.io.IOException("Penyimpanan menolak berkas.")
        val output = contentResolver.openOutputStream(uri) ?: throw java.io.IOException("Berkas tidak bisa ditulis.")
        output.use { it.write(bytes) }
        val done = android.content.ContentValues().apply {
          put(android.provider.MediaStore.MediaColumns.IS_PENDING, 0)
        }
        contentResolver.update(uri, done, null, null)
        TetukoNotificationHelper.showNotification(this, "Berkas tersimpan", safeName + " tersimpan di " + savedLabel + ".")
      } else {
        val dir = android.os.Environment.getExternalStoragePublicDirectory(android.os.Environment.DIRECTORY_DOWNLOADS)
        if (!dir.exists()) dir.mkdirs()
        val file = File(dir, safeName)
        file.writeBytes(bytes)
        android.media.MediaScannerConnection.scanFile(this, arrayOf(file.absolutePath), arrayOf(mimeType), null)
        TetukoNotificationHelper.showNotification(this, "Berkas tersimpan", safeName + " tersimpan di folder Unduhan.")
      }
      true
    } catch (e: Exception) {
      e.printStackTrace()
      false
    }
  }

  private val mainHandler = Handler(Looper.getMainLooper())
  private var webView: WebView? = null
  private var pendingApk: File? = null
  private var appThemeIsDark = false
  private var darkHeader = false

  @Volatile private var pageReady = false
  @Volatile private var insets = """{"top":0,"bottom":0,"left":0,"right":0}"""

  override fun onCreate(savedInstanceState: Bundle?) {
    // Splash sistem ditahan sampai logo di halaman tergambar, dengan batas waktu agar pesan kesalahan tetap terlihat.
    val splash = installSplashScreen()
    val limit = SystemClock.uptimeMillis() + SPLASH_LIMIT_MS
    splash.setKeepOnScreenCondition { !pageReady && SystemClock.uptimeMillis() < limit }
    // WebView baru bisa menggambar setelah splash melepas layar. Splash tetap menutupinya sampai
    // gambar pertama halaman jadi, lalu memudar di atas logo yang sama, sehingga tidak ada layar kosong.
    splash.setOnExitAnimationListener { provider ->
      var lepas = false
      val pudar = Runnable {
        if (lepas) return@Runnable
        lepas = true
        webView?.evaluateJavascript("window.__tetukoTampil&&window.__tetukoTampil()", null)
        provider.view.animate().alpha(0f).setDuration(220).withEndAction { provider.remove() }.start()
      }
      mainHandler.postDelayed(pudar, SPLASH_WAIT_PAGE_MS)
      val page = webView
      if (page == null) {
        pudar.run()
      } else {
        page.postVisualStateCallback(0, object : WebView.VisualStateCallback() {
          // Siap digambar di frame berikutnya; dua frame memastikan hasilnya sudah ada di layar.
          override fun onComplete(requestId: Long) {
            page.invalidate()
            page.postOnAnimation { page.postOnAnimation(pudar) }
          }
        })
      }
    }
    val transparent = SystemBarStyle.auto(Color.TRANSPARENT, Color.TRANSPARENT)
    enableEdgeToEdge(transparent, transparent)
    super.onCreate(savedInstanceState)
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.Q) window.isNavigationBarContrastEnforced = false

    appThemeIsDark = (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    applySystemBarTheme()
    watchInsets(findViewById(android.R.id.content))
    onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
      override fun handleOnBackPressed() = goBack()
    })
  }

  // Dipanggil sebelum halaman dimuat, jadi window.AndroidTetuko selalu siap saat aplikasi mulai.
  override fun onWebViewCreate(webView: WebView) {
    super.onWebViewCreate(webView)
    this.webView = webView
    webView.overScrollMode = View.OVER_SCROLL_NEVER
    webView.setBackgroundColor(Color.TRANSPARENT)
    // Ukuran huruf sistem yang sangat besar merusak tata letak; zoom teks dibatasi.
    webView.settings.textZoom = webView.settings.textZoom.coerceAtMost(115)
    webView.settings.mediaPlaybackRequiresUserGesture = false
    android.webkit.CookieManager.getInstance().apply {
      setAcceptCookie(true)
      setAcceptThirdPartyCookies(webView, true)
    }
    webView.addJavascriptInterface(TetukoBridge(), "AndroidTetuko")
  }

  override fun onResume() {
    super.onResume()
    // Kembali dari layar izin: lanjutkan pemasangan yang tertunda.
    val apk = pendingApk ?: return
    pendingApk = null
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O && packageManager.canRequestPackageInstalls()) openInstaller(apk)
  }

  override fun onConfigurationChanged(newConfig: Configuration) {
    super.onConfigurationChanged(newConfig)
    val dark = (newConfig.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    webView?.evaluateJavascript("window.dispatchEvent(new CustomEvent('tetuko-system-theme',{detail:$dark}))", null)
  }

  override fun onDestroy() {
    webView = null
    super.onDestroy()
  }

  /** Halaman digambar di belakang status bar dan navbar; keyboard mengecilkan halaman, bukan menutupinya. */
  private fun watchInsets(root: View) = ViewCompat.setOnApplyWindowInsetsListener(root) { view, all ->
    val bars = all.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
    val keyboard = all.getInsets(WindowInsetsCompat.Type.ime()).bottom
    view.setPadding(0, 0, 0, keyboard)
    val density = resources.displayMetrics.density
    fun dp(px: Int) = Math.round(px / density)
    insets = JSONObject()
      .put("top", dp(bars.top)).put("bottom", if (keyboard > 0) 0 else dp(bars.bottom))
      .put("left", dp(bars.left)).put("right", dp(bars.right)).toString()
    webView?.evaluateJavascript("window.__tetukoInsets&&window.__tetukoInsets($insets)", null)
    WindowInsetsCompat.CONSUMED
  }

  /** Halaman memutuskan apa yang ditutup. Bila tidak ada, aplikasi turun ke latar tanpa menghentikan jadwal otomatis. */
  private fun goBack() {
    val page = webView ?: return finish()
    page.evaluateJavascript("!!(window.__tetukoBack&&window.__tetukoBack())") { handled ->
      if (handled != "true") moveTaskToBack(true)
    }
  }

  private fun applySystemBarTheme() {
    // Warna ini terlihat sesaat ketika keyboard dibuka atau layar diputar.
    window.decorView.setBackgroundColor(Color.parseColor(if (appThemeIsDark) "#0B1424" else "#F6FAFF"))
    WindowCompat.getInsetsController(window, window.decorView).apply {
      isAppearanceLightStatusBars = !appThemeIsDark && !darkHeader
      isAppearanceLightNavigationBars = !appThemeIsDark
    }
  }

  private companion object {
    const val SPLASH_LIMIT_MS = 6_000L
    const val SPLASH_WAIT_PAGE_MS = 2_500L
  }
}
