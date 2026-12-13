#!/usr/bin/env python3
"""Compare a translated spec with its Chinese version, requirement by requirement (#396).

  python3 scripts/compare_translation.py <git ref> <spec path>...

Each spec path is read twice: as `git show <ref>:<path>` (the Chinese) and from
the working tree (the translation). Requirements are paired by their ID; the text
before the first requirement (title, Purpose and its definitions) is one more
unit. A unit left exactly as it was is not translated yet and passes, so a spec
that is only partly translated can be checked. Exits 1 on any failure, 2 when a
file cannot be read.

The checks below run on each translated unit as a whole. When the unit's lines
have the same shapes on both sides (structure, below), they also run on each pair
of lines, the Chinese line against the English line in the same place, so a
number, quote or boundary word moved to another line of the same unit fails too.
A failure found on a line pair names the English file's line number.

Failures:
  ids          every ID-shaped citation (LEDGER-2.1, LEDGER_2_1, ADR-0002), with the
               same count on both sides.
  numbers      every run of ASCII digits on the Chinese side (1,000 and 6.2 are one
               run each) is still there, unchanged, with its sign. A leading +, -
               or − is part of the number when no letter or digit comes right
               before it, so +8000 and −3000 are signed, while 7-11, 2026-07-11,
               SHA-256 and ADR-0002 hold no sign. The sign's character stays as it is.
               A month written as digits and 月 (1 月 to 12 月) is its English name
               (January to December), on both sides: 2025 年 1 月 10 日 is January
               10, 2025.
               An hour written as digits and 點 (0 點 to 23 點) is that hour on
               the clock, and so is the same hour written H:00 or HH:00; 午夜 and
               "midnight" are hour 0. So 今天的 0 點 may be "0:00", "00:00" or
               "midnight", and "0 o'clock" fails.
  words        Chinese numerals of two or more (兩個, 三支, 二十七) and ordinals (第二)
               against English number words (two, twenty-seven), ordinals (second,
               3rd), and digits the translation added. So 兩 written as "both",
               "twice" or "a pair" fails.
  backticks    the same `...` spans, byte for byte, except the text inside a <...>
               placeholder that holds Chinese.
  quotes       the same number of quotes; each quote with no Chinese outside its
               <...> placeholders (UI text, English data) is still there, byte for
               byte except the text inside each placeholder that holds Chinese. A
               placeholder with no Chinese (<Max>, <ID>) stays as it is. A quote
               with Chinese outside its placeholders that changed is printed
               instead of failing: the reviewer checks it was a description, not UI
               text or data.
  placeholders for each placeholder holding Chinese, in backticks or in a quote
               checked above: every ASCII word and number in it (Brisbane, ID, 64,
               B) is still a word of its English rendering ("ID" may become "IDs");
               and each Chinese placeholder has one rendering in the whole file.
               The table of renderings is printed.
  boundary     the count of each form, Chinese and English together, is the same on
               both sides:
                 N 以上 / "or more", "or later" (versions)
                 N 以下 / "or fewer"
                 超過 N, 不只 N / "more than N", "more than once" (not "no more than",
                 not "not more than")
                 不超過 N / "no more than N"
                 N 以內, N <time unit>內 / "within N"
                 不到 N, 少於 N, 不滿 N / "fewer than N"
                 大於 N / "greater than N"
                 小於 N / "less than N"
                 至少 / "at least"
                 最多 / "at most"
  structure    the same requirements, each once, in the same order; in each unit the
               same lines in the same order: blank lines, heading levels,
               requirement headings with their ID and marker, scenario headings,
               bullets with their **WHEN**/**THEN** keyword; and the same count of
               each EARS keyword (SHALL, WHEN, WHILE, IF, THEN, WHERE), per unit and
               per line pair.

Printed, not failures: quotes whose text changed, every run of Chinese left in a
translated unit, so the reviewer can check each one is data, and the placeholder
renderings.

Quotes: 「...」 becomes "..." in English. A line is scanned left to right outside
backticks, and whichever opener comes first starts a quote: a straight " runs to
the next ", and 「 runs to its matching 」 counting nested 「」, so "「家」用品" and
「「家」用品」 both hold 「家」用品. When the 」 never balances (「「」, a quote of the
bracket itself), the 「 runs to the first 」. Data that holds a straight " keeps
its 「」 in English.

Edge cases decided here:
  - 一 and 第一 are not counted as words, nor "one", "first" and "1st": English
    writes "a", "one", "the first" or "once" for them, and 最前面 is also "the
    first". 零 and "zero" are not counted either.
  - A numeral inside a word is still a number (三個, 十分鐘, 二十一個), except in
    these words, which are removed before counting: 百分比, 百分之 (the numeral
    after it is counted), 十六進位, 十進位, 二進位, 千分位, 四捨五入, 萬一. A
    fraction (三分之一, "a third", "two thirds") is removed on both sides.
  - Numerals that do not form one number (三四, 一一) count one by one.
  - 第 followed by a numeral or digits is an ordinal, and so is each numeral that
    follows it after 、 (第二、四 is second and fourth). Digits after 第 keep
    their thousands separators (第 1,000 毫秒 is "the 1,000th millisecond"), as
    in "1,000th". Such digits also count as a run of digits, so "1000th" fails
    against 第 1,000. "second" after a number,
    "a", "one", "per", "each" or "every" is the unit of time, not an ordinal.
    第 N 版 with digits (第 4 版 UUID) is a version number, not an ordinal: its
    digits count as a run of digits, as in "version 4 UUID".
  - 以上, 以下 and 以內 count only right after a quantity: digits or a Chinese
    numeral (一 included), optional spaces, an optional measure word (%, an ASCII
    unit such as bytes, 位, 個, 筆, 毫秒, 公尺, ...), an optional 漢字 or 字元 after
    it, and an optional parenthesis (毫秒（3 天）以上). So 所以上傳, 可以上傳 and
    標題列以下 do not count.
  - <time unit>內 counts with 以內 when a number comes right before the unit (秒,
    毫秒, 分鐘, 小時, 天, 日, 週, 星期, 個月, 年, also with 之: 30 天之內), but not
    after 同 (同一分鐘內 is "in the same minute") and never in 內容, 內建, 內部,
    內側 or 內存.
  - A number + 以內 or + <time unit>內 right after a counted 不到, 少於 or 不滿
    (不到 60,000 毫秒內) counts once, as "fewer than N", not also as "within N".
  - 超過, 不超過, 不到, 少於, 不滿, 大於 and 小於 count only when a number follows
    them (digits or a Chinese numeral, after optional spaces): 超過上限, 超過
    SHELL-6.1, 大於縱向位移, 大於或等於 X and Min 大於 Max do not. 超過 and 不超過
    also count when one to four Han characters and 的 stand between them and the
    number (超過寬度的 60% is "more than 60% of the width"). 超過, 少於, 大於
    and 小於 right after 不 do not count as these forms (不少於 is "no fewer than",
    不大於 "no greater than"). 不到 after 找, 看, 讀, 等, 得, 對, 拿, 收, 問, 選, 用
    or 輪 is "cannot" (找不到 150 公尺以內的地點, 得不到一頁) and never counts. On the
    English side "more than", "no more than", "fewer than", "greater than", "less
    than" and "within" count only when a number follows (digits, "$" and digits, or
    a number word, "one" included); "within" also before "a" or "an" and a unit of
    time (within an hour). "more than", "fewer than", "greater than" and "less than"
    right after "no" or "not" do not count as these forms. "or more", "or later",
    "or fewer", 至少, 最多, "at least" and "at most" always count, so 或更久 is "or
    longer", not "or more".
  - 不只 counts with 超過, as "more than N", only when a number follows it (不只一位
    is "more than one"): 不只看群組自己的 does not count. On the English side
    "more than once" also counts as "more than N", so 不只一次 (and 超過一次) may
    be "more than once" or "more than one time"; "once" alone or "at least once"
    fails. "twice" is not counted (see words), so 不只兩次 is "more than two
    times".
  - Hours: 點 right after 0 to 23 in digits (0 點, 13 點), with no digit, letter,
    period, comma or colon right before the digits, is an hour; so BACKUP-1.1 點
    (a tap) and 160 點 (a size) are not. On both sides H:00 or HH:00 with no digit,
    letter or : right before it and no digit or : right after it is the same hour,
    so the times inside `2026-10-27T04:00:00Z` stay digits. 午夜 and "midnight"
    (any case) are hour 0. "noon", 中午 and o'clock are not counted as hours.
  - Months: 1 月 to 12 月 (digits, optional spaces, 月, so N 個月 is not one)
    and the full English month names, capitalized (January to December), count
    as the same month on both sides; abbreviations (Jan, Oct) are not counted, so
    a month in prose is written out. A capitalized "May" that is not the month
    also counts as May.
  - Each side counts the Chinese and the English forms, numerals and quotes it
    holds, so Chinese data and English UI text left as they were count the same on
    both sides.
"""
import re
import subprocess
import sys
from collections import Counter
from pathlib import Path

