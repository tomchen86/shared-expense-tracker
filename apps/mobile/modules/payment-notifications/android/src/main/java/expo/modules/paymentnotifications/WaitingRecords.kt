package expo.modules.paymentnotifications

import java.io.File
import java.io.FileOutputStream
import java.io.IOException

/**
 * The payments that wait for the app, each in a file of its own in `folder` (ADR-0097), and beside
 * them what the recorder keeps for itself. What a record holds is in
 * apps/mobile/src/ledger/recorded-notifications.ts. Every function throws what goes wrong.
 */
internal class WaitingRecords(private val folder: File) {
  /** Every record's name and text. The text is null when it cannot be read, or is gone by now. */
  fun all(): List<Pair<String, String?>> {
    folder.mkdirs()
    val names = folder.list() ?: throw IOException("The records cannot be listed")
    return names.filter { it.endsWith(".json") }.map { it to read(it) }
  }

  fun remove(name: String) {
    val file = File(folder, name)
    if (!file.delete() && file.exists()) throw IOException("The record cannot be deleted")
  }

  /** Writes the record of `notice`, which was posted at `at`, unless it waits already. */
  fun add(id: String, at: Long, notice: Notice) {
    val name = "$id.json"
    if (has(name)) return
    val record =
      listOf(
        "version" to 1,
        "id" to id,
        "arrivedAt" to at,
        "utcOffsetMinutes" to notice.utcOffsetMinutes,
        "regionCurrency" to notice.regionCurrency,
        "app" to notice.app,
        "title" to notice.title,
        "subtitle" to notice.subtitle,
        "body" to notice.body,
        "longText" to notice.longText,
      )
    write(
      name,
      record.joinToString(",", "{", "}") { (key, value) ->
        "\"$key\":${if (value is String) quoted(value) else value}"
      },
    )
  }

  fun has(name: String) = File(folder, name).exists()

  fun read(name: String): String? =
    try {
      File(folder, name).readText()
    } catch (_: IOException) {
      null
    }

  /**
   * Writes a file whole or not at all, also when the phone loses its power. One at a time: each is
   * first written under the same name, so that what an ended process left there does not stay.
   * Deletes the file `without` right before the new one is there, once the phone has room for it.
   */
  fun write(name: String, text: String, without: String? = null) {
    folder.mkdirs()
    val unfinished = File(folder, "unfinished")
    try {
      FileOutputStream(unfinished).use {
        it.write(text.toByteArray())
        it.fd.sync()
      }
      if (without != null) remove(without)
      if (!unfinished.renameTo(File(folder, name))) throw IOException("The file cannot be written")
    } finally {
      unfinished.delete()
    }
  }

  /** As JSON has a text. */
  private fun quoted(text: String) = buildString {
    append('"')
    for (character in text)
      when {
        character == '"' || character == '\\' -> append('\\').append(character)
        character < ' ' -> append("\\u").append(character.code.toString(16).padStart(4, '0'))
        else -> append(character)
      }
    append('"')
  }
}
