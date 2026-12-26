package expo.modules.paymentnotifications

import android.app.NotificationManager
import android.content.ComponentName
import android.content.Context
import android.os.Build
import android.service.notification.NotificationListenerService
import androidx.core.app.NotificationManagerCompat
import java.io.File
import java.util.concurrent.CopyOnWriteArraySet
import java.util.concurrent.Executors
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.first
import kotlinx.coroutines.withTimeoutOrNull

/** What the listener and the app's module share, for as long as the process lives. */
internal object Recording {
  /** Called after a record was written, on any thread. */
  val listeners = CopyOnWriteArraySet<() -> Unit>()

  private var recorder: Recorder? = null

  /** In a folder that Android's backup of the phone holds, as it holds the database (ADR-0097). */
  @Synchronized
  fun recorder(context: Context): Recorder =
    recorder
      ?: Recorder(File(context.filesDir, "payment-notifications"), System::currentTimeMillis)
        .also { recorder = it }

  private val Recorder.isOn get() = recording == "on"

  /** The listener while Android has it connected. */
  private val listener = MutableStateFlow<PaymentNotificationListener?>(null)

  fun connected(service: PaymentNotificationListener) {
    listener.value = service
  }

  fun disconnected(service: PaymentNotificationListener) {
    // Not one that Android has connected since.
    listener.compareAndSet(service, null)
  }

  /** One thread, so that what Android hands over is recorded in its order, and not the app's main one. */
  private val thread = Executors.newSingleThreadExecutor()

  /**
   * Has the recorder record something while the switch is on. While it is off, asks Android to let
   * the listener go: after a restart of the phone Android starts it again by itself (LEDGER-755.1).
   * The list comes before the switch (ADR-0100): for an app that is not on it nothing is done.
   */
  fun whileOn(context: Context, isListed: () -> Boolean = { true }, record: (Recorder) -> Boolean) =
    thread.execute {
      val recorder = recorder(context)
      try {
        val hasRecorded =
          isListed() && synchronized(recorder) {
            if (recorder.isOn) record(recorder)
            else {
              // It can be off without having been turned off: when it cannot be read.
              recorder.forget()
              letGo()
              false
            }
          }
        if (hasRecorded) for (tell in listeners) tell()
      } catch (_: RuntimeException) {
        // Android has let the listener go, and hands over what stands once it is back.
      }
    }

  /** Turns the switch. Throws when it cannot be saved: it is then as it was, and so is the listener. */
  fun turn(context: Context, on: Boolean) {
    val recorder = recorder(context)
    // At once with what `whileOn` does, or a listener that is let go could stay away while it is on.
    synchronized(recorder) {
      recorder.turn(on)
      if (on) NotificationListenerService.requestRebind(nameOfListener(context)) else letGo()
    }
  }

  private fun letGo() {
    val service = listener.value ?: return
    disconnected(service)
    try {
      service.requestUnbind()
    } catch (_: RuntimeException) {
      // Android has let it go by itself.
    }
  }

  /** `missing`, `given` or `notConnected`, as recorded-notifications.ts has them. */
  suspend fun access(context: Context): String {
    val recorder = recorder(context)
    if (!isGiven(context)) return "missing"
    if (!recorder.isOn) return "given"
    // Android does not connect it by itself once it was let go (LEDGER-762.1). While it is
    // connected, asking does nothing.
    NotificationListenerService.requestRebind(nameOfListener(context))
    // LEDGER-764.1
    val connected = withTimeoutOrNull(5_000) { listener.first { it != null } }
    return if (connected != null || !recorder.isOn) "given" else "notConnected"
  }

  /**
   * Android's own answer. The setting that NotificationManagerCompat reads is written a moment later,
   * and somebody who comes back right away would find the page as it was.
   */
  private fun isGiven(context: Context) =
    if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O_MR1)
      context
        .getSystemService(NotificationManager::class.java)
        .isNotificationListenerAccessGranted(nameOfListener(context))
    else context.packageName in NotificationManagerCompat.getEnabledListenerPackages(context)

  fun nameOfListener(context: Context) =
    ComponentName(context, PaymentNotificationListener::class.java)
}