REQUIREMENT = re.compile(r"^###\s+Requirement:\s+([A-Z][A-Z0-9]*-\d+\.\d+)(?:\s+\((manual|e2e android|e2e)\))?(?:\s|$)")
PREAMBLE = "(before the requirements)"
ID = re.compile(r"(?<![A-Za-z0-9])(?:[A-Z][A-Z0-9]*[-_]\d+[._]\d+(?![0-9])|ADR-\d{4}(?![0-9]))")
BACKTICK = re.compile(r"(`+)(.+?)\1")
HAN = r"㐀-䶿一-鿿豈-﫿\U00020000-\U0003134f"
HAN_CHAR = re.compile(f"[{HAN}]")
CHINESE_RUN = re.compile(f"[{HAN}　-〿＀-￯]+")
PLACEHOLDER = re.compile(r"<[^<>]*>")
SIGNS = "+-−"
DIGITS = re.compile(r"(?:(?<![0-9A-Za-z])[-+−])?(?<![0-9])[0-9]+(?:[.,][0-9]+)*")
ASCII_TOKEN = re.compile(r"[A-Za-z0-9]+(?:[.,][0-9]+)*")

ZH_DIGIT = {"〇": 0, "零": 0, "一": 1, "二": 2, "兩": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}
ZH_UNIT = {"十": 10, "百": 100, "千": 1000}
ZH_BIG = {"萬": 10_000, "億": 100_000_000}
ZH_NUM = "〇零一二兩三四五六七八九十百千萬億"
ZH_RUN = re.compile(f"[{ZH_NUM}]+")
NOT_NUMBERS = ["百分比", "百分之", "十六進位", "十進位", "二進位", "千分位", "四捨五入", "萬一"]
ZH_FRACTION = re.compile(f"[{ZH_NUM}]+分之[{ZH_NUM}]+")
ZH_ORDINAL = re.compile(f"第\\s*([{ZH_NUM}]+|[0-9]+(?:,[0-9]{{3}})*)((?:、[{ZH_NUM}]+)*)")
ZH_VERSION = re.compile(r"第\s*([0-9]+)\s*版")

