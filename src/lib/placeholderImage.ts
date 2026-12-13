/**
 * Placeholder images drawn in code (no canvas, no files): a light card with a border and large
 * block letters such as "SAMPLE" / "FRONT". Used by the demo seed for fictional scans and photos,
 * and by tests. Output is a PNG (RGB, zlib via fflate). Deterministic: same input, same bytes.
 */
import { zlibSync } from 'fflate'

/** 5×7 block letters (A–Z, 0–9, space, "-", "/"). '#' = ink. */
const GLYPHS: Record<string, readonly string[]> = {
  A: ['.###.', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  B: ['####.', '#...#', '#...#', '####.', '#...#', '#...#', '####.'],
  C: ['.####', '#....', '#....', '#....', '#....', '#....', '.####'],
  D: ['####.', '#...#', '#...#', '#...#', '#...#', '#...#', '####.'],
  E: ['#####', '#....', '#....', '####.', '#....', '#....', '#####'],
  F: ['#####', '#....', '#....', '####.', '#....', '#....', '#....'],
  G: ['.####', '#....', '#....', '#.###', '#...#', '#...#', '.###.'],
  H: ['#...#', '#...#', '#...#', '#####', '#...#', '#...#', '#...#'],
  I: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '#####'],
  J: ['..###', '...#.', '...#.', '...#.', '...#.', '#..#.', '.##..'],
  K: ['#...#', '#..#.', '#.#..', '##...', '#.#..', '#..#.', '#...#'],
  L: ['#....', '#....', '#....', '#....', '#....', '#....', '#####'],
  M: ['#...#', '##.##', '#.#.#', '#.#.#', '#...#', '#...#', '#...#'],
  N: ['#...#', '##..#', '#.#.#', '#..##', '#...#', '#...#', '#...#'],
  O: ['.###.', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  P: ['####.', '#...#', '#...#', '####.', '#....', '#....', '#....'],
  Q: ['.###.', '#...#', '#...#', '#...#', '#.#.#', '#..#.', '.##.#'],
  R: ['####.', '#...#', '#...#', '####.', '#.#..', '#..#.', '#...#'],
  S: ['.####', '#....', '#....', '.###.', '....#', '....#', '####.'],
  T: ['#####', '..#..', '..#..', '..#..', '..#..', '..#..', '..#..'],
  U: ['#...#', '#...#', '#...#', '#...#', '#...#', '#...#', '.###.'],
  V: ['#...#', '#...#', '#...#', '#...#', '#...#', '.#.#.', '..#..'],
  W: ['#...#', '#...#', '#...#', '#.#.#', '#.#.#', '##.##', '#...#'],
  X: ['#...#', '#...#', '.#.#.', '..#..', '.#.#.', '#...#', '#...#'],
  Y: ['#...#', '#...#', '.#.#.', '..#..', '..#..', '..#..', '..#..'],
  Z: ['#####', '....#', '...#.', '..#..', '.#...', '#....', '#####'],
  '0': ['.###.', '#...#', '#..##', '#.#.#', '##..#', '#...#', '.###.'],
  '1': ['..#..', '.##..', '..#..', '..#..', '..#..', '..#..', '.###.'],
  '2': ['.###.', '#...#', '....#', '...#.', '..#..', '.#...', '#####'],
  '3': ['####.', '....#', '....#', '.###.', '....#', '....#', '####.'],
  '4': ['...#.', '..##.', '.#.#.', '#..#.', '#####', '...#.', '...#.'],
  '5': ['#####', '#....', '####.', '....#', '....#', '#...#', '.###.'],
  '6': ['.###.', '#....', '#....', '####.', '#...#', '#...#', '.###.'],
  '7': ['#####', '....#', '...#.', '..#..', '.#...', '.#...', '.#...'],
  '8': ['.###.', '#...#', '#...#', '.###.', '#...#', '#...#', '.###.'],
  '9': ['.###.', '#...#', '#...#', '.####', '....#', '....#', '.###.'],
  ' ': ['.....', '.....', '.....', '.....', '.....', '.....', '.....'],
  '-': ['.....', '.....', '.....', '#####', '.....', '.....', '.....'],
  '/': ['....#', '....#', '...#.', '..#..', '.#...', '#....', '#....'],
}

type Rgb = readonly [number, number, number]

export interface PlaceholderOptions {
  width: number
  height: number
  /** Up to a few short lines; unknown characters are skipped. The first line is drawn largest. */
  lines: readonly string[]
  background?: Rgb
  ink?: Rgb
  border?: Rgb
}

let crcTable: Uint32Array | null = null

function crc32(bytes: Uint8Array): number {
  if (!crcTable) {
    crcTable = new Uint32Array(256)
    for (let n = 0; n < 256; n += 1) {
      let c = n
      for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
      crcTable[n] = c >>> 0
    }
  }
  let crc = 0xffffffff
  for (const b of bytes) crc = (crcTable[(crc ^ b) & 0xff] ?? 0) ^ (crc >>> 8)
  return (crc ^ 0xffffffff) >>> 0
}

function chunk(type: string, data: Uint8Array): Uint8Array {
  const out = new Uint8Array(12 + data.length)
  const view = new DataView(out.buffer)
  view.setUint32(0, data.length)
  for (let i = 0; i < 4; i += 1) out[4 + i] = type.charCodeAt(i)
  out.set(data, 8)
  view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)))
  return out
}

