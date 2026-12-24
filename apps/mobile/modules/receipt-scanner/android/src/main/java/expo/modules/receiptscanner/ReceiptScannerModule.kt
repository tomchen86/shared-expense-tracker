package expo.modules.receiptscanner

import android.app.Activity
import android.content.Context
import android.content.Intent
import android.graphics.ImageDecoder
import android.net.Uri
import android.os.Build
import android.os.CancellationSignal
import android.os.ParcelFileDescriptor
import android.provider.OpenableColumns
import androidx.activity.result.ActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts.PickMultipleVisualMedia
import androidx.activity.result.contract.ActivityResultContracts.PickVisualMedia
import androidx.core.app.ActivityCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleOwner
import com.google.mlkit.vision.barcode.BarcodeScannerOptions
import com.google.mlkit.vision.barcode.BarcodeScanning
import com.google.mlkit.vision.barcode.common.Barcode
import com.google.mlkit.vision.documentscanner.GmsDocumentScanningResult
import com.google.mlkit.vision.text.TextRecognition
import com.google.mlkit.vision.text.latin.TextRecognizerOptions
import expo.modules.kotlin.exception.CodedException
import expo.modules.kotlin.exception.Exceptions
import expo.modules.kotlin.functions.Coroutine
import expo.modules.kotlin.modules.Module
import expo.modules.kotlin.modules.ModuleDefinition
import expo.modules.kotlin.records.Field
import expo.modules.kotlin.records.Record
import expo.modules.kotlin.types.Enumerable
import java.io.File
import java.io.IOException
import java.nio.ByteBuffer
import java.nio.charset.CharacterCodingException
import java.nio.charset.Charset
import java.util.UUID
import kotlin.random.Random
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.async
import kotlinx.coroutines.delay
import kotlinx.coroutines.ensureActive
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import kotlinx.coroutines.withTimeout

/**
 * What Android and Google Play services offer for scanning a receipt, a step at a time (ADR-0084,
 * ADR-0085). What each step gives is in apps/mobile/src/ledger/receipt-scanner.ts, and every rule
 * about a scan in scan-receipt.ts there. All that is decided here is how the document camera
 * stands, which photo or file cannot be opened, and that every choice ends.
 */
class ReceiptScannerModule : Module() {
  /** What the user chose last. Read and written on the queue of the module's steps. */
  private var receipt: Receipt? = null

  /** The camera or picker that is open. */
  @Volatile private var picking: Picking? = null

  private val context: Context
    get() = appContext.reactContext ?: throw Exceptions.ReactContextLost()

  override fun definition() = ModuleDefinition {
    Name("ReceiptScanner")

    AsyncFunction("androidLevel") { Build.VERSION.SDK_INT }

    AsyncFunction("findDocumentCamera") Coroutine { -> quietly { DocumentCamera.find(context) } }

    AsyncFunction("downloadDocumentCamera") Coroutine { ->
      quietly { DocumentCamera.download(context) }
    }

    // Google's scanner needs no permission of the app's.
    AsyncFunction("askForCamera") { true }

    AsyncFunction("choose") Coroutine { source: ReceiptSource, limit: Int ->
      quietly { choose(source, limit)?.also { receipt = it }?.pageCount }
    }

    AsyncFunction("open") Coroutine { number: Int ->
      quietly {
        val page = chosen().open(number)
        mapOf(
          "width" to page.picture.width,
          "height" to page.picture.height,
          "ownText" to page.ownText
        )
      }
    }

    // The recognizer reads any language in Latin letters.
    AsyncFunction("recognize") Coroutine { number: Int, part: PagePart, turns: Int, _: List<String> ->
      quietly { chosen().recognize(number, part, turns) }
    }

    AsyncFunction("findCodes") Coroutine { number: Int, part: PagePart ->
      quietly { chosen().codes(number, part) }
    }

    // Hong Kong's, which has kana: for them Android's plain Big5 gives characters that show as a box.
    Function("textOfBig5") { bytes: ByteArray ->
      try {
        Charset.forName("Big5-HKSCS").newDecoder().decode(ByteBuffer.wrap(bytes)).toString()
      } catch (_: CharacterCodingException) {
        null
      }
    }

    AsyncFunction("giveBack") {
      receipt?.let { last ->
        last.isGivenBack = true
        // Behind the step that is at work on a page, if one is.
        appContext.backgroundCoroutineScope.launch(reading) { last.close() }
      }
      receipt = null
      val copies = listOf(ownCopies, scannedPages).flatMap { it.listFiles().orEmpty().toList() }
      if (copies.count { !it.deleteRecursively() } > 0) throw ReceiptException()
    }

    OnActivityResult { _, (code, result, data) ->
      picking?.takeIf { it.code == code }?.answer?.complete(ActivityResult(result, data))
    }

    // The system may take a picker away without an answer, as when the user goes to the home screen
    // and comes back by the app's icon.
    OnActivityEntersForeground {
      val open = picking ?: return@OnActivityEntersForeground
      appContext.mainQueue.launch {
        // Unless it is only now about to cover the app.
        delay(1_000)
        val app = (appContext.currentActivity as? LifecycleOwner)?.lifecycle
        if (app?.currentState == Lifecycle.State.RESUMED)
          open.answer.complete(ActivityResult(Activity.RESULT_CANCELED, null))
      }
    }
  }

