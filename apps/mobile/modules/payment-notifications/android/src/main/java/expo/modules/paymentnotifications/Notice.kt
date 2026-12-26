package expo.modules.paymentnotifications

/**
 * What is kept of a notification (LEDGER-694.3), made of what Android gives. What each of them is,
 * is in apps/mobile/src/ledger/recorded-notifications.ts.
 */
internal class Notice(
  app: String?,
  title: String?,
  subtitle: String?,
  body: String?,
  longText: String?,
  val utcOffsetMinutes: Int,
  regionCurrency: String?,
) {
  val app = app?.let(::kept)
  val title = title?.let(::kept)
  val subtitle = subtitle?.let(::kept)
  val body = body?.let(::kept)
  val longText = longText?.let(::kept)

  /** The app takes no record with anything but three capitals here (LEDGER-698.1). */
  val regionCurrency = regionCurrency?.takeIf(Regex("[A-Z]{3}")::matches)

  /** In order, and equal ones once. The app's name is not looked at (LEDGER-691.2). */
  val amounts: Set<String> =
    listOfNotNull(this.title, this.subtitle, this.body, this.longText)
      .flatMap(::amountsIn)
      .toSortedSet()
}

/** What is kept of a text (LEDGER-695.2), up to packages/domain's NOTIFICATION_TEXT_LIMIT. */
internal fun kept(text: String): String {
  val characters =
    text.replace("\u0000", "").codePoints()
      // One of these that is left has no other half: with it, it would be one character.
      .filter { it !in 0xD800..0xDFFF }
      .limit(5120)
      .toArray()
  return String(characters, 0, characters.size)
}

private val amount = Regex(AMOUNT_PATTERN)
private const val SEPARATORS = ".,'\u2019\u066B\u066C\uFF0C\uFF0E"
private const val SPACES = " \u00A0\u202F"
/** What can stand between a mark and its number (LEDGER-689.1). */
private const val GAPS = "$SPACES\u3000\u061C\u200E\u200F"

/**
 * The amounts in `text` as they are written there, but for the spaces, to tell whether two
 * notifications have the same ones (LEDGER-757.1). What an amount comes to is TypeScript's to say.
 * One that is written in two ways counts as two: a payment that shows twice is better than none.
 */
internal fun amountsIn(text: String): List<String> {
  fun isDigit(at: Int) = text.getOrNull(at)?.isDigit() == true
  fun isLetter(at: Int) = text.getOrNull(at)?.lowercaseChar() in 'a'..'z'
  /** Whether what is there goes on with the number beside it. A space does before three digits. */
  fun isOfNumber(at: Int) =
    when (text.getOrNull(at) ?: return false) {
      in SEPARATORS -> isDigit(at + 1)
      in SPACES -> (1..3).all { isDigit(at + it) } && !isDigit(at + 4)
      else -> isDigit(at)
    }

  // Each from the character behind the last one's start: a mark can be that of two numbers.
  return generateSequence(amount.find(text)) { amount.find(text, it.range.first + 1) }
    .map { match ->
      var start = match.range.first
      var end = match.range.last + 1
      // The pattern needs no more than one digit beside the mark, and leaves out what tells US$
      // from A$, and 美元 from 日元, when it stands in front.
      if (isDigit(end - 1)) {
        while (isOfNumber(end)) end++
        while (isLetter(start - 1)) start--
        if (start > 0 && text[start] in "\u5143\u5713\u5706\u5E63\u5E01") start--
      } else {
        while (isOfNumber(start - 1)) start--
        while (isLetter(end)) end++
      }
      text.substring(start, end).filterNot { it in GAPS }
    }
    .toList()
}