EN_UNITS = ["zero", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten",
            "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"]
EN_TENS = {"twenty": 20, "thirty": 30, "forty": 40, "fifty": 50, "sixty": 60, "seventy": 70, "eighty": 80, "ninety": 90}
EN_WORD = {w: i for i, w in enumerate(EN_UNITS)} | EN_TENS
EN_ORD_UNITS = ["zeroth", "first", "second", "third", "fourth", "fifth", "sixth", "seventh", "eighth", "ninth", "tenth",
                "eleventh", "twelfth", "thirteenth", "fourteenth", "fifteenth", "sixteenth", "seventeenth",
                "eighteenth", "nineteenth"]
EN_ORD_TENS = {"twentieth": 20, "thirtieth": 30, "fortieth": 40, "fiftieth": 50, "sixtieth": 60,
               "seventieth": 70, "eightieth": 80, "ninetieth": 90}
EN_ORD = {w: i for i, w in enumerate(EN_ORD_UNITS)} | EN_ORD_TENS
TENS_ALT = "|".join(EN_TENS)
UNITS_ALT = "|".join(EN_UNITS[1:10])
WORD_ALT = "|".join(sorted(EN_WORD, key=len, reverse=True))
EN_NUMBER = re.compile(
    rf"\b(?:({TENS_ALT})-({UNITS_ALT})|({WORD_ALT}))(?:[ -](hundred|thousand))?\b|\b(hundred|thousand)\b",
    re.IGNORECASE)
ORD_ALT = "|".join(sorted(EN_ORD, key=len, reverse=True))
EN_ORDINAL = re.compile(rf"\b(?:({TENS_ALT})-({ORD_ALT})|({ORD_ALT}))\b", re.IGNORECASE)
EN_DIGIT_ORDINAL = re.compile(r"(?<![0-9.,])([0-9]+(?:,[0-9]{3})*)(?:st|nd|rd|th)\b")
EN_TIME_SECOND = re.compile(r"(\b(?:[0-9][0-9.,]*|a|one|per|each|every)\s+)second\b", re.IGNORECASE)
EN_FRACTION = re.compile(
    rf"\b(?:a|one|{UNITS_ALT})[ -](?:half|halves|thirds?|quarters?|fourths?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?)\b",
    re.IGNORECASE)

