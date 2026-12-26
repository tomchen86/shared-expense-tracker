package expo.modules.paymentnotifications

import java.io.File
import java.io.IOException
import java.security.MessageDigest
import kotlin.math.abs

/** A notification as Android hands it over. */
internal class Posted(
  /** What Android tells an app's notifications apart by. */
  val key: String,
  /** The moment at which Android says that it was posted, in milliseconds since 1970. */
  val at: Long,
  /** Reads what is kept of it, or gives null for one that is never recorded (LEDGER-756.1). */
  val read: () -> Notice?,
)

/**
 * Holds the recording switch, and decides which notifications are recorded. There is one for the
 * whole process, because it also remembers what it could not write when the phone was full.
 *
 * The process can end between any two steps. So a payment is remembered before its record is
 * written, and marked after that, and its ID is worked out from what is remembered: a record that
 * is written a second time is the same payment for the app (LEDGER-697.2).
 */
internal class Recorder(folder: File, private val now: () -> Long) {
  /** For the app, which lists and removes them at any time: each is there whole or not at all. */
  val records = WaitingRecords(folder)

  /**
   * A notification that tells of a payment, when it was first posted. Its key, and its key with its
   * amounts, are hashes, so that none of its text is kept twice.
   */
  private class Payment(val at: Long, val key: String, val amounts: String, var written: Boolean) {
    /** Whether what was posted at `moment` can be an update of it (LEDGER-757.1), or itself. */
    fun isNear(moment: Long) = abs(moment - at) <= 10 * 60_000L
  }

  private val payments: MutableList<Payment> =
    records.read(PAYMENTS).orEmpty().lines().mapNotNullTo(mutableListOf()) { line ->
      val parts = line.split(' ')
      val at = parts[0].toLongOrNull()
      if (at == null || parts.size < 4) null
      else Payment(at, parts[1], parts[2], parts[3] == WRITTEN)
    }

  /** `untouched`, `on` or `off`, as apps/mobile/src/ledger/recorded-notifications.ts has them. */
  val recording: String
    @Synchronized get() =
      if (turnedOn() != null) ON else if (records.has(SWITCH)) OFF else "untouched"

  /** When the switch was turned on. Null while it is off, as one that cannot be read is. */
  private fun turnedOn(): Long? =
    records.read(SWITCH)?.substringBefore(" $ON", "")?.toLongOrNull()

  /** Throws when it cannot be saved: the switch and what is remembered are then as they were. */
  @Synchronized
  fun turn(on: Boolean) {
    // Turned on twice, it goes on from the first time.
    if (on && turnedOn() != null) return
    try {
      // What is remembered goes before the switch is off, because nothing of a notification is kept
      // then (LEDGER-755.1), and not before the phone has had room to save that.
      records.write(SWITCH, if (on) "${now()} $ON" else OFF, without = PAYMENTS)
    } catch (error: IOException) {
      if (payments.isNotEmpty()) remember()
      throw error
    }
    payments.clear()
  }

  /** For while the switch is off: nothing of a notification is kept then (LEDGER-755.1). */
  @Synchronized
  fun forget() {
    payments.clear()
    try {
      records.remove(PAYMENTS)
    } catch (_: IOException) {
      // It goes the next time that Android starts the listener.
    }
  }

  /** Records a notification that has just come. Says whether a record was written. */
  @Synchronized fun posted(notification: Posted): Boolean = record(notification, false)

  /**
   * Records what came while the listener was away (LEDGER-758.1), of `standing`: all that listed
   * apps have among the phone's notifications as Android connects the listener. Says whether a
   * record was written. What does not stand is forgotten, so Android has to have said what does.
   */
  @Synchronized
  fun connected(standing: List<Posted>): Boolean {
    val now = now()
    val keys = standing.map { hash(it.key) to it.at }
    // What Android cannot hand over again, and what no update can come of, is forgotten.
    val hasChanged = payments.removeAll { payment ->
      !payment.isNear(now) &&
        keys.none { (key, at) -> key == payment.key && payment.isNear(at) }
    }
    if (hasChanged) remember()
    // Each of them, where `any` would stop at the first.
    return standing.count { record(it, true) } > 0
  }

  private fun record(notification: Posted, isStanding: Boolean): Boolean {
    val turnedOn = turnedOn() ?: return false
    val at = notification.at
    // Posted while the switch was off (LEDGER-755.1). One that has just come was not, but looks as
    // if it was while a clock that was set back has not reached that moment again.
    if (at < turnedOn && (isStanding || turnedOn <= now())) return false
    val notice = notification.read() ?: return false
    if (notice.amounts.isEmpty()) return false

    val key = hash(notification.key)
    val amounts = hash(notification.key, *notice.amounts.toTypedArray())
    val payment =
      payments.find { it.amounts == amounts && it.isNear(at) }
        // Itself, when another version of the app has read other amounts in it.
        ?: payments.find { isStanding && it.key == key && it.at == at }
        ?: Payment(at, key, amounts, false).also { payments += it }
    if (payment.written) return false
    if (payments.size > MOST_PAYMENTS) payments.removeAt(0)
    // Also for one that is remembered already: the phone may have been full then.
    remember()
    try {
      records.add(idOf(payment, turnedOn), at, notice)
    } catch (_: IOException) {
      // It is written when Android hands it over again (LEDGER-758.1).
      return false
    }
    payment.written = true
    remember()
    return true
  }

  private fun remember() {
    try {
      records.write(
        PAYMENTS,
        payments.joinToString("\n") {
          "${it.at} ${it.key} ${it.amounts} ${if (it.written) WRITTEN else "remembered"}"
        },
      )
    } catch (_: IOException) {
      // Its record is written all the same: a payment that shows twice is better than none.
    }
  }

  /**
   * A version 4 UUID by its form. No other phone has the same one, because of `turnedOn`, or where a
   * backup has brought that along (ADR-0097), because of the moment and the key.
   */
  private fun idOf(payment: Payment, turnedOn: Long): String {
    val hash = hash("$turnedOn", "${payment.at}", payment.amounts)
    return listOf(
      hash.substring(0, 8),
      hash.substring(8, 12),
      "4" + hash.substring(12, 15),
      "a" + hash.substring(15, 18),
      hash.substring(18, 30),
    ).joinToString("-")
  }

  private fun hash(vararg parts: String): String =
    MessageDigest.getInstance("SHA-256").digest(parts.joinToString("\n").toByteArray()).take(16)
      .joinToString("") { (it.toInt() and 0xFF).toString(16).padStart(2, '0') }

  private companion object {
    // Both files are beside the records, whose names end in `.json`.
    const val SWITCH = "recording"
    const val PAYMENTS = "payments"

    const val ON = "on"
    const val OFF = "off"
    const val WRITTEN = "written"

    /** Only a listener that stays connected for days remembers so many. */
    const val MOST_PAYMENTS = 200
  }
}
