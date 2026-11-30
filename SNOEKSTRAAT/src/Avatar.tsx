import { useEffect, useRef, useState } from 'react'
import { SHOP } from './data'
import type { Person } from './data'

const cache = new Map<string, HTMLImageElement>()
function img(name: string) {
  let i = cache.get(name)
  if (!i) { i = new Image(); i.src = `./sprites/${name}.png`; cache.set(name, i) }
  return i
}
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
export function layers(p: Person, eq: Eq): string[] {
  const it = (slot: string) => SHOP.find(s => s.id === eq[slot])
  const L: string[] = []
  if (eq.back === 'cape') L.push('cape_bg')
  L.push('body', 'head', 'eyes_' + p.eyes, 'pants_' + p.n, 'feet')
  L.push(it('shirt')?.sprite ?? 'shirt_' + p.n)
  if (eq.armor) L.push('harnas')
  if (eq.back === 'cape') L.push('cape_fg')
  if (eq.beard) L.push('beard_' + p.n)
  L.push('hair_' + p.n)
  if (eq.face) L.push('bril')
  const hat = it('hat'); if (hat?.sprite) L.push(hat.sprite)
  if (eq.hand) L.push('zwaard')
  return L
}
const FISH = ['..gg.....', '.gGGgg..g', 'gwGGGGggg', '.gGGgg..g', '..gg.....']
const FC: Record<string, string> = { g: '#5d8f3a', G: '#7fb24a', w: '#111' }

export default function Avatar({ p, eq = {}, walk = false, size = 96, label }: { p: Person; eq?: Eq; walk?: boolean; size?: number; label?: string }) {
  const ref = useRef<HTMLCanvasElement>(null)
  const t = useTick(walk || !!eq.pet)
  const L = layers(p, eq)
  const key = L.join('|')
  const [ready, setReady] = useState(0)
  useEffect(() => {
    let n = 0
    L.forEach(l => { const i = img(l); if (!i.complete) i.addEventListener('load', () => setReady(r => r + 1), { once: true }); else n++ })
    if (n === L.length) setReady(r => r + 1)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key])
  useEffect(() => {
    const c = ref.current; if (!c) return
    const g = c.getContext('2d')!; g.imageSmoothingEnabled = false
    g.clearRect(0, 0, 48, 64)
    const f = walk ? 1 + (t % 8) : 0
    for (const l of L) { const i = img(l); if (i.complete && i.naturalWidth) g.drawImage(i, f * 64 + 8, 0, 48, 64, 0, 0, 48, 64) }
    if (eq.pet === 'snoek') {
      const dy = t % 4 < 2 ? 0 : 1
      FISH.forEach((row, y) => [...row].forEach((ch, x) => { if (FC[ch]) { g.fillStyle = FC[ch]; g.fillRect(38 + x, 54 + y + dy, 1, 1) } }))
    }
  }, [t, key, ready, walk, eq.pet, L])
  return <canvas ref={ref} width={48} height={64} role="img" aria-label={label ?? p.n} className="pix block" style={{ width: size * 0.75, height: size }} />
}