/** Encodes RGB pixels (row-major, 3 bytes each) as a PNG. */
export function encodePng(width: number, height: number, rgb: Uint8Array): Uint8Array<ArrayBuffer> {
  const raw = new Uint8Array((width * 3 + 1) * height)
  for (let y = 0; y < height; y += 1) {
    raw[y * (width * 3 + 1)] = 0 // filter: none
    raw.set(rgb.subarray(y * width * 3, (y + 1) * width * 3), y * (width * 3 + 1) + 1)
  }
  const header = new Uint8Array(13)
  const hv = new DataView(header.buffer)
  hv.setUint32(0, width)
  hv.setUint32(4, height)
  header.set([8, 2, 0, 0, 0], 8) // 8-bit, truecolour, deflate, no filter, no interlace
  const parts = [Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', header), chunk('IDAT', zlibSync(raw, { level: 9 })), chunk('IEND', new Uint8Array(0))]
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let offset = 0
  for (const p of parts) {
    out.set(p, offset)
    offset += p.length
  }
  return out
}

/** A placeholder card as PNG bytes. */
export function encodePlaceholderPng(options: PlaceholderOptions): Uint8Array<ArrayBuffer> {
  const { width, height } = options
  const bg = options.background ?? [236, 240, 244]
  const ink = options.ink ?? [70, 84, 102]
  const border = options.border ?? [150, 162, 178]
  const px = new Uint8Array(width * height * 3)
  const set = (x: number, y: number, c: Rgb): void => {
    if (x < 0 || y < 0 || x >= width || y >= height) return
    px.set(c, (y * width + x) * 3)
  }
  for (let y = 0; y < height; y += 1) for (let x = 0; x < width; x += 1) set(x, y, bg)
  const edge = Math.max(2, Math.round(Math.min(width, height) / 40))
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) if (x < edge || y < edge || x >= width - edge || y >= height - edge) set(x, y, border)
  }
  const lines = options.lines.map((l) => [...l.toUpperCase()].filter((ch) => GLYPHS[ch]).join(''))
  // Scale each line to fit; the first line twice the weight of the rest.
  const scales = lines.map((line, i) => {
    const fit = Math.floor((width * 0.8) / Math.max(1, line.length * 6 - 1))
    const cap = Math.floor((height * (i === 0 ? 0.35 : 0.18)) / 7)
    return Math.max(1, Math.min(fit, cap))
  })
  const blockHeight = scales.reduce((sum, s) => sum + s * 9, 0)
  let top = Math.round((height - blockHeight) / 2)
  lines.forEach((line, i) => {
    const s = scales[i] ?? 1
    const lineWidth = (line.length * 6 - 1) * s
    let left = Math.round((width - lineWidth) / 2)
    for (const ch of line) {
      const glyph = GLYPHS[ch] ?? []
      glyph.forEach((row, gy) => {
        for (let gx = 0; gx < row.length; gx += 1) {
          if (row[gx] !== '#') continue
          for (let dy = 0; dy < s; dy += 1) for (let dx = 0; dx < s; dx += 1) set(left + gx * s + dx, top + gy * s + dy, ink)
        }
      })
      left += 6 * s
    }
    top += 9 * s
  })
  return encodePng(width, height, px)
}
/**
 * A neutral avatar for the demo profile photo: a head-and-shoulders silhouette on a muted square,
 * anti-aliased (4×4 supersampling). The app crops it to a circle; the CV prints it as is.
 */
export function encodeAvatarPng(size = 360, background: Rgb = [203, 211, 221], ink: Rgb = [96, 110, 128]): Uint8Array<ArrayBuffer> {
  const px = new Uint8Array(size * size * 3)
  const inside = (x: number, y: number): boolean => {
    const u = x / size
    const v = y / size
    const head = (u - 0.5) ** 2 + (v - 0.4) ** 2 <= 0.17 ** 2
    const shoulders = v >= 0.66 && ((u - 0.5) / 0.33) ** 2 + ((v - 1.02) / 0.33) ** 2 <= 1
    return head || shoulders
  }
  const N = 4
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      let hits = 0
      for (let sy = 0; sy < N; sy += 1) for (let sx = 0; sx < N; sx += 1) if (inside(x + (sx + 0.5) / N, y + (sy + 0.5) / N)) hits += 1
      const a = hits / (N * N)
      const o = (y * size + x) * 3
      for (let c = 0; c < 3; c += 1) px[o + c] = Math.round(background[c]! * (1 - a) + ink[c]! * a)
    }
  }
  return encodePng(size, size, px)
}
