// Tekent een pixelsnoek vóór een huisje (32x32) en schrijft PNG's op de gevraagde maten.
// Gebruik: node scripts/icon.mjs  (schrijft naar public/)
import { deflateSync } from 'node:zlib'
import { writeFileSync } from 'node:fs'
import { join } from 'node:path'

const C = {
  '.': [12, 39, 51], // achtergrond #0c2733
  K: [16, 30, 14],   // omlijning
  G: [47, 88, 34],   // rug donker
  g: [93, 143, 58],  // lijf
  y: [214, 204, 104],// vlekken
  l: [214, 222, 160],// buik
  f: [196, 104, 48], // vinnen (snoek: oranjerood)
  F: [150, 70, 30],  // vin schaduw
  e: [242, 242, 242],// oog
  p: [17, 17, 17],   // pupil
  m: [40, 60, 30],   // bek-lijn
  b: [94, 200, 255], // belletjes
  R: [190, 66, 52],  // dak
  r: [140, 44, 38],  // dakpannen
  w: [226, 204, 160],// muur
  o: [255, 212, 92], // verlicht raam
  c: [120, 88, 76],  // schouw
  s: [150, 172, 184],// rook
  '*': [255, 236, 140], // sterretje
}
const P = [
  '................................',
  '................................',
  '................................',
  '................................',
  '.....b..........................',
  '....b.b.........................',
  '.....b..........................',
  '...b............................',
  '..b.b...........................',
  '...b..............KKK...........',
  '.................KffK.......KK..',
  '.......KKKKKKKKKKKfFKKKK...KffK.',
  '.....KKGGGGGGGGGGGGGGGGGK.KffK..',
  '...KKGgggggygggggyggggggGKKffK..',
  '.KKgggeeggggggygggggyggggGKfK...',
  'KggggepeggyggggggygggggyggKFK...',
  'KmmmggeeggggggyggggggggggggK....',
  'KlllmmggggggggggggyggggggggKFK..',
  '.KKllllllllllggggggggggyggKKffK.',
  '...KKKlllllllllllllllggggK.KffK.',
  '......KKKKKKKlllllllllllK...KffK',
  '............KfKKKKKfKKKK.....KK.',
  '...........KffK...KfK...........',
  '............KK.....K............',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
  '................................',
]
P.forEach((r, i) => { if (r.length !== 32) throw new Error(`rij ${i} heeft ${r.length} tekens`) })

// Huisje tekenen, daarna de snoek (7 rijen lager) ervoor zetten.
const G = Array.from({ length: 32 }, () => Array(32).fill('.'))
const put = (x, y, ch) => { if (x >= 0 && x < 32 && y >= 0 && y < 32) G[y][x] = ch }
const rect = (x0, y0, x1, y1, ch) => { for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) put(x, y, ch) }
// rook en sterretjes
;[[22, 1], [23, 0], [24, 0], [25, 1]].forEach(([x, y]) => put(x, y, 's'))
;[[4, 3], [28, 5], [27, 12]].forEach(([x, y]) => { put(x, y, '*'); put(x - 1, y, 'o'); put(x + 1, y, 'o'); put(x, y - 1, 'o'); put(x, y + 1, 'o') })
// muur
rect(9, 10, 22, 20, 'K'); rect(10, 10, 21, 20, 'w')
// dak
for (let y = 2; y <= 10; y++) { const l = 15 - (y - 2), rr = 16 + (y - 2); for (let x = l; x <= rr; x++) put(x, y, x === l || x === rr || y === 10 ? 'K' : y % 2 ? 'r' : 'R') }
rect(15, 6, 16, 7, 'o') // zolderraampje
rect(19, 2, 22, 6, 'K'); rect(20, 3, 21, 6, 'c') // schouw
// ramen met kruisje
for (const x0 of [11, 17]) { rect(x0, 12, x0 + 3, 16, 'K'); rect(x0 + 1, 13, x0 + 2, 15, 'o'); put(x0 + 1, 14, 'K'); put(x0 + 2, 14, 'K') }
P.forEach((row, y) => [...row].forEach((ch, x) => { if (ch !== '.') put(x, y + 7, ch) }))

const crcT = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0 })
const crc = b => { let c = 0xffffffff; for (const x of b) c = crcT[(c ^ x) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const chunk = (t, d) => { const l = Buffer.alloc(4); l.writeUInt32BE(d.length); const td = Buffer.concat([Buffer.from(t), d]); const c = Buffer.alloc(4); c.writeUInt32BE(crc(td)); return Buffer.concat([l, td, c]) }

function png(size) {
  const raw = Buffer.alloc(size * (size * 3 + 1))
  for (let y = 0; y < size; y++) {
    raw[y * (size * 3 + 1)] = 0
    for (let x = 0; x < size; x++) {
      const ch = G[Math.floor(y * 32 / size)][Math.floor(x * 32 / size)]
      const [r, g, b] = C[ch] ?? C['.']
      const o = y * (size * 3 + 1) + 1 + x * 3
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b
    }
  }
  const ih = Buffer.alloc(13); ih.writeUInt32BE(size, 0); ih.writeUInt32BE(size, 4); ih[8] = 8; ih[9] = 2
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ih), chunk('IDAT', deflateSync(raw)), chunk('IEND', Buffer.alloc(0))])
}
const out = process.argv[2] ?? 'public'
for (const s of [192, 512, 180]) writeFileSync(join(out, s === 180 ? 'apple-touch-icon.png' : `icon-${s}.png`), png(s))
console.log('ok')