  /** Copies of chosen files, and nothing else. Each is gone again once the file is open. */
  private val ownCopies get() = File(context.cacheDir, "ReceiptScanner")

  /** Where Google's scanner puts the pages that it hands over. It never deletes them. */
  private val scannedPages get() = File(context.cacheDir, "mlkit_docscan_ui_client")

  private fun chosen() = receipt ?: throw ReceiptException()

  /** Null when the user chose nothing. */
  private suspend fun choose(source: ReceiptSource, limit: Int): Receipt? =
    when (source) {
      ReceiptSource.CAMERA -> {
        val camera = withTimeout(OPENING_MS) {
          DocumentCamera.opening(appContext.throwingActivity, limit)
        }
        val chosen = pick { activity, code ->
          ActivityCompat.startIntentSenderForResult(activity, camera, code, null, 0, 0, 0, null)
        } ?: return null
        val pages = GmsDocumentScanningResult.fromActivityResultIntent(chosen)?.pages
        if (pages.isNullOrEmpty()) throw ReceiptException()
        pictures(pages.map { it.imageUri })
      }

      ReceiptSource.PHOTOS -> {
        val picker = PickMultipleVisualMedia(limit)
        val photos = PickVisualMediaRequest.Builder()
          .setMediaType(PickVisualMedia.ImageOnly)
          .setOrderedSelection(true)
          .build()
        val chosen = pick(picker.createIntent(context, photos)) ?: return null
        picker.parseResult(Activity.RESULT_OK, chosen).takeIf { it.isNotEmpty() }?.let(::pictures)
      }

      ReceiptSource.FILES -> {
        val picker = Intent(Intent.ACTION_OPEN_DOCUMENT)
          .addCategory(Intent.CATEGORY_OPENABLE)
          .setType("*/*")
          .putExtra(Intent.EXTRA_MIME_TYPES, arrayOf("application/pdf", "image/*"))
        val chosen = pick(picker) ?: return null
        receiptIn(copyOf(chosen.data ?: throw ReceiptException()))
      }
    }

  private suspend fun pick(picker: Intent) =
    pick { activity, code -> ActivityCompat.startActivityForResult(activity, picker, code, null) }

  /** Opens a camera or a picker, and gives what the user chose there. Null when it went without. */
  private suspend fun pick(open: (Activity, code: Int) -> Unit): Intent? {
    val now = Picking()
    picking = now
    try {
      withContext(Dispatchers.Main) { open(appContext.throwingActivity, now.code) }
      val answer = now.answer.await()
      return when (answer.resultCode) {
        Activity.RESULT_OK -> answer.data ?: throw ReceiptException()
        Activity.RESULT_CANCELED -> null
        else -> throw ReceiptException()
      }
    } finally {
      if (picking === now) picking = null
    }
  }

  /** Photos, or pages that the document camera scanned: one is loaded at a time. */
  private fun pictures(files: List<Uri>) = Receipt(files.size) { number ->
    // Not on the queue where pages are read: a photo that is still to be downloaded can take long.
    val picture = withContext(Dispatchers.IO) {
      context.contentResolver.openInputStream(files[number])?.use { it.readBytes() }
    } ?: throw ReceiptException()
    return@Receipt { pictureOf(ImageDecoder.createSource(ByteBuffer.wrap(picture))) }
  }

  /** The PDF or the picture in a copy, which goes at once: an open PDF needs only its descriptor. */
  private suspend fun receiptIn(copy: File) = withContext(reading) {
    try {
      val pdf = try {
        ReceiptPdf.of(ParcelFileDescriptor.open(copy, ParcelFileDescriptor.MODE_READ_ONLY))
      } catch (_: IOException) {
        null // It is none.
      }
      if (pdf == null) {
        val page = pictureOf(ImageDecoder.createSource(copy))
        Receipt(1, page) { throw ReceiptException() }
      } else {
        Receipt(pdf.pageCount, closing = pdf) { number -> { pdf.open(number) } }
      }
    } finally {
      copy.delete()
    }
  }

