package id.tetuko.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class TetukoBootReceiver : BroadcastReceiver() {
  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    val valid = action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED ||
      action == Intent.ACTION_LOCKED_BOOT_COMPLETED ||
      action == "android.intent.action.QUICKBOOT_POWERON"
    if (!valid) return
    try {
      val prefs = context.getSharedPreferences("tetuko_automasi", Context.MODE_PRIVATE)
      val aktif = prefs.getBoolean("scheduler_aktif", false)
      if (!aktif) return

      TetukoForegroundService.start(
        context,
        "TETUKO Automasi Aktif",
        "Scheduler presensi aktif kembali setelah perangkat menyala"
      )

      // Best effort: bangunkan MainActivity agar runtime Tauri/Rust scheduler aktif.
      try {
        val launch = Intent(context, MainActivity::class.java).apply {
          addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP)
          putExtra("tetuko_boot_resume", true)
        }
        context.startActivity(launch)
      } catch (_: Exception) {
        // Dibatasi Android pada beberapa perangkat; foreground service tetap dicoba.
      }
    } catch (_: Exception) {}
  }
}