MONTH_NAMES = ["January", "February", "March", "April", "May", "June", "July", "August", "September",
               "October", "November", "December"]
ZH_HOUR = re.compile(r"(?<![0-9A-Za-z.,:])(1[0-9]|2[0-3]|0?[0-9])\s*點")
EN_HOUR = re.compile(r"(?<![0-9A-Za-z:])(1[0-9]|2[0-3]|0?[0-9]):00(?![0-9:])")
MIDNIGHT = re.compile(r"午夜|\bmidnight\b", re.IGNORECASE)
ZH_MONTH = re.compile(r"(?<![0-9.,])(1[0-2]|0?[1-9])\s*月")
EN_MONTH = re.compile(rf"\b(?:{'|'.join(MONTH_NAMES)})\b")

ZH_NUM_AFTER = f"\\s*(?=[0-9{ZH_NUM}])"
ZH_OF = f"(?:[{HAN}]{{1,4}}的)?"  # 超過寬度的 60% is "more than 60% of the width"
CANNOT = "找看讀等得對拿收問選用輪"  # V不到 is "cannot V": 找不到 150 公尺以內的地點, 得不到一頁
ZH_QUANTITY = (f"[0-9{ZH_NUM}]\\s*"
               r"(?:%|[A-Za-z]+|毫秒|秒鐘|分鐘|小時|星期|個月|公尺|公里|[秒天日週年位個筆項次列塊段份張則])?\s*"
               r"(?:漢字|字元)?\s*(?:（[^（）\n]*）)?\s*")
ZH_FEWER = f"(?:(?<![{CANNOT}])不到|(?<!不)少於|不滿)"
ZH_TIME_WITHIN = re.compile(f"(?<!同)[0-9{ZH_NUM}]\\s*(?:毫秒|秒鐘|秒|分鐘|小時|天|日|週|星期|個月|年)之?內(?![容建部側存])")
EN_NUM_AFTER = rf"\s+(?=\$?[0-9]|(?:{WORD_ALT}|hundred|thousand)\b)"
EN_TIME_UNIT = r"(?:millisecond|second|minute|hour|day|week|month|year)s?\b"


class Either:
    """A regex-like object whose findall counts the matches of several regexes."""

    def __init__(self, *regexes):
        self.regexes = regexes

    def findall(self, text):
        return [m for regex in self.regexes for m in regex.findall(text)]

    def finditer(self, text):
        return [m for regex in self.regexes for m in regex.finditer(text)]


class NotAfter:
    """A regex-like object whose findall skips the matches that `before` ends right before."""

    def __init__(self, regex, before):
        self.regex, self.before = regex, before

    def findall(self, text):
        return [m.group() for m in self.regex.finditer(text) if not self.before.search(text[:m.start()])]


BOUNDARY = {
    "N 以上 / N or more, or later": [re.compile(f"{ZH_QUANTITY}以上"), re.compile(r"\bor (?:more|later)\b", re.IGNORECASE)],
    "N 以下 / N or fewer": [re.compile(f"{ZH_QUANTITY}以下"), re.compile(r"\bor fewer\b", re.IGNORECASE)],
    "超過 N, 不只 N / more than N": [Either(re.compile(f"(?<!不)超過{ZH_OF}{ZH_NUM_AFTER}"),
                                         re.compile(f"不只{ZH_NUM_AFTER}")),
                                  re.compile(rf"(?<!\bno )(?<!\bnot )\bmore than(?:{EN_NUM_AFTER}|\s+once\b)", re.IGNORECASE)],
    "不超過 N / no more than N": [re.compile(f"不超過{ZH_OF}{ZH_NUM_AFTER}"),
                               re.compile(rf"\bno more than{EN_NUM_AFTER}", re.IGNORECASE)],
    "N 以內, N 秒內 / within N": [NotAfter(Either(re.compile(f"{ZH_QUANTITY}以內"), ZH_TIME_WITHIN),
                                       re.compile(f"{ZH_FEWER}\\s*[0-9{ZH_NUM},.]*$")),
                              re.compile(rf"\bwithin(?:{EN_NUM_AFTER}|\s+an?\s+{EN_TIME_UNIT})", re.IGNORECASE)],
    "不到 N, 少於 N, 不滿 N / fewer than N": [re.compile(f"{ZH_FEWER}{ZH_NUM_AFTER}"),
                                         re.compile(rf"(?<!\bno )(?<!\bnot )\bfewer than{EN_NUM_AFTER}", re.IGNORECASE)],
    "大於 N / greater than N": [re.compile(f"(?<!不)大於{ZH_NUM_AFTER}"),
                              re.compile(rf"(?<!\bno )(?<!\bnot )\bgreater than{EN_NUM_AFTER}", re.IGNORECASE)],
    "小於 N / less than N": [re.compile(f"(?<!不)小於{ZH_NUM_AFTER}"),
                           re.compile(rf"(?<!\bno )(?<!\bnot )\bless than{EN_NUM_AFTER}", re.IGNORECASE)],
    "至少 / at least": [re.compile("至少"), re.compile(r"\bat least\b", re.IGNORECASE)],
    "最多 / at most": [re.compile("最多"), re.compile(r"\bat most\b", re.IGNORECASE)],
}
EARS = re.compile(r"\b(SHALL|WHEN|WHILE|IF|THEN|WHERE)\b")


