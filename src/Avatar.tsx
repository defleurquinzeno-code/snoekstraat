import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { SHOP, HAIR, HAIR_C, SKIN, CLOTH, optC } from './data'
import type { Person, Look } from './data'

const cache = new Map<string, HTMLImageElement>()
function img(name: string) {
  let i = cache.get(name)
  if (!i) { i = new Image(); i.src = `./sprites/${name}.png`; cache.set(name, i) }
  return i
}

/* Een sprite herkleuren met behoud van de schaduw: tint en verzadiging van de doelkleur,
   lichtheid stuksgewijs lineair zodat de gemiddelde lichtheid de doelkleur wordt
   (zwart blijft zwart, wit blijft wit). Eén keer per sprite+kleur, daarna uit de cache. */
const hex = (h: string) => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16) / 255)
function toHsl(r: number, g: number, b: number) {
  const mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn
  if (!d) return [0, 0, l]
  const s = d / (1 - Math.abs(2 * l - 1))
  const h = mx === r ? ((g - b) / d + 6) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4
  return [h * 60, s, l]
}
function fromHsl(h: number, s: number, l: number) {
  const c = (1 - Math.abs(2 * l - 1)) * s, x = c * (1 - Math.abs((h / 60) % 2 - 1)), m = l - c / 2
  const [r, g, b] = h < 60 ? [c, x, 0] : h < 120 ? [x, c, 0] : h < 180 ? [0, c, x] : h < 240 ? [0, x, c] : h < 300 ? [x, 0, c] : [c, 0, x]
  return [r + m, g + m, b + m]
}
const tints = new Map<string, HTMLCanvasElement>()
function tinted(name: string, color: string): CanvasImageSource | null {
  const key = name + color
  const hit = tints.get(key); if (hit) return hit
  const i = img(name); if (!i.complete || !i.naturalWidth) return null
  const c = document.createElement('canvas'); c.width = i.naturalWidth; c.height = i.naturalHeight
  const g = c.getContext('2d')!; g.drawImage(i, 0, 0)
  const d = g.getImageData(0, 0, c.width, c.height), px = d.data
  let sum = 0, n = 0
  for (let p = 0; p < px.length; p += 4) if (px[p + 3] > 0) { sum += toHsl(px[p] / 255, px[p + 1] / 255, px[p + 2] / 255)[2]; n++ }
  const a = Math.min(0.95, Math.max(0.05, n ? sum / n : 0.5))
  const [th, ts, tl] = toHsl(...(hex(color) as [number, number, number]))
  for (let p = 0; p < px.length; p += 4) {
    if (!px[p + 3]) continue
    const l = toHsl(px[p] / 255, px[p + 1] / 255, px[p + 2] / 255)[2]
    const nl = l <= a ? l * tl / a : tl + (l - a) * (1 - tl) / (1 - a)
    const [r, gg, b] = fromHsl(th, ts, Math.min(1, Math.max(0, nl)))
    px[p] = r * 255; px[p + 1] = gg * 255; px[p + 2] = b * 255
  }
  g.putImageData(d, 0, 0)
  tints.set(key, c)
  return c
}

// uiterlijk per huisgenoot (look/{Naam}), gezet in App
export const LookContext = createContext<Record<string, Look>>({})
type Layer = { s: string; c?: string }
// één gedeelde klok voor alle mannetjes (8 fps)
let tick = 0
const subs = new Set<(t: number) => void>()
setInterval(() => { tick++; subs.forEach(f => f(tick)) }, 125)
function useTick(on: boolean) {
  const [t, setT] = useState(0)
  useEffect(() => { if (!on) return; subs.add(setT); return () => { subs.delete(setT) } }, [on])
  return t
}

export type Eq = Record<string, string>
export function layers(p: Person, eq: Eq, lk: Look = {}): Layer[] {
  const it = (slot: string) => SHOP.find(s => s.id === eq[slot])
  const skin = optC(SKIN, lk.skin), hc = optC(HAIR_C, lk.hc)
  const hair = lk.hair ? HAIR.find(h => h.id === lk.hair) : undefined
  const L: Layer[] = []
  const add = (s: string, c?: string) => L.push({ s, c })
  if (eq.back === 'cape') add('cape_bg')
  add('body', skin); add('head', skin)
  add('eyes_' + (['brown', 'blue', 'green'].includes(lk.eyes ?? '') ? lk.eyes : p.eyes))
  // winkelitem op een slot tekenen (met zijn kleur), anders de standaardlaag
  const shop = (slot: string, std?: () => void) => { const x = it(slot); if (x?.sprite) add(x.sprite, x.c); else std?.() }
  shop('legs', () => add('pants_' + p.n, optC(CLOTH, lk.pc)))
  shop('feet', () => add('feet'))
  shop('shirt', () => add('shirt_' + p.n, optC(CLOTH, lk.sc)))
  shop('trui')   // over het t-shirt
  shop('riem')   // riem of bretellen
  if (eq.armor) add('harnas')
  shop('jas')
  if (eq.back === 'cape') add('cape_fg')
  shop('nek')    // sjaal, das, strikje, ketting: over de jas
  if (eq.beard) add('beard_' + p.n, hc)
  if (!hair) add('hair_' + p.n, hc); else if (hair.sprite) add(hair.sprite, hc)
  shop('face')
  shop('hat')
  if (eq.hand) add('zwaard')
  return L
}
const FISH = ['..gg.....', '.gGGgg..g', 'gwGGGGggg', '.gGGgg..g', '..gg.....']
const FC: Record<string, string> = { g: '#5d8f3a', G: '#7fb24a', w: '#111' }

export default function Avatar({ p, eq = {}, walk = false, size = 96, label, look }: { p: Person; eq?: Eq; walk?: boolean; size?: number; label?: string; look?: Look }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const t = useTick(walk || !!eq.pet)
  const looks = useContext(LookContext)
  const L = layers(p, eq, look ?? looks[p.n])
  const key = L.map(l => l.s + (l.c ?? '')).join('|')
  const [ready, setReady] = useState(0)
  useEffect(() => {
    let n = 0
    L.forEach(l => { const i = img(l.s); if (!i.complete) i.addEventListener('load', () => setReady(r => r + 1), { once: true }); else n++ })
    if (n === L.length) setReady(r => r + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    const c = ref.current; if (!c) return
    const g = c.getContext('2d')!; g.imageSmoothingEnabled = false
    g.clearRect(0, 0, 48, 64)
    const f = walk ? 1 + (t % 8) : 0
    for (const l of L) {
      const i = img(l.s); if (!i.complete || !i.naturalWidth) continue
      g.drawImage((l.c && tinted(l.s, l.c)) || i, f * 64 + 8, 0, 48, 64, 0, 0, 48, 64)
    }
    if (eq.pet === 'snoek') {
      const dy = t % 4 < 2 ? 0 : 1
      FISH.forEach((row, y) => [...row].forEach((ch, x) => { if (FC[ch]) { g.fillStyle = FC[ch]; g.fillRect(38 + x, 54 + y + dy, 1, 1) } }))
    }
  }, [t, key, ready, walk, eq.pet, L])
  return <canvas ref={ref} width={48} height={64} role="img" aria-label={label ?? p.n} className="pix block" style={{ width: size * 0.75, height: size }} />
}
