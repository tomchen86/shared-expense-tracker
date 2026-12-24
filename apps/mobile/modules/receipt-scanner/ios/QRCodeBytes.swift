import CoreImage

extension CIQRCodeDescriptor {
  /// The bytes that are in the code, exactly (ADR-0089): as a text, Core Image loses some of them.
  /// Throws when they cannot all be had, and never gives part of a code.
  func bytes() throws -> Data {
    // A code may be full without a mark at its end, so only its length shows that it is all there.
    guard errorCorrectedPayload.count == wordCounts[errorCorrectionLevel]?[symbolVersion - 1] else {
      throw NotReadable()
    }
    var words = Words(errorCorrectedPayload)
    /// How many bits a count has, by the code's size.
    func bits(_ small: Int, _ middle: Int, _ large: Int) -> Int {
      symbolVersion < 10 ? small : symbolVersion < 27 ? middle : large
    }
    var bytes = Data()
    while words.bitsLeft >= 4 {
      switch try words.next(4) {
      case 0: return bytes
      case 1:
        let count = try words.next(bits(10, 12, 14))
        bytes += try words.characters(count, among: characters.prefix(10), groups: [4, 7, 10])
      case 2:
        let count = try words.next(bits(9, 11, 13))
        bytes += try words.characters(count, among: characters[...], groups: [6, 11])
      case 4:
        for _ in 0..<(try words.next(bits(8, 16, 16))) { bytes.append(UInt8(try words.next(8))) }
      case 8:
        // Kanji, in Shift JIS.
        for _ in 0..<(try words.next(bits(8, 10, 12))) {
          let value = try words.next(13)
          let kanji = (value / 0xC0) << 8 + value % 0xC0
          let place = kanji + (kanji < 0x1F00 ? 0x8140 : 0xC140)
          bytes += [UInt8(place >> 8), UInt8(place & 0xFF)]
        }
      // What only says something of the code or of the bytes in it: which of several codes it is,
      // that they follow GS1's rules or another body's, and their encoding.
      case 3: _ = try words.next(16)
      case 5: break
      case 9: _ = try words.next(8)
      case 7:
        let first = try words.next(8)
        _ = try words.next(first < 0x80 ? 0 : first < 0xC0 ? 8 : 16)
      default: throw NotReadable()
      }
    }
    return bytes
  }
}

private struct NotReadable: Error {}

/// The words of a code, read a few bits at a time.
private struct Words {
  private let words: [UInt8]
  private var at = 0

  init(_ words: Data) {
    self.words = [UInt8](words)
  }

  var bitsLeft: Int { words.count * 8 - at }

  mutating func next(_ bits: Int) throws -> Int {
    guard bits <= bitsLeft else { throw NotReadable() }
    defer { at += bits }
    return (at..<at + bits).reduce(0) { $0 << 1 + Int(words[$1 / 8] >> (7 - $1 % 8) & 1) }
  }

  /// Characters written several to a number. `groups` says how many bits one, two or more have.
  mutating func characters(_ count: Int, among all: ArraySlice<UInt8>, groups: [Int]) throws -> [UInt8] {
    var found: [UInt8] = []
    while found.count < count {
      let many = min(groups.count, count - found.count)
      var number = try next(groups[many - 1])
      var group: [UInt8] = []
      for _ in 0..<many {
        group.insert(all[number % all.count], at: 0)
        number /= all.count
      }
      guard number == 0 else { throw NotReadable() }
      found += group
    }
    return found
  }
}

private let characters = Array("0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ $%*+-./:".utf8)

/// How many words the versions 1 to 40 of a code hold at each level of error correction
/// (ISO/IEC 18004, table 7).
private let wordCounts: [CIQRCodeDescriptor.ErrorCorrectionLevel: [Int]] = [
  .levelL: [
    19, 34, 55, 80, 108, 136, 156, 194, 232, 274, 324, 370, 428, 461, 523, 589, 647, 721, 795, 861,
    932, 1006, 1094, 1174, 1276, 1370, 1468, 1531, 1631, 1735, 1843, 1955, 2071, 2191, 2306, 2434,
    2566, 2702, 2812, 2956,
  ],
  .levelM: [
    16, 28, 44, 64, 86, 108, 124, 154, 182, 216, 254, 290, 334, 365, 415, 453, 507, 563, 627, 669,
    714, 782, 860, 914, 1000, 1062, 1128, 1193, 1267, 1373, 1455, 1541, 1631, 1725, 1812, 1914,
    1992, 2102, 2216, 2334,
  ],
  .levelQ: [
    13, 22, 34, 48, 62, 76, 88, 110, 132, 154, 180, 206, 244, 261, 295, 325, 367, 397, 445, 485,
    512, 568, 614, 664, 718, 754, 808, 871, 911, 985, 1033, 1115, 1171, 1231, 1286, 1354, 1426,
    1502, 1582, 1666,
  ],
  .levelH: [
    9, 16, 26, 36, 46, 60, 66, 86, 100, 122, 140, 158, 180, 197, 223, 253, 283, 313, 341, 385, 406,
    442, 464, 514, 538, 596, 628, 661, 701, 745, 793, 845, 901, 961, 986, 1054, 1096, 1142, 1222,
    1276,
  ],
]