def split_units(text):
    """[(key, lines, index of the unit's first line)]: the preamble, then one unit per requirement heading."""
    units, key, lines, start = [], PREAMBLE, [], 0
    for number, line in enumerate(text.splitlines()):
        match = REQUIREMENT.match(line)
        if match:
            units.append((key, lines, start))
            key, lines, start = match.group(1), [], number
        lines.append(line)
    units.append((key, lines, start))
    return units


def zh_value(run):
    """The values of a run of Chinese numerals: one number, or one per character."""
    chars = list(run)
    if any(a in ZH_DIGIT and b in ZH_DIGIT and a not in "〇零" for a, b in zip(chars, chars[1:])):
        return [ZH_DIGIT.get(c, ZH_UNIT.get(c, ZH_BIG.get(c))) for c in chars]
    total, section, digit = 0, 0, None
    for c in chars:
        if c in ZH_DIGIT:
            digit = ZH_DIGIT[c]
        elif c in ZH_UNIT:
            section += (1 if digit is None else digit) * ZH_UNIT[c]
            digit = None
        else:
            total += (section + (digit or 0)) * ZH_BIG[c] if (section or digit) else ZH_BIG[c]
            section, digit = 0, None
    return [total + section + (digit or 0)]


def en_value(match):
    tens, unit, word, scale, bare = match.groups()
    if bare:
        return {"hundred": 100, "thousand": 1000}[bare.lower()]
    value = EN_TENS[tens.lower()] + EN_UNITS.index(unit.lower()) if tens else EN_WORD[word.lower()]
    if scale:
        value *= {"hundred": 100, "thousand": 1000}[scale.lower()]
    return value


def numbers(text):
    """(digit runs, cardinal values >= 2, ordinal values >= 2) written in the text."""
    ordinals, cardinals = Counter(), Counter()
    for word in NOT_NUMBERS:
        text = text.replace(word, " ")
    text = ZH_FRACTION.sub(" ", text)
    text = EN_FRACTION.sub(" ", text)
    text = EN_TIME_SECOND.sub(r"\1 ", text)
    hours = Counter()

    def hour(match):
        hours[f"{int(match.group(1))}:00" if match.lastindex else "0:00"] += 1
        return " "
    text = MIDNIGHT.sub(hour, EN_HOUR.sub(hour, ZH_HOUR.sub(hour, text)))
    months = Counter(MONTH_NAMES[int(m.group(1)) - 1] for m in ZH_MONTH.finditer(text))
    months.update(EN_MONTH.findall(text))
    text = EN_MONTH.sub(" ", ZH_MONTH.sub(" ", text))

    def zh_ordinal(match):
        first = match.group(1)
        values = [int(first.replace(",", ""))] if first[0].isdigit() else zh_value(first)
        for more in filter(None, match.group(2).split("、")):
            values += zh_value(more)
        ordinals.update(v for v in values if v >= 2)
        return f" {first} " if "," in first else " "
    text = ZH_VERSION.sub(r" \1 ", text)
    text = ZH_ORDINAL.sub(zh_ordinal, text)

    def en_ordinal(match):
        tens, unit, word = match.groups()
        value = EN_TENS[tens.lower()] + EN_ORD[unit.lower()] if tens else EN_ORD[word.lower()]
        if value >= 2:
            ordinals[value] += 1
        return " "
    text = EN_ORDINAL.sub(en_ordinal, text)

    def digit_ordinal(match):
        value = int(match.group(1).replace(",", ""))
        if value >= 2:
            ordinals[value] += 1
        return f" {match.group(1)} " if "," in match.group(1) else " "
    text = EN_DIGIT_ORDINAL.sub(digit_ordinal, text)

    for match in ZH_RUN.finditer(text):
        cardinals.update(v for v in zh_value(match.group()) if v >= 2)
    for match in EN_NUMBER.finditer(text):
        value = en_value(match)
        if value >= 2:
            cardinals[value] += 1
    return Counter(DIGITS.findall(text)) + months + hours, cardinals, ordinals


