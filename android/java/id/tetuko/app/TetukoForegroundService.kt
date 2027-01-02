package id.tetuko.app

import android.app.AlarmManager
import android.app.Notification
import android.app.NotificationManager
import android.app.PendingIntent
import android.app.Service
import android.content.Context
import android.content.Intent
import android.os.Build
import android.os.IBinder
import android.os.PowerManager
import android.os.SystemClock
import android.util.Log
import androidx.core.app.NotificationCompat
import org.json.JSONArray

/**
 * Menjaga jadwal presensi tetap berjalan, juga saat layar aplikasi ditutup atau ponsel baru menyala.
 * Mesinnya kode Rust yang sama dengan aplikasi; layanan ini hanya memberi detak dan menampilkan kabarnya.
 */
class TetukoForegroundService : Service() {
  companion object {
    private const val TAG = "TETUKO"
    private const val JEDA_DETAK_MS = 20_000L
    const val PREF = "tetuko_automasi"
    const val PREF_AKTIF = "scheduler_aktif"
    /** Dihentikan dari tombol notifikasi; halaman membacanya supaya tombolnya ikut mati. */
    const val PREF_DIHENTIKAN = "dihentikan_pengguna"
    const val EXTRA_PENGGUNA = "extra_pengguna"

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

    /** Mesin sedang berdetak di proses ini. */
    @Volatile var berdetak = false
      private set

    private const val JEDA_PENJAGA_MS = 15 * 60_000L

    private fun penjaga(ctx: Context): PendingIntent = PendingIntent.getBroadcast(
      ctx, 2,
      Intent(ctx, TetukoBootReceiver::class.java).setAction(TetukoBootReceiver.ACTION_JAGA),
      PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    )

    /** Alarm yang menghidupkan layanan lagi bila sistem ponsel membunuhnya. */
    fun pasangPenjaga(ctx: Context) {
      try {
        (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).setAndAllowWhileIdle(
          AlarmManager.ELAPSED_REALTIME_WAKEUP, SystemClock.elapsedRealtime() + JEDA_PENJAGA_MS, penjaga(ctx)
        )
      } catch (e: Exception) {
        Log.w(TAG, "Alarm penjaga gagal dipasang", e)
      }
    }

    private fun lepasPenjaga(ctx: Context) {
      (ctx.getSystemService(Context.ALARM_SERVICE) as AlarmManager).cancel(penjaga(ctx))
    }

    fun stop(ctx: Context) {
      val intent = Intent(ctx, TetukoForegroundService::class.java).apply { action = ACTION_STOP }
      ctx.startService(intent)
    }
  }

  private var wakeLock: PowerManager.WakeLock? = null
  @Volatile private var mesin: Thread? = null

  private external fun detak(folder: String): String
  private external fun matikan(folder: String)

  private fun mulaiMesin() {
    if (mesin != null) return
    mesin = Thread({
      try {
        System.loadLibrary("tetuko_lib")
        Log.i(TAG, "Mesin preset berjalan di layanan latar")
        berdetak = true
        while (mesin === Thread.currentThread()) {
          try {
            val kabar = JSONArray(detak(applicationInfo.dataDir))
            for (n in 0 until kabar.length()) {
              val satu = kabar.getJSONObject(n)
              TetukoNotificationHelper.showNotification(this, satu.getString("judul"), satu.getString("isi"))
            }
          } catch (e: Exception) {
            // Satu detak yang gagal tidak menghentikan jadwal.
            Log.w(TAG, "Satu detak preset gagal", e)
          }
          Thread.sleep(JEDA_DETAK_MS)
        }
      } catch (_: InterruptedException) {
      } catch (e: Throwable) {
        Log.e(TAG, "Mesin preset berhenti", e)
        berdetak = false
        mesin = null
      }
    }, "tetuko-preset").apply { start() }
  }

  /** Jadwal ikut dimatikan di mesin, supaya tidak berjalan lagi saat aplikasinya masih terbuka. */
  private fun matikanJadwal() {
    val folder = applicationInfo.dataDir
    Thread({
      try {
        System.loadLibrary("tetuko_lib")
        matikan(folder)
      } catch (e: Throwable) {
        Log.e(TAG, "Jadwal gagal dimatikan", e)
      }
    }, "tetuko-henti").start()
  }

  private fun hentikanMesin() {
    berdetak = false
    mesin?.interrupt()
    mesin = null
  }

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
    // Mesin preset dinyalakan lagi dari jadwal yang tersimpan, tanpa membuka aplikasi.
    when (intent?.action) {
      ACTION_STOP -> {
        val olehPengguna = intent.getBooleanExtra(EXTRA_PENGGUNA, false)
        getSharedPreferences(PREF, Context.MODE_PRIVATE).edit()
          .putBoolean(PREF_AKTIF, false)
          .putBoolean(PREF_DIHENTIKAN, olehPengguna)
          .apply()
        lepasPenjaga(this)
        hentikanMesin()
        if (olehPengguna) matikanJadwal()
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
        pasangPenjaga(this)
        mulaiMesin()
      }
    }
    return START_STICKY
  }

  override fun onDestroy() {
    hentikanMesin()
    releaseWakeLock()
    super.onDestroy()
  }

  private fun buildNotification(title: String, content: String): Notification {
    val stopIntent = Intent(this, TetukoForegroundService::class.java).apply {
      action = ACTION_STOP
      putExtra(EXTRA_PENGGUNA, true)
    }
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
