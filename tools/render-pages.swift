// Renders every page of a PDF to PNG: render-pages <in.pdf> <out-prefix> [width-px]
// Writes <out-prefix>-1.png, -2.png … (white background, in colour so pencil marks keep their colour).
import Quartz
let args = CommandLine.arguments
guard args.count >= 3, let doc = PDFDocument(url: URL(fileURLWithPath: args[1])) else { print("usage: render-pages in.pdf out-prefix [width]"); exit(1) }
let width = args.count > 3 ? CGFloat(Double(args[3]) ?? 1400) : 1400
for i in 0..<doc.pageCount {
  let page = doc.page(at: i)!
  let box = page.bounds(for: .cropBox)
  let rot = page.rotation % 180 != 0
  let w = rot ? box.height : box.width, h = rot ? box.width : box.height
  let s = width / w
  let pw = Int(w * s), ph = Int(h * s)
  let cs = CGColorSpaceCreateDeviceRGB()
  let ctx = CGContext(data: nil, width: pw, height: ph, bitsPerComponent: 8, bytesPerRow: 0, space: cs, bitmapInfo: CGImageAlphaInfo.noneSkipLast.rawValue)!
  ctx.setFillColor(red: 1, green: 1, blue: 1, alpha: 1); ctx.fill(CGRect(x: 0, y: 0, width: pw, height: ph))
  ctx.scaleBy(x: s, y: s)
  page.draw(with: .cropBox, to: ctx)
  let img = ctx.makeImage()!
  let url = URL(fileURLWithPath: "\(args[2])-\(i + 1).png") as CFURL
  let dest = CGImageDestinationCreateWithURL(url, "public.png" as CFString, 1, nil)!
  CGImageDestinationAddImage(dest, img, nil); CGImageDestinationFinalize(dest)
}
print(doc.pageCount)