def digit_value(run):
    bare = run.lstrip(SIGNS).replace(",", "")
    try:
        return abs(float(bare)) if "." in bare else abs(int(bare))
    except ValueError:
        return run


def quotes(line):
    """The quotes on a line outside backticks, as scanned in the docstring."""
    found, plain = [], BACKTICK.sub(lambda m: " " * len(m.group()), line)
    i = 0
    while i < len(plain):
        c = plain[i]
        if c == '"':
            end = plain.find('"', i + 1)
            if end < 0:
                found.append(None)
                return found
            found.append(plain[i + 1:end])
            i = end + 1
        elif c == "「":
            depth, j = 0, i
            while j < len(plain):
                depth += {"「": 1, "」": -1}.get(plain[j], 0)
                if depth == 0:
                    break
                j += 1
            if j == len(plain):
                j = plain.find("」", i + 1)
                if j < 0:
                    found.append(None)
                    return found
            found.append(plain[i + 1:j])
            i = j + 1
        else:
            i += 1
    return found


def chinese_placeholders(text):
    return [m.group() for m in PLACEHOLDER.finditer(text) if HAN_CHAR.search(m.group())]


def pattern(text):
    """A regex matching text with each <...> placeholder holding Chinese as a capturing wildcard."""
    parts, last = [], 0
    for match in PLACEHOLDER.finditer(text):
        if not HAN_CHAR.search(match.group()):
            continue
        parts += [re.escape(text[last:match.start()]), r"(<[^<>]+>)"]
        last = match.end()
    parts.append(re.escape(text[last:]))
    return re.compile("".join(parts), re.DOTALL)


def keeps_tokens(placeholder, rendering):
    """Every ASCII word and number of a Chinese placeholder is a word of its rendering."""
    for token in ASCII_TOKEN.findall(placeholder):
        if not re.search(rf"(?<![A-Za-z0-9]){re.escape(token)}(?:s|'s)?(?![A-Za-z0-9])", rendering):
            return False
    return True


def match_up(zh_items, en_items):
    """Pair each Chinese item with an English one it matches.

    Returns (unmatched zh, unmatched en, [(Chinese placeholder, rendering)]). An item
    with placeholders holding Chinese matches an English item that differs only
    inside them; among several, the first whose renderings keep their ASCII words.
    """
    left = list(en_items)
    missing, pairs = [], []
    for item in zh_items:
        holders = chinese_placeholders(item)
        if item in left:
            left.remove(item)
            pairs += [(h, h) for h in holders]
            continue
        if not holders:
            missing.append(item)
            continue
        regex = pattern(item)
        hits = [(other, regex.fullmatch(other)) for other in left]
        hits = [(other, m.groups()) for other, m in hits if m]
        if not hits:
            missing.append(item)
            continue
        other, renderings = next((h for h in hits if all(map(keeps_tokens, holders, h[1]))), hits[0])
        left.remove(other)
        pairs += list(zip(holders, renderings))
    return missing, left, pairs


def shape(line):
    stripped = line.strip()
    if not stripped:
        return "blank"
    match = REQUIREMENT.match(line)
    if match:
        return f"requirement {match.group(1)} {match.group(2) or ''}".strip()
    match = re.match(r"^(#+)\s", line)
    if match:
        return f"h{len(match.group(1))}" + (" scenario" if stripped.startswith("#### Scenario:") else "")
    match = re.match(r"^(\s*)[-*+]\s+(\*\*[A-Z]+\*\*)?", line)
    if match:
        return f"bullet{len(match.group(1))} {match.group(2) or ''}".strip()
    if re.match(r"^\s*\d+\.\s", line):
        return "numbered"
    if stripped.startswith("|"):
        return f"table {stripped.count('|')}"
    if stripped.startswith("```"):
        return "fence"
    return "text"


def short(text, width=90):
    text = text.strip()
    return text if len(text) <= width else text[:width - 1] + "…"


def diff(zh, en):
    out = []
    for key in sorted(set(zh) | set(en), key=str):
        if zh[key] != en[key]:
            out.append(f"{key}: {zh[key]} in Chinese, {en[key]} in English")
    return "; ".join(out)


