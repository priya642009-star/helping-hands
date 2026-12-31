import { formatDate, formatINR } from '../shared/format'
import { BRAND_NAME, type Quotation } from '../shared/types'

const PAGE_WIDTH = 595.28
const PAGE_HEIGHT = 841.89
const MARGIN = 48
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2

type RGB = [number, number, number]
const NAVY: RGB = [0.04, 0.07, 0.19]
const BLUE: RGB = [0.15, 0.39, 1]
const DARK: RGB = [0.1, 0.13, 0.22]
const GREY: RGB = [0.42, 0.46, 0.55]
const WHITE: RGB = [1, 1, 1]

function ascii(input: string): string {
  return input
    .replace(/₹/g, 'Rs. ')
    .replace(/[–—]/g, '-')
    .replace(/[‘’]/g, "'")
    .replace(/[“”]/g, '"')
    .replace(/[^\x20-\x7e]/g, '')
}

function escapePdf(text: string): string {
  return ascii(text).replace(/\\/g, '\\\\').replace(/\(/g, '\\(').replace(/\)/g, '\\)')
}

function textWidth(text: string, size: number, bold: boolean): number {
  return ascii(text).length * size * (bold ? 0.55 : 0.5)
}

function wrapText(
  text: string,
  size: number,
  bold: boolean,
  maxWidth: number,
): string[] {
  const clean = ascii(text).replace(/\r/g, '')
  const paragraphs = clean.split('\n')
  const lines: string[] = []
  for (const paragraph of paragraphs) {
    const words = paragraph.split(/\s+/).filter(Boolean)
    if (!words.length) {
      lines.push('')
      continue
    }
    let current = ''
    for (const word of words) {
      const candidate = current ? `${current} ${word}` : word
      if (textWidth(candidate, size, bold) <= maxWidth) {
        current = candidate
        continue
      }
      if (current) lines.push(current)
      current = word
      while (textWidth(current, size, bold) > maxWidth && current.length > 1) {
        let cut = current.length - 1
        while (cut > 1 && textWidth(current.slice(0, cut), size, bold) > maxWidth) {
          cut--
        }
        lines.push(current.slice(0, cut))
        current = current.slice(cut)
      }
    }
    if (current) lines.push(current)
  }
  return lines.length ? lines : ['']
}

class Layout {
  pages: string[][] = []
  ops: string[] = []
  y = PAGE_HEIGHT - MARGIN

  constructor() {
    this.newPage()
  }

  newPage() {
    this.ops = []
    this.pages.push(this.ops)
    this.y = PAGE_HEIGHT - MARGIN
  }

  text(
    value: string,
    x: number,
    baseline: number,
    size: number,
    bold: boolean,
    color: RGB,
  ) {
    this.ops.push(
      `BT /${bold ? 'F2' : 'F1'} ${size} Tf ${color[0]} ${color[1]} ${color[2]} rg 1 0 0 1 ${x.toFixed(2)} ${baseline.toFixed(2)} Tm (${escapePdf(value)}) Tj ET`,
    )
  }

  rect(x: number, y: number, w: number, h: number, color: RGB) {
    this.ops.push(
      `${color[0]} ${color[1]} ${color[2]} rg ${x.toFixed(2)} ${y.toFixed(2)} ${w.toFixed(2)} ${h.toFixed(2)} re f`,
    )
  }

  ensureSpace(height: number) {
    if (this.y - height < MARGIN + 40) this.newPage()
  }

  paragraph(
    value: string,
    size: number,
    bold: boolean,
    color: RGB,
    gapAfter = 4,
    indent = 0,
  ) {
    const lines = wrapText(value, size, bold, CONTENT_WIDTH - indent)
    for (const line of lines) {
      this.ensureSpace(size + 6)
      this.y -= size + 4
      if (line) this.text(line, MARGIN + indent, this.y, size, bold, color)
    }
    this.y -= gapAfter
  }

  section(title: string) {
    this.ensureSpace(44)
    this.y -= 10
    this.text(title, MARGIN, this.y, 9, true, BLUE)
    this.y -= 6
    this.ops.push(
      `0.85 0.88 0.95 RG 0.6 w ${MARGIN} ${this.y.toFixed(2)} m ${(PAGE_WIDTH - MARGIN).toFixed(2)} ${this.y.toFixed(2)} l S`,
    )
    this.y -= 6
  }

  field(label: string, value: string) {
    this.ensureSpace(34)
    this.y -= 12
    this.text(label, MARGIN, this.y, 9, false, GREY)
    this.y -= 15
    this.paragraph(value || '-', 11, true, DARK, 4)
  }
}

