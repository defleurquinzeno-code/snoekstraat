// Tekent een pixelsnoek (32x32) en schrijft PNG's op de gevraagde maten.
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
}
const G = [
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
G.forEach((r, i) => { if (r.length !== 32) throw new Error(`rij ${i} heeft ${r.length} tekens`) })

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