def token_checks(zh_lines, en_lines):
    """(failures, changed quotes, placeholder pairs) of the ids to EARS checks over these lines."""
    failures, changed = [], []
    zh_text, en_text = "\n".join(zh_lines), "\n".join(en_lines)

    zh_ids, en_ids = Counter(ID.findall(zh_text)), Counter(ID.findall(en_text))
    if zh_ids != en_ids:
        failures.append(f"ids: {diff(zh_ids, en_ids)}")

    zh_digits, zh_cardinals, zh_ordinals = numbers(zh_text)
    en_digits, en_cardinals, en_ordinals = numbers(en_text)
    missing = zh_digits - en_digits
    if missing:
        failures.append(f"numbers: {', '.join(sorted(missing.elements()))} missing or changed in English")
    for run in (en_digits - zh_digits).elements():
        en_cardinals[digit_value(run)] += 1
    if zh_cardinals != en_cardinals:
        failures.append(f"words: {diff(zh_cardinals, en_cardinals)}")
    if zh_ordinals != en_ordinals:
        failures.append(f"words (ordinals): {diff(zh_ordinals, en_ordinals)}")

    zh_ticks = [m.group(2) for m in BACKTICK.finditer(zh_text)]
    en_ticks = [m.group(2) for m in BACKTICK.finditer(en_text)]
    gone, extra, pairs = match_up(zh_ticks, en_ticks)
    for item in gone:
        failures.append(f"backticks: `{short(item)}` missing or changed in English")
    for item in extra:
        failures.append(f"backticks: `{short(item)}` added in English")

    zh_quotes = [q for line in zh_lines for q in quotes(line)]
    en_quotes = [q for line in en_lines for q in quotes(line)]
    if None in zh_quotes or None in en_quotes:
        failures.append("quotes: a quote is never closed")
    zh_quotes = [q for q in zh_quotes if q is not None]
    en_quotes = [q for q in en_quotes if q is not None]
    if len(zh_quotes) != len(en_quotes):
        failures.append(f"quotes: {len(zh_quotes)} in Chinese, {len(en_quotes)} in English")
    described = [q for q in zh_quotes if HAN_CHAR.search(PLACEHOLDER.sub("", q))]
    exact = [q for q in zh_quotes if q not in described]
    gone, extra, quote_pairs = match_up(exact, en_quotes)
    pairs += quote_pairs
    for item in gone:
        failures.append(f"quotes: 「{short(item)}」 missing or changed in English")
    gone, extra, _ = match_up(described, extra)
    if len(gone) == len(extra):
        changed += [f"「{short(a, 60)}」 → \"{short(b, 60)}\"" for a, b in zip(gone, extra)]
    else:
        changed += [f"「{short(a, 60)}」 changed" for a in gone]
        changed += [f"\"{short(b, 60)}\" is new" for b in extra]

    for name, (zh_form, en_form) in BOUNDARY.items():
        zh_count = len(zh_form.findall(zh_text)) + len(en_form.findall(zh_text))
        en_count = len(zh_form.findall(en_text)) + len(en_form.findall(en_text))
        if zh_count != en_count:
            failures.append(f"boundary: {name}: {zh_count} in Chinese, {en_count} in English")

    zh_ears, en_ears = Counter(EARS.findall(zh_text)), Counter(EARS.findall(en_text))
    if zh_ears != en_ears:
        failures.append(f"structure: EARS keywords {diff(zh_ears, en_ears)}")
    return failures, changed, pairs


def compare_unit(zh_lines, en_lines, first_line=0):
    """(failures, changed quotes, Chinese runs, placeholder pairs) for one translated unit.

    Placeholder pairs are (Chinese placeholder, rendering, file line number or None).
    """
    failures, unit_changed, unit_pairs = token_checks(zh_lines, en_lines)
    pairs = [(zh, en, None) for zh, en in unit_pairs]
    changed = unit_changed

    zh_shapes, en_shapes = [shape(l) for l in zh_lines], [shape(l) for l in en_lines]
    if zh_shapes != en_shapes:
        at = next((i for i, (a, b) in enumerate(zip(zh_shapes, en_shapes)) if a != b), min(len(zh_shapes), len(en_shapes)))
        zh_at = zh_lines[at] if at < len(zh_lines) else "(end)"
        en_at = en_lines[at] if at < len(en_lines) else "(end)"
        failures.append(f"structure: line {first_line + at + 1} is {short(zh_at, 60)!r} in Chinese, {short(en_at, 60)!r} in English"
                        f" ({len(zh_lines)} and {len(en_lines)} lines in the unit)")
    else:
        changed, pairs = [], []
        for at, (zh_line, en_line) in enumerate(zip(zh_lines, en_lines)):
            if zh_line == en_line:
                continue
            number = first_line + at + 1
            line_failures, line_changed, line_pairs = token_checks([zh_line], [en_line])
            failures += [f"line {number} {f}" for f in line_failures]
            changed += line_changed
            pairs += [(zh, en, number) for zh, en in line_pairs]

    chinese = list(dict.fromkeys(m.group() for m in CHINESE_RUN.finditer("\n".join(en_lines))))
    return failures, changed, chinese, pairs