export function buildQuotationPdf(q: Quotation, validDays = 30): ArrayBuffer {
  const layout = new Layout()

  // Cover band on the first page.
  layout.rect(0, PAGE_HEIGHT - 96, PAGE_WIDTH, 96, NAVY)
  layout.rect(0, PAGE_HEIGHT - 100, PAGE_WIDTH, 4, BLUE)
  layout.text(BRAND_NAME.toUpperCase(), MARGIN, PAGE_HEIGHT - 46, 22, true, WHITE)
  layout.text('Project Quotation', MARGIN, PAGE_HEIGHT - 66, 10, false, [0.72, 0.8, 1])
  const idText = `Quotation ${q.id}`
  layout.text(
    idText,
    PAGE_WIDTH - MARGIN - textWidth(idText, 10, true),
    PAGE_HEIGHT - 46,
    10,
    true,
    WHITE,
  )
  const dateText = `Date: ${formatDate(q.createdAt)}`
  layout.text(
    dateText,
    PAGE_WIDTH - MARGIN - textWidth(dateText, 9, false),
    PAGE_HEIGHT - 64,
    9,
    false,
    [0.72, 0.8, 1],
  )
  layout.y = PAGE_HEIGHT - 128

  layout.section('PREPARED FOR')
  layout.paragraph(q.customerName || 'Customer', 12, true, DARK, 2)
  const contact = [q.customerEmail, q.requirementId ? `Requirement: ${q.requirementId}` : '']
    .filter(Boolean)
    .join('  |  ')
  layout.paragraph(contact, 10, false, GREY, 6)

  layout.section('QUOTATION SUMMARY')
  layout.field('PROJECT TITLE', q.title)
  layout.field('ESTIMATED DELIVERY TIMELINE', q.timeline)
  layout.field('STATUS', q.status.replace(/_/g, ' ').toUpperCase())

  layout.section('SCOPE OF WORK')
  layout.paragraph(q.scope, 10.5, false, DARK, 6)

  layout.section('INVESTMENT')
  layout.ensureSpace(40)
  layout.y -= 20
  layout.text('Total Development Cost', MARGIN, layout.y, 11, false, GREY)
  const costText = formatINR(q.cost)
  layout.text(
    costText,
    PAGE_WIDTH - MARGIN - textWidth(costText, 18, true),
    layout.y - 2,
    18,
    true,
    BLUE,
  )
  layout.y -= 12
  layout.rect(MARGIN, layout.y, CONTENT_WIDTH, 0.8, [0.85, 0.88, 0.95])

  layout.section('PAYMENT TERMS')
  layout.paragraph(q.paymentTerms, 10.5, false, DARK, 6)

  if (q.notes) {
    layout.section('ADDITIONAL NOTES')
    layout.paragraph(q.notes, 10.5, false, DARK, 6)
  }

  layout.section('TERMS')
  layout.paragraph(
    `1. This quotation is valid for ${validDays} days from the date of issue.\n2. Development starts after the quotation is accepted and the advance payment is received.\n3. Any change in scope after approval may change the cost and timeline.`,
    10,
    false,
    GREY,
    6,
  )

  // Footers and page numbers are added after all content is laid out.
  const total = layout.pages.length
  layout.pages.forEach((ops, index) => {
    const footer = `${BRAND_NAME}  |  Quotation ${q.id}  |  Page ${index + 1} of ${total}`
    const y = MARGIN - 18
    ops.push(
      `0.85 0.88 0.95 RG 0.6 w ${MARGIN} ${(y + 14).toFixed(2)} m ${(PAGE_WIDTH - MARGIN).toFixed(2)} ${(y + 14).toFixed(2)} l S`,
    )
    ops.push(
      `BT /F1 8 Tf ${GREY[0]} ${GREY[1]} ${GREY[2]} rg 1 0 0 1 ${MARGIN} ${y.toFixed(2)} Tm (${escapePdf(footer)}) Tj ET`,
    )
  })

  return assemblePdf(layout.pages)
}

function bytesOf(text: string): Uint8Array {
  const bytes = new Uint8Array(text.length)
  for (let i = 0; i < text.length; i++) bytes[i] = text.charCodeAt(i) & 0xff
  return bytes
}

function assemblePdf(pages: string[][]): ArrayBuffer {
  const chunks: Uint8Array[] = []
  const offsets: number[] = []
  let length = 0
  const push = (value: string) => {
    const bytes = bytesOf(value)
    chunks.push(bytes)
    length += bytes.length
  }
  push('%PDF-1.4\n')
  const addObject = (num: number, body: string) => {
    offsets[num] = length
    push(`${num} 0 obj\n${body}\nendobj\n`)
  }

  const pageIds: number[] = []
  const contentObjects: { id: number; content: string }[] = []
  pages.forEach((ops, index) => {
    const pageId = 5 + index * 2
    const contentId = 6 + index * 2
    pageIds.push(pageId)
    contentObjects.push({ id: contentId, content: ops.join('\n') })
  })

  addObject(1, '<< /Type /Catalog /Pages 2 0 R >>')
  addObject(
    2,
    `<< /Type /Pages /Kids [${pageIds.map((id) => `${id} 0 R`).join(' ')}] /Count ${pages.length} >>`,
  )
  addObject(
    3,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica /Encoding /WinAnsiEncoding >>',
  )
  addObject(
    4,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica-Bold /Encoding /WinAnsiEncoding >>',
  )
  pages.forEach((_ops, index) => {
    const pageId = 5 + index * 2
    const contentId = 6 + index * 2
    addObject(
      pageId,
      `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${PAGE_WIDTH} ${PAGE_HEIGHT}] /Resources << /Font << /F1 3 0 R /F2 4 0 R >> >> /Contents ${contentId} 0 R >>`,
    )
    const content = contentObjects.find((item) => item.id === contentId)!.content
    const stream = `<< /Length ${bytesOf(content).length} >>\nstream\n${content}\nendstream`
    addObject(contentId, stream)
  })

  const maxObject = 4 + pages.length * 2
  const xrefOffset = length
  let xref = `xref\n0 ${maxObject + 1}\n0000000000 65535 f \n`
  for (let num = 1; num <= maxObject; num++) {
    xref += `${String(offsets[num] ?? 0).padStart(10, '0')} 00000 n \n`
  }
  push(xref)
  push(
    `trailer\n<< /Size ${maxObject + 1} /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`,
  )

  const output = new Uint8Array(length)
  let position = 0
  for (const chunk of chunks) {
    output.set(chunk, position)
    position += chunk.length
  }
  return output.buffer as ArrayBuffer
}
