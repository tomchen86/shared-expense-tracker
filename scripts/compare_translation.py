#!/usr/bin/env python3
"""Compare a translated spec with its Chinese version, requirement by requirement (#396).

  python3 scripts/compare_translation.py <git ref> <spec path>...

Each spec path is read twice: as `git show <ref>:<path>` (the Chinese) and from
the working tree (the translation). Requirements are paired by their ID; the text
before the first requirement (title, Purpose and its definitions) is one more
unit. A unit left exactly as it was is not translated yet and passes, so a spec
that is only partly translated can be checked. Exits 1 on any failure, 2 when a
file cannot be read.

Failures, for each unit:
  ids        every ID-shaped citation (LEDGER-2.1, LEDGER_2_1, ADR-0002), with the
             same count on both sides.
  numbers    every run of ASCII digits on the Chinese side (1,000 and 6.2 are one
             run each) is still there, unchanged.
  words      Chinese numerals of two or more (兩個, 三支, 二十七) and ordinals (第二)
             against English number words (two, twenty-seven), ordinals (second,
             3rd), and digits the translation added. So 兩 written as "both",
             "twice" or "a pair" fails.
  backticks  the same `...` spans, unchanged, except that a <...> placeholder
             holding Chinese may be translated.
  quotes     the same number of quotes; each quote with no Chinese outside its
             <...> placeholders (UI text, English data) is still there, with every
             <...> masked. A quote with Chinese that changed is printed instead of
             failing: the reviewer checks it was a description, not UI text or data.
  boundary   the count of each form, Chinese and English together, is the same on
             both sides: N 以上 / "or more", "or later"; 超過 N / "more than N";
             不超過 N / "no more than N"; 以內 / "within N"; 不到 N / "fewer than N";
             至少 / "at least"; 最多 / "at most".
  structure  the same requirements in the same order, and in each unit the same
             lines in the same order: blank lines, heading levels, requirement
             headings with their ID and marker, scenario headings, bullets with
             their **WHEN**/**THEN** keyword, and the same count of each EARS
             keyword (SHALL, WHEN, WHILE, IF, THEN, WHERE).

Printed, not failures: quotes whose text changed, and every run of Chinese left in
a translated unit, so the reviewer can check each one is data.

Quotes: 「...」 becomes "..." in English. A line is scanned left to right outside
backticks, and whichever opener comes first starts a quote: a straight " runs to
the next ", and 「 runs to its matching 」 counting nested 「」, so "「家」用品" and
「「家」用品」 both hold 「家」用品. When the 」 never balances (「「」, a quote of the
bracket itself), the 「 runs to the first 」. Data that holds a straight " keeps
its 「」 in English.

Edge cases decided here:
  - 一 and 第一 are not counted, nor "one", "first" and "1st": English writes "a",
    "one", "the first" or "once" for them, and 最前面 is also "the first".
    零 and "zero" are not counted either.
  - A numeral inside a word is still a number (三個, 十分鐘, 二十一個), except in
    these words, which are removed before counting: 百分比, 百分之 (the numeral
    after it is counted), 十六進位, 十進位, 二進位, 千分位, 四捨五入, 萬一. A
    fraction (三分之一, "a third", "two thirds") is removed on both sides.
  - Numerals that do not form one number (三四, 一一) count one by one.
  - 第 followed by a numeral or digits is an ordinal, and so is each numeral that
    follows it after 、 (第二、四 is second and fourth). "second" after a number,
    "a", "one", "per", "each" or "every" is the unit of time, not an ordinal.
  - 超過, 不超過 and 不到 count only when a number follows them (digits or a
    Chinese numeral, after optional spaces): 找不到, 超過上限 and 超過 SHELL-6.1
    do not. On the English side "more than", "no more than", "fewer than" and
    "within" count only when a number follows (digits, "$" and digits, or a number
    word, "one" included). 以上, 至少 and 最多 always count; every 以上 in the
    specs follows a number.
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
HAN = r"㐀-䶿一-鿿豈-﫿\U00020000-\U0003134f"
HAN_CHAR = re.compile(f"[{HAN}]")
CHINESE_RUN = re.compile(f"[{HAN}　-〿＀-￯]+")
PLACEHOLDER = re.compile(r"<[^<>]*>")
DIGITS = re.compile(r"(?<![0-9])[0-9]+(?:[.,][0-9]+)*")

ZH_DIGIT = {"〇": 0, "零": 0, "一": 1, "二": 2, "兩": 2, "三": 3, "四": 4, "五": 5, "六": 6, "七": 7, "八": 8, "九": 9}
ZH_UNIT = {"十": 10, "百": 100, "千": 1000}
ZH_BIG = {"萬": 10_000, "億": 100_000_000}
ZH_NUM = "〇零一二兩三四五六七八九十百千萬億"
ZH_RUN = re.compile(f"[{ZH_NUM}]+")
NOT_NUMBERS = ["百分比", "百分之", "十六進位", "十進位", "二進位", "千分位", "四捨五入", "萬一"]
ZH_FRACTION = re.compile(f"[{ZH_NUM}]+分之[{ZH_NUM}]+")
ZH_ORDINAL = re.compile(f"第\\s*([{ZH_NUM}]+|[0-9]+)((?:、[{ZH_NUM}]+)*)")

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
EN_DIGIT_ORDINAL = re.compile(r"(?<![0-9.,])([0-9]+)(?:st|nd|rd|th)\b")
EN_TIME_SECOND = re.compile(r"(\b(?:[0-9][0-9.,]*|a|one|per|each|every)\s+)second\b", re.IGNORECASE)
EN_FRACTION = re.compile(
    rf"\b(?:a|one|{UNITS_ALT})[ -](?:half|halves|thirds?|quarters?|fourths?|fifths?|sixths?|sevenths?|eighths?|ninths?|tenths?)\b",
    re.IGNORECASE)

ZH_NUM_AFTER = f"\\s*(?=[0-9{ZH_NUM}])"
EN_NUM_AFTER = rf"\s+(?=\$?[0-9]|(?:{WORD_ALT}|hundred|thousand)\b)"
BOUNDARY = {
    "N 以上 / or more, or later": [re.compile("以上"), re.compile(r"\bor (?:more|later)\b", re.IGNORECASE)],
    "超過 N / more than N": [re.compile(f"(?<!不)超過{ZH_NUM_AFTER}"),
                           re.compile(rf"(?<!\bno )\bmore than{EN_NUM_AFTER}", re.IGNORECASE)],
    "不超過 N / no more than N": [re.compile(f"不超過{ZH_NUM_AFTER}"),
                               re.compile(rf"\bno more than{EN_NUM_AFTER}", re.IGNORECASE)],
    "N 以內 / within N": [re.compile("以內"), re.compile(rf"\bwithin{EN_NUM_AFTER}", re.IGNORECASE)],
    "不到 N / fewer than N": [re.compile(f"不到{ZH_NUM_AFTER}"),
                            re.compile(rf"\bfewer than{EN_NUM_AFTER}", re.IGNORECASE)],
    "至少 / at least": [re.compile("至少"), re.compile(r"\bat least\b", re.IGNORECASE)],
    "最多 / at most": [re.compile("最多"), re.compile(r"\bat most\b", re.IGNORECASE)],
}
EARS = re.compile(r"\b(SHALL|WHEN|WHILE|IF|THEN|WHERE)\b")


def split_units(text):
    """[(key, lines)]: the preamble, then one unit per requirement heading."""
    units, key, lines = [], PREAMBLE, []
    for line in text.splitlines():
        match = REQUIREMENT.match(line)
        if match:
            units.append((key, lines))
            key, lines = match.group(1), []
        lines.append(line)
    units.append((key, lines))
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

    def zh_ordinal(match):
        first = match.group(1)
        values = [int(first)] if first.isdigit() else zh_value(first)
        for more in filter(None, match.group(2).split("、")):
            values += zh_value(more)
        ordinals.update(v for v in values if v >= 2)
        return " "
    text = ZH_ORDINAL.sub(zh_ordinal, text)

    def en_ordinal(match):
        tens, unit, word = match.groups()
        value = EN_TENS[tens.lower()] + EN_ORD[unit.lower()] if tens else EN_ORD[word.lower()]
        if value >= 2:
            ordinals[value] += 1
        return " "
    text = EN_ORDINAL.sub(en_ordinal, text)

    def digit_ordinal(match):
        if int(match.group(1)) >= 2:
            ordinals[int(match.group(1))] += 1
        return " "
    text = EN_DIGIT_ORDINAL.sub(digit_ordinal, text)

    for match in ZH_RUN.finditer(text):
        cardinals.update(v for v in zh_value(match.group()) if v >= 2)
    for match in EN_NUMBER.finditer(text):
        value = en_value(match)
        if value >= 2:
            cardinals[value] += 1
    return Counter(DIGITS.findall(text)), cardinals, ordinals


def digit_value(run):
    try:
        return float(run.replace(",", "")) if "." in run else int(run.replace(",", ""))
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


def pattern(text, only_chinese):
    """A regex matching text with its <...> placeholders (or only those holding Chinese) as wildcards."""
    parts, last = [], 0
    for match in PLACEHOLDER.finditer(text):
        if only_chinese and not HAN_CHAR.search(match.group()):
            continue
        parts += [re.escape(text[last:match.start()]), r"<[^<>]+>"]
        last = match.end()
    parts.append(re.escape(text[last:]))
    return re.compile("".join(parts), re.DOTALL)


def match_up(zh_items, en_items, only_chinese):
    """Pair each Chinese item with an English one it matches; return (unmatched zh, unmatched en)."""
    left = list(en_items)
    missing = []
    for item in zh_items:
        if item in left:
            left.remove(item)
            continue
        regex = pattern(item, only_chinese)
        hit = next((other for other in left if regex.fullmatch(other)), None)
        if hit is None:
            missing.append(item)
        else:
            left.remove(hit)
    return missing, left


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


def compare_unit(zh_lines, en_lines):
    """(failures, changed quotes, Chinese runs) for one translated unit."""
    failures, changed, chinese = [], [], []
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
    gone, extra = match_up(zh_ticks, en_ticks, only_chinese=True)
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
    gone, extra = match_up(zh_quotes, en_quotes, only_chinese=False)
    described = [q for q in gone if HAN_CHAR.search(PLACEHOLDER.sub("", q))]
    for item in gone:
        if item not in described:
            failures.append(f"quotes: 「{short(item)}」 missing or changed in English")
    if len(described) == len(extra):
        changed += [f"「{short(a, 60)}」 → \"{short(b, 60)}\"" for a, b in zip(described, extra)]
    else:
        changed += [f"「{short(a, 60)}」 changed" for a in described]
        changed += [f"\"{short(b, 60)}\" is new" for b in extra]

    for name, (zh_form, en_form) in BOUNDARY.items():
        zh_count = len(zh_form.findall(zh_text)) + len(en_form.findall(zh_text))
        en_count = len(zh_form.findall(en_text)) + len(en_form.findall(en_text))
        if zh_count != en_count:
            failures.append(f"boundary: {name}: {zh_count} in Chinese, {en_count} in English")

    zh_shapes, en_shapes = [shape(l) for l in zh_lines], [shape(l) for l in en_lines]
    if zh_shapes != en_shapes:
        at = next((i for i, (a, b) in enumerate(zip(zh_shapes, en_shapes)) if a != b), min(len(zh_shapes), len(en_shapes)))
        zh_at = zh_lines[at] if at < len(zh_lines) else "(end)"
        en_at = en_lines[at] if at < len(en_lines) else "(end)"
        failures.append(f"structure: line {at + 1} of the unit is {short(zh_at, 60)!r} in Chinese, {short(en_at, 60)!r} in English"
                        f" ({len(zh_lines)} and {len(en_lines)} lines)")
    zh_ears, en_ears = Counter(EARS.findall(zh_text)), Counter(EARS.findall(en_text))
    if zh_ears != en_ears:
        failures.append(f"structure: EARS keywords {diff(zh_ears, en_ears)}")

    for run in dict.fromkeys(m.group() for m in CHINESE_RUN.finditer(en_text)):
        chinese.append(run)
    return failures, changed, chinese


def compare(ref, path):
    try:
        zh = subprocess.run(["git", "show", f"{ref}:{path}"], check=True, capture_output=True, text=True).stdout
        en = Path(path).read_text(encoding="utf-8")
    except (subprocess.CalledProcessError, OSError) as err:
        print(f"{path}: cannot read: {getattr(err, 'stderr', '') or err}".strip())
        return None
    zh_units, en_units = split_units(zh), split_units(en)
    failures, changed, chinese = [], [], []
    zh_keys, en_keys = [k for k, _ in zh_units], [k for k, _ in en_units]
    if zh_keys != en_keys:
        for key in [k for k in zh_keys if k not in en_keys]:
            failures.append((key, "structure: requirement missing in English"))
        for key in [k for k in en_keys if k not in zh_keys]:
            failures.append((key, "structure: requirement added in English"))
        if sorted(zh_keys) == sorted(en_keys):
            failures.append(("(file)", "structure: requirements in another order"))
    en_by_key = {}
    for key, lines in en_units:
        en_by_key.setdefault(key, []).append(lines)
    translated = 0
    for key, zh_lines in zh_units:
        if not en_by_key.get(key):
            continue
        en_lines = en_by_key[key].pop(0)
        if en_lines == zh_lines:
            continue
        translated += 1
        unit_failures, unit_changed, unit_chinese = compare_unit(zh_lines, en_lines)
        failures += [(key, f) for f in unit_failures]
        changed += [(key, c) for c in unit_changed]
        chinese += [(key, c) for c in unit_chinese]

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