  /** Copies a chosen file. The app that keeps it may first have to download it, or never answer. */
  private suspend fun copyOf(file: Uri): File {
    val copy = File(ownCopies, UUID.randomUUID().toString())
    val signal = CancellationSignal()
    // Beside this step, not in it: nothing can interrupt the wait for an app that does not answer.
    val copying = appContext.backgroundCoroutineScope.async {
      try {
        val source = context.contentResolver.openAssetFileDescriptor(file, "r", signal)
          ?: throw ReceiptException()
        val length = source.length
        var copied = 0L
        source.createInputStream().use { from ->
          ensureActive()
          ownCopies.mkdirs()
          copy.outputStream().use { to ->
            val piece = ByteArray(1 shl 16)
            while (true) {
              val count = from.read(piece)
              // One that comes too late leaves nothing behind.
              ensureActive()
              if (count < 0) break
              to.write(piece, 0, count)
              copied += count
            }
          }
        }
        val whole = if (length < 0) listedSizeOf(file, signal) else length
        ensureActive()
        // Of a PDF that breaks off, a reader may find some of the pages.
        if (copied < whole) throw ReceiptException()
      } catch (error: Throwable) {
        copy.delete()
        throw error
      }
    }
    try {
      withTimeout(HANDING_OVER_MS) { copying.await() }
    } catch (error: Throwable) {
      copying.cancel()
      signal.cancel()
      throw error
    }
    return copy
  }

  /** How large the app that keeps a file says it is: a pipe has no length, and one that breaks off just ends. */
  private fun listedSizeOf(file: Uri, signal: CancellationSignal): Long =
    try {
      context.contentResolver.query(file, arrayOf(OpenableColumns.SIZE), null, null, null, signal)?.use {
        val size = it.getColumnIndex(OpenableColumns.SIZE)
        if (size >= 0 && it.moveToFirst()) it.getLong(size) else 0
      } ?: 0
    } catch (_: Exception) {
      0 // It says nothing.
    }
}

/** How long Google Play services may take to give what opens the document camera. */
private const val OPENING_MS = 10_000L

/** How long another app may take to hand over a chosen file. */
private const val HANDING_OVER_MS = 60_000L

/** One page at a time, off the main thread and off the queue that Expo's modules share. */
private val reading = Dispatchers.IO.limitedParallelism(1)

/**
 * Why a step failed. It never says what the system said, which can quote the receipt or the name of
 * its file (LEDGER-552.3).
 */
internal class ReceiptException : CodedException("The receipt cannot be read")

private inline fun <Value> quietly(step: () -> Value): Value =
  try {
    step()
  } catch (_: Throwable) {
    throw ReceiptException()
  }

internal enum class ReceiptSource(val value: String) : Enumerable {
  CAMERA("camera"), PHOTOS("photos"), FILES("files")
}

internal class PagePart : Record {
  @Field val x = 0.0
  @Field val y = 0.0
  @Field val width = 0.0
  @Field val height = 0.0
}

/**
 * A camera or picker that is open, answered for once. Its code is its own, so that one which was
 * open for an earlier scan, or for an earlier run of the app, never answers for it.
 */
private class Picking {
  val code = Random.nextInt(1 shl 16, Int.MAX_VALUE)
  val answer = CompletableDeferred<ActivityResult>()
}

/** What the user chose, and the page of it that is open: only one, for a photo takes up to 200 MB. */
private class Receipt(
  val pageCount: Int,
  first: ReceiptPage? = null,
  private val closing: AutoCloseable? = null,
  /** Fetches a page from where it is, and gives what then opens it. */
  private val fetch: suspend (Int) -> (() -> ReceiptPage),
) {
  private var opened = first?.let { 0 to it }
  private val recognizer = lazy { TextRecognition.getClient(TextRecognizerOptions.DEFAULT_OPTIONS) }
  private val scanner = lazy {
    val onlyQrCodes = BarcodeScannerOptions.Builder().setBarcodeFormats(Barcode.FORMAT_QR_CODE)
    BarcodeScanning.getClient(onlyQrCodes.build())
  }
  var isGivenBack = false

  init {
    if (pageCount == 0) {
      closing?.close()
      throw ReceiptException()
    }
  }

  suspend fun open(number: Int): ReceiptPage {
    if (number !in 0 until pageCount) throw ReceiptException()
    opened?.let { (open, page) -> if (open == number) return page }
    // Before the next one is loaded.
    opened?.second?.picture?.recycle()
    opened = null
    val load = fetch(number)
    if (isGivenBack) throw ReceiptException()
    val page = withContext(reading) { load() }
    if (isGivenBack) {
      page.picture.recycle()
      throw ReceiptException()
    }
    opened = number to page
    return page
  }

  suspend fun recognize(number: Int, part: PagePart, turns: Int) =
    look(number) { it.recognize(part, turns, recognizer.value) }

  suspend fun codes(number: Int, part: PagePart) = look(number) { it.codes(part, scanner.value) }

  private suspend fun <Found> look(number: Int, at: (ReceiptPage) -> Found): Found {
    val (open, page) = opened ?: throw ReceiptException()
    if (open != number) throw ReceiptException()
    return withContext(reading) { at(page) }
  }

  fun close() {
    opened?.second?.picture?.recycle()
    opened = null
    closing?.close()
    if (recognizer.isInitialized()) recognizer.value.close()
    if (scanner.isInitialized()) scanner.value.close()
  }
}
