package id.tetuko.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.Context
import android.content.Intent
import android.graphics.BitmapFactory
import android.os.Build
import androidx.core.app.NotificationCompat
import java.util.concurrent.atomic.AtomicInteger

/** Semua notifikasi TETUKO dibuat di sini supaya ikon, warna, dan perilaku ketuknya sama. */
object TetukoNotificationHelper {
  private const val CHANNEL_ID = "tetuko_kabar"
  private val nextId = AtomicInteger(3000)

  fun createChannel(ctx: Context, id: String, name: String, importance: Int) {
    if (Build.VERSION.SDK_INT < Build.VERSION_CODES.O) return
    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    val channel = NotificationChannel(id, name, importance)
    channel.setShowBadge(importance > NotificationManager.IMPORTANCE_LOW)
    manager.createNotificationChannel(channel)
  }

  fun builder(ctx: Context, channelId: String, title: String, message: String): NotificationCompat.Builder {
    val open = Intent(ctx, MainActivity::class.java)
      .addFlags(Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
    val flags = PendingIntent.FLAG_UPDATE_CURRENT or PendingIntent.FLAG_IMMUTABLE
    return NotificationCompat.Builder(ctx, channelId)
      .setContentTitle(title)
      .setContentText(message)
      .setStyle(NotificationCompat.BigTextStyle().bigText(message))
      .setSmallIcon(R.drawable.ic_tetuko_notif)
      .setLargeIcon(BitmapFactory.decodeResource(ctx.resources, R.drawable.tetuko_logo_besar))
      .setColor(0xFF2354B8.toInt())
      .setContentIntent(PendingIntent.getActivity(ctx, 0, open, flags))
  }

  /** Kabar hasil presensi: muncul di atas layar dan berbunyi. */
  fun showNotification(ctx: Context, title: String, message: String) {
    createChannel(ctx, CHANNEL_ID, "Hasil presensi dan berkas", NotificationManager.IMPORTANCE_HIGH)
    val manager = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    manager.notify(
      nextId.getAndIncrement(),
      builder(ctx, CHANNEL_ID, title, message)
        .setAutoCancel(true)
        .setPriority(NotificationCompat.PRIORITY_HIGH)
        .build()
    )
  }
}