def compare(ref, path):
    try:
        zh = subprocess.run(["git", "show", f"{ref}:{path}"], check=True, capture_output=True, text=True).stdout
        en = Path(path).read_text(encoding="utf-8")
    except (subprocess.CalledProcessError, OSError) as err:
        print(f"{path}: cannot read: {getattr(err, 'stderr', '') or err}".strip())
        return None
    zh_units, en_units = split_units(zh), split_units(en)
    failures, changed, chinese, pairs = [], [], [], []
    zh_keys, en_keys = [k for k, _, _ in zh_units], [k for k, _, _ in en_units]
    zh_count, en_count = Counter(zh_keys), Counter(en_keys)
    for key in dict.fromkeys(zh_keys + en_keys):
        if not en_count[key]:
            failures.append((key, "structure: requirement missing in English"))
        elif not zh_count[key]:
            failures.append((key, "structure: requirement added in English"))
        elif zh_count[key] != en_count[key]:
            failures.append((key, f"structure: unit appears {zh_count[key]} times in Chinese, {en_count[key]} in English"))
    if zh_keys != en_keys and zh_count == en_count:
        failures.append(("(file)", "structure: requirements in another order"))
    en_by_key = {}
    for key, lines, start in en_units:
        en_by_key.setdefault(key, []).append((lines, start))
    translated = 0
    for key, zh_lines, _ in zh_units:
        if not en_by_key.get(key):
            continue
        en_lines, start = en_by_key[key].pop(0)
        if en_lines == zh_lines:
            continue
        translated += 1
        unit_failures, unit_changed, unit_chinese, unit_pairs = compare_unit(zh_lines, en_lines, start)
        failures += [(key, f) for f in unit_failures]
        changed += [(key, c) for c in unit_changed]
        chinese += [(key, c) for c in unit_chinese]
        pairs += [(key, zh_holder, en_holder, number) for zh_holder, en_holder, number in unit_pairs]

    renderings = {}
    for key, zh_holder, en_holder, number in pairs:
        renderings.setdefault(zh_holder, {}).setdefault(en_holder, []).append(f"{key}" + (f" line {number}" if number else ""))
        if not keeps_tokens(zh_holder, en_holder):
            where = f"line {number} " if number else ""
            failures.append((key, f"{where}placeholders: {zh_holder} → {en_holder} drops an ASCII word or number"))
    for zh_holder, by_rendering in renderings.items():
        if len(by_rendering) > 1:
            listed = "; ".join(f"{en} at {', '.join(places)}" for en, places in by_rendering.items())
            failures.append(("(file)", f"placeholders: {zh_holder} has {len(by_rendering)} renderings: {listed}"))

    print(f"{path}: {len(zh_units)} units, {translated} translated, {len(zh_units) - translated} as they were")
    for key, failure in failures:
        print(f"  FAIL {key} {failure}")
    if changed:
        print("  quotes whose text changed (check each was a description, not UI text or data):")
        for key, item in changed:
            print(f"    {key}: {item}")
    if chinese:
        print("  Chinese left in the English (check each is data):")
        by_key = {}
        for key, run in chinese:
            by_key.setdefault(key, []).append(run)
        for key, runs in by_key.items():
            print(f"    {key}: {' | '.join(runs)}")
    if renderings:
        print("  placeholder renderings (check each once):")
        for zh_holder, by_rendering in renderings.items():
            for en_holder, places in by_rendering.items():
                print(f"    {zh_holder} → {en_holder} ({len(places)}: {', '.join(dict.fromkeys(p.split(' line ')[0] for p in places))})")
    return not failures


def main(argv):
    if len(argv) < 3:
        print(__doc__.split("\n\n")[1])
        return 2
    results = [compare(argv[1], path) for path in argv[2:]]
    if None in results:
        return 2
    ok = all(results)
    print("compare-translation: " + ("OK" if ok else "FAIL"))
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv))
