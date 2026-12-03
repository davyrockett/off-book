// Prints every word on every page of a chart PDF with its position, as JSON (for tools/extract-sheet.py).
// Text PDFs: words from PDFKit (with font). Scanned PDFs (no text): Apple's Vision text recognition.
// Build: swiftc -O tools/read-words.swift -o tools/.bin/read-words      Use: read-words chart.pdf > words.json
// Coordinates: points from the TOP-left of the page (y grows down), so rows sort top to bottom.
import Foundation
import PDFKit
import AppKit
import Vision

struct Word: Codable { var t: String; var x: Double; var y: Double; var x2: Double; var y2: Double; var font: String; var size: Double }
struct Page: Codable { var n: Int; var w: Double; var h: Double; var ocr: Bool; var words: [Word] }

func textWords(_ page: PDFPage, _ box: CGRect) -> [Word] {
    guard let s = page.string, let attr = page.attributedString else { return [] }
    let ns = s as NSString
    var out: [Word] = []
    var cur = "", rect = CGRect.null, font = "", size = 0.0
    func flush() {
        if !cur.isEmpty && !rect.isNull {
            out.append(Word(t: cur, x: Double(rect.minX - box.minX), y: Double(box.maxY - rect.maxY),
                            x2: Double(rect.maxX - box.minX), y2: Double(box.maxY - rect.minY), font: font, size: size))
        }
        cur = ""; rect = .null
    }
    for i in 0..<ns.length {
        let ch = ns.substring(with: NSRange(location: i, length: 1))
        if ch.trimmingCharacters(in: .whitespacesAndNewlines).isEmpty { flush(); continue }
        let b = page.characterBounds(at: i)
        if b.isEmpty && b.width == 0 { continue }
        var f = "", sz = 0.0
        if i < attr.length, let fo = attr.attribute(.font, at: i, effectiveRange: nil) as? NSFont { f = fo.fontName; sz = Double(fo.pointSize) }
        // a big gap, a new row, or a font change starts a new word
        if !rect.isNull && (b.minX - rect.maxX > max(2.5, b.height * 0.25) || abs(b.midY - rect.midY) > b.height * 0.6 || b.maxX < rect.minX || f != font) { flush() }
        if cur.isEmpty { font = f; size = sz }
        cur += ch
        rect = rect.union(b)
    }
    flush()
    return out
}

func ocrWords(_ page: PDFPage, _ box: CGRect) -> [Word] {
    let scale: CGFloat = 3
    let w = Int(box.width * scale), h = Int(box.height * scale)
    guard let ctx = CGContext(data: nil, width: w, height: h, bitsPerComponent: 8, bytesPerRow: 0,
                              space: CGColorSpaceCreateDeviceRGB(), bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue) else { return [] }
    ctx.setFillColor(CGColor(red: 1, green: 1, blue: 1, alpha: 1)); ctx.fill(CGRect(x: 0, y: 0, width: w, height: h))
    ctx.scaleBy(x: scale, y: scale)
    page.draw(with: .mediaBox, to: ctx)
    guard let img = ctx.makeImage() else { return [] }
    let req = VNRecognizeTextRequest()
    req.recognitionLevel = .accurate
    req.usesLanguageCorrection = false
    req.minimumTextHeight = 0.006
    try? VNImageRequestHandler(cgImage: img, options: [:]).perform([req])
    var out: [Word] = []
    for obs in req.results ?? [] {
        guard let cand = obs.topCandidates(1).first else { continue }
        let s = cand.string
        var idx = s.startIndex
        for part in s.split(separator: " ", omittingEmptySubsequences: true) {
            guard let r = s.range(of: part, range: idx..<s.endIndex) else { continue }
            idx = r.upperBound
            guard let bb = try? cand.boundingBox(for: r)?.boundingBox else { continue }
            // Vision boxes are 0–1 from the bottom-left of the image
            out.append(Word(t: String(part), x: Double(bb.minX * box.width), y: Double((1 - bb.maxY) * box.height),
                            x2: Double(bb.maxX * box.width), y2: Double((1 - bb.minY) * box.height), font: "ocr",
                            size: Double(bb.height * box.height)))
        }
    }
    return out
}

let args = CommandLine.arguments
guard args.count > 1, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else { fputs("usage: read-words chart.pdf\n", stderr); exit(1) }
let forceOCR = args.contains("--ocr")
var pages: [Page] = []
for n in 0..<doc.pageCount {
    guard let page = doc.page(at: n) else { continue }
    let box = page.bounds(for: .mediaBox)
    var words = forceOCR ? [] : textWords(page, box)
    var ocr = false
    if words.count < 15 { words = ocrWords(page, box); ocr = true }
    pages.append(Page(n: n + 1, w: Double(box.width), h: Double(box.height), ocr: ocr, words: words))
}
let enc = JSONEncoder()
FileHandle.standardOutput.write(try! enc.encode(pages))
