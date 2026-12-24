package expo.modules.receiptscanner

import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.ColorSpace
import android.graphics.ImageDecoder
import android.graphics.Matrix
import android.graphics.PixelFormat
import android.graphics.PorterDuff
import android.graphics.Rect
import android.graphics.RectF
import android.graphics.pdf.PdfRenderer
import android.graphics.pdf.PdfRendererPreV
import android.graphics.pdf.RenderParams
import android.graphics.pdf.models.selection.SelectionBoundary
import android.os.Build
import android.os.ParcelFileDescriptor
import android.os.ext.SdkExtensions
import androidx.annotation.RequiresApi
import com.google.android.gms.tasks.Tasks
import com.google.mlkit.vision.barcode.BarcodeScanner
import com.google.mlkit.vision.common.InputImage
import com.google.mlkit.vision.text.TextRecognizer
import java.io.Closeable
import java.io.IOException
import kotlin.math.ceil
import kotlin.math.min
import kotlin.math.roundToInt
import kotlin.math.sqrt

/** A page as it is held while its text is read. The picture lies as it is shown. */
internal class ReceiptPage(
  val picture: Bitmap,
  /** The text a PDF's page holds itself. */
  val ownText: List<Map<String, Any>> = emptyList(),
) {
  /** The text in a part of the page once it has been given a number of quarter turns to the right. */
  fun recognize(part: PagePart, turns: Int, recognizer: TextRecognizer): List<Map<String, Any>> {
    val turn = Matrix().apply { setRotate(90f * turns) }
    val page = RectF(0f, 0f, picture.width.toFloat(), picture.height.toFloat())
    turn.mapRect(page)
    turn.postTranslate(-page.left, -page.top)
    val cut = part.within(page.width().roundToInt(), page.height().roundToInt())
    // The same part of the picture as it lies.
    val source = RectF(cut)
    Matrix().also { turn.invert(it) }.mapRect(source)
    val lying = Rect().also(source::round)
    // Turned as pixels, so that the corners count on the page as it then lies.
    val shown =
      Bitmap.createBitmap(picture, lying.left, lying.top, lying.width(), lying.height(), turn, false)
    try {
      val text = Tasks.await(recognizer.process(InputImage.fromBitmap(shown, 0)))
      return text.textBlocks.flatMap { it.lines }.map { line ->
        // From the top left, and by name as someone reading the text sees them.
        val corners = line.cornerPoints ?: throw IOException()
        scannedLine(line.text, corners.map { corner ->
          val x = (cut.left + corner.x) / page.width()
          val y = 1 - (cut.top + corner.y) / page.height()
          (x - part.x) / part.width to (y - part.y) / part.height
        })
      }
    } finally {
      if (shown !== picture) shown.recycle()
    }
  }

  /** What is in each QR code in a part of the page. ML Kit finds them whichever way they are turned. */
  fun codes(part: PagePart, scanner: BarcodeScanner): List<ByteArray> {
    val cut = part.within(picture.width, picture.height)
    val shown = Bitmap.createBitmap(picture, cut.left, cut.top, cut.width(), cut.height())
    try {
      return Tasks.await(scanner.process(InputImage.fromBitmap(shown, 0)))
        .map { it.rawBytes ?: throw IOException() }
    } finally {
      if (shown !== picture) shown.recycle()
    }
  }
}

/** The part in whole pixels, from the top left of a page of this size. */
private fun PagePart.within(pageWidth: Int, pageHeight: Int): Rect {
  val cut = Rect(
    (x * pageWidth).toInt(),
    ((1 - y - height) * pageHeight).toInt(),
    ceil((x + width) * pageWidth).toInt(),
    ceil((1 - y) * pageHeight).toInt()
  )
  // A rounding error can put it outside the page.
  if (!cut.intersect(0, 0, pageWidth, pageHeight)) throw IOException()
  return cut
}

/** A line as `ScannedLine` in receipt-scanner.ts has it, its corners clockwise from the top left. */
private fun scannedLine(text: String, corners: List<Pair<Double, Double>>): Map<String, Any> =
  mapOf("text" to text) + listOf("topLeft", "topRight", "bottomRight", "bottomLeft")
    .zip(corners.map { (x, y) -> mapOf("x" to x, "y" to y) })

/**
 * What a photo may have to be opened as it is: what a 50-megapixel camera makes of it. In memory it
 * takes 200 MB, and one of 108 or 200 megapixels would take 430 or 800.
 */
private const val MOST_PIXELS = 8192.0 * 6144

/**
 * The picture in a photo or a file: its main one, turned as its mark says. Throws when it cannot be
 * opened: it is no picture, it is damaged, or it is a TIFF, which Android does not read.
 */
