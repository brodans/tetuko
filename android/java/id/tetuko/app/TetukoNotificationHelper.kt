package id.tetuko.app

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.os.Build
import androidx.core.app.NotificationCompat

object TetukoNotificationHelper {
  private const val CHANNEL_ID = "tetuko_general"
  private var notifId = 3000

  fun showNotification(ctx: Context, title: String, message: String) {
    val nm = ctx.getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
      val ch = NotificationChannel(CHANNEL_ID, "TETUKO Notifikasi", NotificationManager.IMPORTANCE_DEFAULT)
      nm.createNotificationChannel(ch)
    }
    val notif = NotificationCompat.Builder(ctx, CHANNEL_ID)
      .setContentTitle(title)
      .setContentText(message)
      .setSmallIcon(R.drawable.ic_tetuko_notif)
      .setColor(0xFF2354B8.toInt())
      .setAutoCancel(true)
      .setPriority(NotificationCompat.PRIORITY_DEFAULT)
      .build()
    nm.notify(notifId++, notif)
  }
}
