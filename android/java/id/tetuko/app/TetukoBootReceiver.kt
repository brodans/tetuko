package id.tetuko.app

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

class TetukoBootReceiver : BroadcastReceiver() {
  companion object {
    const val ACTION_JAGA = "id.tetuko.app.action.JAGA_AUTOMATION"
  }

  override fun onReceive(context: Context, intent: Intent?) {
    val action = intent?.action ?: return
    val valid = action == ACTION_JAGA ||
      action == Intent.ACTION_BOOT_COMPLETED ||
      action == Intent.ACTION_MY_PACKAGE_REPLACED ||
      action == Intent.ACTION_LOCKED_BOOT_COMPLETED ||
      action == "android.intent.action.QUICKBOOT_POWERON"
    if (!valid) return
    try {
      val prefs = context.getSharedPreferences("tetuko_automasi", Context.MODE_PRIVATE)
      val aktif = prefs.getBoolean("scheduler_aktif", false)
      if (!aktif) return
      if (action == ACTION_JAGA) {
        TetukoForegroundService.pasangPenjaga(context)
        if (TetukoForegroundService.berdetak) return
      }

      TetukoForegroundService.start(
        context,
        "Otomatisasi aktif kembali",
        "Presensi terjadwal berjalan di latar belakang."
      )
    } catch (_: Exception) {}
  }
}