@RequiresApi(Build.VERSION_CODES.P)
internal fun pictureOf(source: ImageDecoder.Source): ReceiptPage {
  val picture = ImageDecoder.decodeBitmap(source) { decoder, info, _ ->
    val pixels = info.size.width.toDouble() * info.size.height
    decoder.setTargetSampleSize(ceil(sqrt(pixels / MOST_PIXELS)).toInt())
    // Its parts are cut out of it, which a picture in the graphics memory does not allow.
    decoder.allocator = ImageDecoder.ALLOCATOR_SOFTWARE
    decoder.setTargetColorSpace(ColorSpace.get(ColorSpace.Named.SRGB))
    // White under black print on a clear ground.
    decoder.setPostProcessor { canvas ->
      canvas.drawColor(Color.WHITE, PorterDuff.Mode.DST_OVER)
      PixelFormat.OPAQUE
    }
  }
  if (picture.config == Bitmap.Config.ARGB_8888) return ReceiptPage(picture)
  // One with more than 8 bits for each color.
  return ReceiptPage(picture.copy(Bitmap.Config.ARGB_8888, false)).also { picture.recycle() }
}

/** A PDF that is open. It takes the file over, and throws when that is no PDF or is locked. */
internal interface ReceiptPdf : Closeable {
  val pageCount: Int

  fun open(number: Int): ReceiptPage

  companion object {
    fun of(file: ParcelFileDescriptor): ReceiptPdf =
      try {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
          SdkExtensions.getExtensionVersion(Build.VERSION_CODES.S) >= 13
        ) PdfWithText(file) else PdfWithoutText(file)
      } catch (error: Throwable) {
        file.close()
        throw error
      }
  }
}

/** Where the system does not give the text that a PDF holds itself. */
private class PdfWithoutText(file: ParcelFileDescriptor) : ReceiptPdf {
  private val document = PdfRenderer(file)
  override val pageCount get() = document.pageCount
  override fun close() = document.close()

  override fun open(number: Int) = document.openPage(number).use { page ->
    ReceiptPage(drawn(page.width, page.height) {
      page.render(it, null, null, PdfRenderer.Page.RENDER_MODE_FOR_PRINT)
    })
  }
}

/** From Android 15 on, and from 12 on with SDK Extensions 13. */
@RequiresApi(Build.VERSION_CODES.S)
private class PdfWithText(file: ParcelFileDescriptor) : ReceiptPdf {
  private val document = PdfRendererPreV(file)
  override val pageCount get() = document.pageCount
  override fun close() = document.close()

  override fun open(number: Int) = document.openPage(number).use { page ->
    val ownText = try {
      ownTextOf(page)
    } catch (_: Exception) {
      emptyList() // The page can still be drawn and recognized.
    }
    val print = RenderParams.Builder(RenderParams.RENDER_MODE_FOR_PRINT).build()
    ReceiptPage(drawn(page.width, page.height) { page.render(it, null, null, print) }, ownText)
  }

  private fun ownTextOf(page: PdfRendererPreV.Page): List<Map<String, Any>> = buildList {
    val shown = RectF(0f, 0f, page.width.toFloat(), page.height.toFloat())
    val text = page.textContents.joinToString("") { it.text }
    for (line in Regex("[^\r\n]+").findAll(text)) {
      if (line.value.isBlank()) continue
      // The system gives no places with the text: they come from selecting each line in it.
      val from = SelectionBoundary(line.range.first)
      val to = SelectionBoundary(line.range.last + 1)
      val found = page.selectContent(from, to)?.selectedTextContents.orEmpty()
      // Other text than asked for: the places are not to be trusted, and the page is recognized.
      if (found.joinToString("") { it.text }.trim() != line.value.trim()) return emptyList()
      val places = found.flatMap { it.bounds }
      // Text without a place: it may be shown, so the page is recognized.
      if (places.isEmpty()) return emptyList()
      val box = RectF()
      for (place in places) box.union(place)
      // Text that the PDF does not show of the page: its place is empty.
      if (!RectF.intersects(box, shown)) continue
      val (left, right) = box.left.toDouble() / page.width to box.right.toDouble() / page.width
      val (top, bottom) = 1 - box.top.toDouble() / page.height to 1 - box.bottom.toDouble() / page.height
      add(scannedLine(line.value.trim(), listOf(left to top, right to top, right to bottom, left to bottom)))
    }
  }
}

/** A page of a PDF as it is shown, by its size in points. */
private fun drawn(width: Int, height: Int, draw: (Bitmap) -> Unit): Bitmap {
  // As sharp as print, and no larger than a photo: some apps make a point of every pixel.
  val scale = min(300 / 72.0, sqrt(12_000_000.0 / width / height))
  val picture = Bitmap.createBitmap(
    (width * scale).roundToInt(), (height * scale).roundToInt(), Bitmap.Config.ARGB_8888)
  picture.eraseColor(Color.WHITE)
  draw(picture)
  return picture
}
