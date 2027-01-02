package id.tetuko.app

import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import androidx.core.app.NotificationCompat

class TetukoForegroundService : Service() {
  companion object {
    const val CHANNEL_ID = "tetuko_automation"
    const val NOTIF_ID = 2101
    const val ACTION_START = "id.tetuko.app.action.START_AUTOMATION"
    const val ACTION_STOP = "id.tetuko.app.action.STOP_AUTOMATION"
    const val EXTRA_TITLE = "extra_title"
    const val EXTRA_CONTENT = "extra_content"

    fun start(ctx: Context, title: String? = null, content: String? = null) {
      val intent = Intent(ctx, TetukoForegroundService::class.java).apply {
        action = ACTION_START
        putExtra(EXTRA_TITLE, title ?: "Otomatisasi aktif")
        putExtra(EXTRA_CONTENT, content ?: "Presensi terjadwal berjalan di latar belakang.")
      }
      if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) ctx.startForegroundService(intent) else ctx.startService(intent)
    }

    fun stop(ctx: Context) {
      val intent = Intent(ctx, TetukoForegroundService::class.java).apply { action = ACTION_STOP }
      ctx.startService(intent)
    }
  }

  private var wakeLock: PowerManager.WakeLock? = null

  override fun onBind(intent: Intent?): IBinder? = null

  override fun onCreate() {
    super.onCreate()
    TetukoNotificationHelper.createChannel(
      this, CHANNEL_ID, "Otomatisasi presensi", NotificationManager.IMPORTANCE_LOW
    )
    acquireWakeLock()
  }

  override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
    // START_STICKY meminta Android membuat ulang service setelah proses dibunuh.
    // Eksekusi native Rust tetap berjalan ketika proses Tauri/WebView tersedia.
    when (intent?.action) {
      ACTION_STOP -> {
        try {
          val prefs = getSharedPreferences("tetuko_automasi", Context.MODE_PRIVATE)
          prefs.edit().putBoolean("scheduler_aktif", false).apply()
        } catch (_: Exception) {}
        releaseWakeLock()
        stopForeground(true)
        stopSelf()
        return START_NOT_STICKY
      }
      else -> {
        val title = intent?.getStringExtra(EXTRA_TITLE) ?: "Otomatisasi aktif"
        val content = intent?.getStringExtra(EXTRA_CONTENT) ?: "Presensi terjadwal berjalan di latar belakang."
        startForeground(NOTIF_ID, buildNotification(title, content))
        acquireWakeLock()
      }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    releaseWakeLock()
    super.onDestroy()
  }

  private fun buildNotification(title: String, content: String): Notification {
    val stopIntent = Intent(this, TetukoForegroundService::class.java).apply { action = ACTION_STOP }
    val stop = PendingIntent.getService(
      this, 1, stopIntent, PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )
    return TetukoNotificationHelper.builder(this, CHANNEL_ID, title, content)
      .setOngoing(true)
      .setOnlyAlertOnce(true)
      .addAction(0, "Hentikan", stop)
      .setCategory(NotificationCompat.CATEGORY_SERVICE)
      .setPriority(NotificationCompat.PRIORITY_LOW)
      .build()
  }

  private fun acquireWakeLock() {
    try {
      if (wakeLock?.isHeld == true) return
      val pm = getSystemService(Context.POWER_SERVICE) as PowerManager
      wakeLock = pm.newWakeLock(PowerManager.PARTIAL_WAKE_LOCK, "tetuko:automation").apply {
        setReferenceCounted(false)
        acquire()
      }
    } catch (_: Exception) {}
  }

  private fun releaseWakeLock() {
    try { if (wakeLock?.isHeld == true) wakeLock?.release() } catch (_: Exception) {}
    wakeLock = null
  }
}
