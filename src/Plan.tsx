import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { byName } from './data'

/* ---------- Grondplan in pixelstijl ----------
   Het plan zelf (kamers, maten, meubels) staat NIET in de code maar in Firestore (`huis/plan`,
   veld `json`), want de repository en de site zijn openbaar. Hier staat enkel hoe je het tekent.
   Eenheid: 1 tegel = 50 cm. Rect = [x, y, breedte, hoogte] in tegels, (0,0) = linksboven = straatkant. */
export type Rect = [number, number, number, number]
export type Kant = 'n' | 'o' | 'z' | 'w'
export type Meubel = {
  id: string; t: string; r: Rect
  n?: string        // naam in de app
  c?: string        // hoofdkleur
  k?: Kant          // rugkant / hoofdeinde / richting "omhoog" bij een trap
  plant?: string    // koppeling met PLANTS (healthbar)
  vast?: boolean    // hoort bij het huis, niet te koop (dakraam, trap)
  neer?: boolean    // trap die naar beneden gaat (in 3D: een gat met leuning)
}
export type Vloer = 'hout' | 'laminaat' | 'tegel' | 'tapijt' | 'buiten'
export type Kamer = { id: string; n: string; r: Rect[]; vloer: Vloer; van?: string; taken?: string[]; plek?: [number, number]; m: Meubel[] }
export type Opening = { x: number; y: number; l: number; d: 'h' | 'v' } // h: van (x,y) naar (x+l,y); v: naar (x,y+l)
export type Verdiep = { id: string; n: string; w: number; h: number; kamers: Kamer[]; deuren: Opening[]; ramen: Opening[]; labels?: { t: string; x: number; y: number }[] }
export type Plan = { v: 1; verdiepen: Verdiep[] }

/** Plan uit JSON-tekst halen en minimaal controleren (komt uit Firestore of uit een bestand). */
export function parsePlan(s: string): Plan | null {
  try {
    const p = JSON.parse(s) as Plan
    if (!p || !Array.isArray(p.verdiepen) || !p.verdiepen.every(v => Array.isArray(v.kamers) && v.w > 0 && v.h > 0)) return null
    return p
  } catch { return null }
}

// Prijzen per soort meubel (in snokkers) voor de eigen kamer
export const PRIJS: Record<string, number> = {
  bed: 120, kast: 90, rek: 50, boekenkast: 70, kleerrek: 40, bureau: 80, bureaustoel: 40, tapijt: 40,
  tvmeubel: 100, plant: 30, fiets: 150, nachtkast: 30, commode: 70, bijzettafel: 30, prikbord: 20,
  lavalamp: 25, bak: 15, fauteuil: 60, zetel: 150, stoel: 25, tafel: 60,
}
export const prijs = (m: Meubel) => PRIJS[m.t] ?? 50
/** Meubels in je eigen kamer die je kunt kopen. */
export const koopbaar = (k: Kamer) => k.van ? k.m.filter(m => !m.vast) : []

/* ---------- krot: zo begint elke kamer ---------- */
const OPBERG = ['kast', 'rek', 'kleerrek', 'commode', 'boekenkast']
const BLAD = ['bureau', 'tafel', 'bijzettafel', 'nachtkast', 'commode']
export function krot(k: Kamer, owned: Set<string>): Meubel[] {
  const items = koopbaar(k), heb = items.filter(m => owned.has(m.id)), has = (ts: string[]) => heb.some(m => ts.includes(m.t))
  const [x, y, w, h] = k.r[0], cx = x + w / 2, cy = y + h / 2
  const at = (ts: string[], fb: Rect): Rect => items.find(m => ts.includes(m.t))?.r ?? fb
  const o: Meubel[] = []
  if (!has(['bed'])) { const [bx, by, bw, bh] = at(['bed'], [x + 0.5, y + 0.5, 2, 3.5]); o.push({ id: 'krot-matras', t: 'matras', r: [bx + 0.3, by + 0.3, Math.max(1.6, bw - 0.6), Math.max(1.6, bh - 0.6)], n: 'Matras op de grond' }) }
  if (!has(OPBERG)) { const [dx, dy] = at(OPBERG, [x + w - 1.6, y + 0.4, 1, 1]); o.push({ id: 'krot-doos', t: 'doos', r: [dx + 0.1, dy + 0.1, 1.1, 1], n: 'Verhuisdozen' }, { id: 'krot-doos2', t: 'doos', r: [dx + 0.5, dy + 1.1, 0.9, 0.8], n: 'Verhuisdozen' }) }
  if (!has(BLAD)) { const [px, py] = at(BLAD, [cx + 0.6, cy - 0.5, 1, 1]); o.push({ id: 'krot-pizza', t: 'pizza', r: [px + 0.2, py + 0.3, 1, 1], n: 'Pizzadoos van vorige week' }) }
  if (heb.length < Math.ceil(items.length / 2)) o.push({ id: 'krot-web', t: 'web', r: [x, y, 1.2, 1.2], n: 'Spinnenweb' })
  if (!has(['tapijt']) && heb.length < items.length) o.push({ id: 'krot-vlek', t: 'vlek', r: [cx - 0.8, cy + 0.6, 1.6, 1.1], n: 'Verdachte vlek' })
  return o
}

/* ---------- tekenen ---------- */
export const S = 8 // pixels per tegel
export const HP = (hp: number) => hp > 66 ? '#4cd18a' : hp > 33 ? '#ffd23f' : '#ff4a3a'
export const dk = (hex: string, f = 0.7) => {
  const n = parseInt(hex.slice(1), 16)
  if (hex.length !== 7 || Number.isNaN(n)) return hex
  const c = (v: number) => Math.max(0, Math.min(255, Math.round(v * f))).toString(16).padStart(2, '0')
  return '#' + c(n >> 16) + c((n >> 8) & 255) + c(n & 255)
}
type Px = { x: number; y: number; w: number; h: number }
let rk = 0
const R = (x: number, y: number, w: number, h: number, fill: string, extra: Record<string, unknown> = {}) =>
  <rect key={rk++} x={x} y={y} width={Math.max(0, w)} height={Math.max(0, h)} fill={fill} {...extra} />

// rugkant als strook van dikte d
function back(b: Px, k: Kant | undefined, d: number, fill: string) {
  if (k === 'n') return R(b.x, b.y, b.w, d, fill)
  if (k === 'z') return R(b.x, b.y + b.h - d, b.w, d, fill)
  if (k === 'w') return R(b.x, b.y, d, b.h, fill)
  if (k === 'o') return R(b.x + b.w - d, b.y, d, b.h, fill)
  return null
}
const LEAF = ['..g..g..', '.gGg.Gg.', 'gGgGgGgG', '.GgGgGg.', 'gGgGgGgg', '.gGgGgG.', '..tttt..', '..TTTT..']
const LC: Record<string, string> = { g: '#3fae4a', G: '#1f6e34', t: '#d9774a', T: '#a8512c' }
const CLOTH = ['#ff6b4a', '#3fd0b6', '#ffd23f', '#6b8adf', '#f4efe1', '#333', '#b48cff']

export function draw(m: Meubel): ReactElement[] {
  const b: Px = { x: m.r[0] * S, y: m.r[1] * S, w: m.r[2] * S, h: m.r[3] * S }
  const c = m.c, o: (ReactElement | null)[] = [], hor = b.w >= b.h
  const lines = (n: number, fill: string, along = hor) => { for (let i = 1; i < n; i++) o.push(along ? R(b.x + b.w * i / n, b.y + 1, 1, b.h - 2, fill) : R(b.x + 1, b.y + b.h * i / n, b.w - 2, 1, fill)) }
  switch (m.t) {
    case 'bed': {
      const f = '#3b3b44', mat = '#ecebe6', bl = c ?? '#7a9cc6'
      o.push(R(b.x, b.y, b.w, b.h, f), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, mat))
      const k = m.k ?? 'n', vert = k === 'n' || k === 'z'
      if (vert) {
        const py = k === 'n' ? b.y + 2 : b.y + b.h - 5, bh = (b.h - 2) * 0.55
        o.push(R(b.x + 2, py, b.w / 2 - 3, 3, '#fff'), R(b.x + b.w / 2 + 1, py, b.w / 2 - 3, 3, '#fff'))
        o.push(R(b.x + 1, k === 'n' ? b.y + b.h - 1 - bh : b.y + 1, b.w - 2, bh, bl), R(b.x + 1, k === 'n' ? b.y + b.h - 1 - bh : b.y + 1 + bh - 1, b.w - 2, 1, dk(bl)))
      } else {
        const px = k === 'w' ? b.x + 2 : b.x + b.w - 5, bw = (b.w - 2) * 0.55
        o.push(R(px, b.y + 2, 3, b.h / 2 - 3, '#fff'), R(px, b.y + b.h / 2 + 1, 3, b.h / 2 - 3, '#fff'))
        o.push(R(k === 'w' ? b.x + b.w - 1 - bw : b.x + 1, b.y + 1, bw, b.h - 2, bl), R(k === 'w' ? b.x + b.w - 1 - bw : b.x + bw, b.y + 1, 1, b.h - 2, dk(bl)))
      }
      o.push(back(b, k, 1.5, '#22222a'))
      break
    }
    case 'matras': {
      // scheve matras met vlekken, een prop deken en een kussen zonder sloop
      o.push(R(b.x, b.y, b.w, b.h, '#a89a74'), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#d8d0b4'), R(b.x + 1, b.y + 1, b.w - 2, 0.5, '#e8e2cc'))
      o.push(R(b.x + 2, b.y + 2, b.w * 0.4, 2.5, '#c8c0a8'))
      o.push(R(b.x + b.w * 0.3, b.y + b.h * 0.4, 3, 2, '#9a8650'), R(b.x + b.w * 0.6, b.y + b.h * 0.7, 2, 2, '#9a8650'), R(b.x + b.w * 0.15, b.y + b.h * 0.8, 2, 1.5, '#9a8650'))
      o.push(R(b.x + 1, b.y + b.h * 0.5, b.w * 0.55, 4, '#6a6a72'), R(b.x + b.w * 0.4, b.y + b.h * 0.5 + 3, b.w * 0.35, 3, '#5a5a62'))
      break
    }
    case 'zetel': case 'fauteuil': case 'poef': {
      const f = c ?? '#d8cfc0'
      o.push(R(b.x, b.y, b.w, b.h, dk(f, 0.8)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, f))
      if (m.t !== 'poef') {
        o.push(back(b, m.k ?? 'n', 3, dk(f, 0.75)))
        const k = m.k ?? 'n'
        if (k === 'n' || k === 'z') o.push(R(b.x, b.y, 2, b.h, dk(f, 0.75)), R(b.x + b.w - 2, b.y, 2, b.h, dk(f, 0.75)))
        else o.push(R(b.x, b.y, b.w, 2, dk(f, 0.75)), R(b.x, b.y + b.h - 2, b.w, 2, dk(f, 0.75)))
        if (m.t === 'zetel') lines(hor ? Math.max(2, Math.round(b.w / 10)) : Math.max(2, Math.round(b.h / 10)), dk(f, 0.9))
      }
      break
    }
    case 'tafel': case 'bijzettafel': case 'nachtkast': {
      const f = c ?? '#a0703f'
      o.push(R(b.x, b.y, b.w, b.h, dk(f)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, f), R(b.x + 2, b.y + 2, b.w - 4, 1, dk(f, 1.15)))
      if (m.t === 'nachtkast') o.push(R(b.x + b.w / 2 - 1, b.y + b.h / 2 - 1, 2, 2, '#ffe07a'))
      break
    }
    case 'stoel': {
      const f = c ?? '#f0ede6'
      o.push(R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, dk(f, 0.8)), R(b.x + 2, b.y + 2, b.w - 4, b.h - 4, f), back({ x: b.x + 1, y: b.y + 1, w: b.w - 2, h: b.h - 2 }, m.k ?? 'n', 2, dk(f, 0.7)))
      break
    }
    case 'bureaustoel': {
      o.push(R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#222', { rx: 2 }), R(b.x + 2, b.y + 2, b.w - 4, b.h - 4, '#444', { rx: 1 }))
      break
    }
    case 'kast': case 'commode': case 'tvmeubel': {
      const f = c ?? '#8a5a32'
      o.push(R(b.x, b.y, b.w, b.h, dk(f)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, f))
      if (m.t === 'commode') lines(3, dk(f, 0.8), !hor)
      else lines(Math.max(2, Math.round((hor ? b.w : b.h) / 8)), dk(f, 0.8))
      o.push(back(b, m.k ?? (hor ? 'n' : 'w'), 1, dk(f, 0.6)))
      if (m.t === 'tvmeubel') o.push(hor ? R(b.x + 2, b.y + b.h / 2 - 1, b.w - 4, 2, '#111') : R(b.x + b.w / 2 - 1, b.y + 2, 2, b.h - 4, '#111'))
      break
    }
    case 'rek': case 'boekenkast': {
      const f = c ?? '#d8b27a'
      o.push(R(b.x, b.y, b.w, b.h, dk(f)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, dk(f, 0.85)))
      const n = Math.floor(((hor ? b.w : b.h) - 2) / 2)
      for (let i = 0; i < n; i++) if ((i * 7) % 3 !== 0) o.push(hor ? R(b.x + 1 + i * 2, b.y + 1, 1.5, b.h - 2, CLOTH[i % CLOTH.length]) : R(b.x + 1, b.y + 1 + i * 2, b.w - 2, 1.5, CLOTH[i % CLOTH.length]))
      break
    }
    case 'kleerrek': {
      const f = c ?? '#e8e8e8'
      if (hor) { o.push(R(b.x, b.y + b.h / 2 - 0.5, b.w, 1, f), R(b.x, b.y, 1, b.h, f), R(b.x + b.w - 1, b.y, 1, b.h, f)); for (let i = 2; i < b.w - 2; i += 2) o.push(R(b.x + i, b.y + 1, 1.5, b.h - 2, CLOTH[(i / 2) % CLOTH.length])) }
      else { o.push(R(b.x + b.w / 2 - 0.5, b.y, 1, b.h, f), R(b.x, b.y, b.w, 1, f), R(b.x, b.y + b.h - 1, b.w, 1, f)); for (let i = 2; i < b.h - 2; i += 2) o.push(R(b.x + 1, b.y + i, b.w - 2, 1.5, CLOTH[(i / 2) % CLOTH.length])) }
      break
    }
    case 'bureau': {
      const f = c ?? '#f2f2f2', k = m.k ?? 'n'
      o.push(R(b.x, b.y, b.w, b.h, dk(f, 0.75)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, f))
      if (k === 'n' || k === 'z') o.push(R(b.x + b.w / 2 - 3, k === 'n' ? b.y + 1 : b.y + b.h - 2, 6, 1, '#111'), R(b.x + 2, b.y + b.h / 2, 4, 3, '#9aa'))
      else o.push(R(k === 'w' ? b.x + 1 : b.x + b.w - 2, b.y + b.h / 2 - 3, 1, 6, '#111'), R(b.x + b.w / 2 - 1, b.y + 2, 3, 4, '#9aa'))
      break
    }
    case 'tv': o.push(R(b.x, b.y, b.w, b.h, '#111'), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#2a3a6a')); break
    case 'plant': {
      const sz = Math.min(b.w, b.h), ox = b.x + (b.w - sz) / 2, oy = b.y + (b.h - sz) / 2, p = sz / 8
      LEAF.forEach((row, yy) => [...row].forEach((ch, xx) => { if (LC[ch]) o.push(R(ox + xx * p, oy + yy * p, p, p, LC[ch])) }))
      break
    }
    case 'tapijt': {
      const f = c ?? '#d9d2c3'
      o.push(R(b.x, b.y, b.w, b.h, f), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, dk(f, 0.92)), R(b.x + 2, b.y + 2, b.w - 4, b.h - 4, f))
      for (let yy = 4; yy < b.h - 3; yy += 4) for (let xx = 4 + (yy % 8 ? 2 : 0); xx < b.w - 3; xx += 4) o.push(R(b.x + xx, b.y + yy, 1, 1, dk(f, 0.6)))
      break
    }
    case 'aanrecht': { const f = c ?? '#e6e6e6'; o.push(R(b.x, b.y, b.w, b.h, dk(f, 0.75)), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, f)); break }
    case 'spoelbak': o.push(R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#8a9aa6'), R(b.x + 2, b.y + 2, b.w - 4, b.h - 4, '#aebcc6'), R(b.x + b.w / 2 - 0.5, b.y + 1, 1, 1, '#555')); break
    case 'kookplaat': {
      o.push(R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#111'))
      for (const [fx, fy] of [[0.3, 0.3], [0.7, 0.3], [0.3, 0.7], [0.7, 0.7]]) o.push(R(b.x + b.w * fx - 1, b.y + b.h * fy - 1, 2, 2, '#b83a2a'))
      break
    }
    case 'koelkast': o.push(R(b.x, b.y, b.w, b.h, '#7c858c'), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, '#b8c0c6'), R(b.x + b.w - 3, b.y + 2, 1, b.h - 4, '#555')); break
    case 'wc': {
      const k = m.k ?? 'n', vert = k === 'n' || k === 'z'
      const tank = vert ? R(b.x + 1, k === 'n' ? b.y : b.y + b.h - 3, b.w - 2, 3, '#ddd') : R(k === 'w' ? b.x : b.x + b.w - 3, b.y + 1, 3, b.h - 2, '#ddd')
      o.push(tank, R(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3, '#fff', { rx: 3 }), R(b.x + 3, b.y + 3, b.w - 6, b.h - 6, '#cfe6ee', { rx: 2 }))
      break
    }
    case 'lavabo': {
      o.push(R(b.x, b.y, b.w, b.h, '#cfcfcf'), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#fafafa'))
      const n = Math.max(1, Math.round((hor ? b.w : b.h) / 12))
      for (let i = 0; i < n; i++) o.push(hor ? R(b.x + b.w * (i + 0.2) / n, b.y + 1.5, b.w * 0.6 / n, b.h - 3, '#d6e8ee', { rx: 1.5 }) : R(b.x + 1.5, b.y + b.h * (i + 0.2) / n, b.w - 3, b.h * 0.6 / n, '#d6e8ee', { rx: 1.5 }))
      break
    }
    case 'douche': {
      for (let yy = 0; yy < b.h; yy += 2) for (let xx = 0; xx < b.w; xx += 2) o.push(R(b.x + xx, b.y + yy, 2, 2, (xx + yy) % 4 ? '#e8eef0' : '#2a3a44'))
      o.push(R(b.x, b.y, b.w, 0.7, '#9fd8ff'), R(b.x, b.y, 0.7, b.h, '#9fd8ff'), R(b.x + b.w / 2 - 1, b.y + b.h / 2 - 1, 2, 2, '#888'))
      break
    }
    case 'bad': o.push(R(b.x, b.y, b.w, b.h, '#ddd', { rx: 1 }), R(b.x + 1.5, b.y + 1.5, b.w - 3, b.h - 3, '#fff', { rx: 3 }), R(b.x + 2.5, b.y + 2.5, b.w - 5, b.h - 5, '#cfe6ee', { rx: 3 })); break
    case 'wasmachine': o.push(R(b.x, b.y, b.w, b.h, '#cfcfcf'), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#fafafa'), R(b.x + b.w / 2 - 2.5, b.y + b.h / 2 - 2.5, 5, 5, '#7a8a96', { rx: 2.5 }), R(b.x + b.w / 2 - 1.5, b.y + b.h / 2 - 1.5, 3, 3, '#b8d0dc', { rx: 1.5 })); break
    case 'fiets': {
      // zijaanzicht; bij een staande rect 90° gedraaid
      const L = hor ? b.w : b.h, T = hor ? b.h : b.w, f = c ?? '#d8d8d8', r = Math.min(T / 2 - 0.5, L / 4.5)
      const g: ReactElement[] = []
      const wheel = (cx: number) => { g.push(R(cx - r, T / 2 - r, 2 * r, 2 * r, 'none', { rx: r, stroke: '#222', strokeWidth: 1 })) }
      wheel(r + 0.5); wheel(L - r - 0.5)
      g.push(R(r + 0.5, T / 2 - 0.5, L - 2 * r - 1, 1, f), R(L / 2 - 0.5, T / 2 - r, 1, r, f), R(L / 2 - 2, T / 2 - r - 0.5, 3, 1, '#222'), R(L - r - 2, T / 2 - r, 1, r, f), R(L - r - 3, T / 2 - r - 0.5, 3, 1, '#222'))
      o.push(<g key={rk++} transform={hor ? `translate(${b.x} ${b.y})` : `translate(${b.x + b.w} ${b.y}) rotate(90)`}>{g}</g>)
      break
    }
    case 'prikbord': { o.push(R(b.x, b.y, b.w, b.h, '#c8a070')); for (let i = 1; i < b.w - 1; i += 2) o.push(R(b.x + i, b.y + 0.3, 1.2, b.h - 0.6, CLOTH[i % CLOTH.length])); break }
    case 'whiteboard': o.push(R(b.x, b.y, b.w, b.h, '#999'), R(b.x + 0.4, b.y + 0.4, b.w - 0.8, b.h - 0.8, '#fff')); break
    case 'lavalamp': o.push(R(b.x + b.w / 2 - 1.5, b.y + b.h / 2 - 1.5, 3, 3, '#2a6ad0', { rx: 1.5 }), R(b.x + b.w / 2 - 0.5, b.y + b.h / 2 - 1, 1, 1.5, '#7dff6a')); break
    case 'bak': { const f = c ?? '#e08a2a'; o.push(R(b.x, b.y, b.w, b.h, dk(f)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, f)); lines(3, dk(f, 0.8)); break }
    case 'palet': { o.push(R(b.x, b.y, b.w, b.h, '#6a5238')); const n = Math.floor((hor ? b.w : b.h) / 2.5); for (let i = 0; i < n; i++) o.push(hor ? R(b.x + i * 2.5 + 0.3, b.y + 0.5, 2, b.h - 1, '#9a7a52') : R(b.x + 0.5, b.y + i * 2.5 + 0.3, b.w - 1, 2, '#9a7a52')); break }
    case 'vuilbak': { const f = c ?? '#333'; o.push(R(b.x, b.y, b.w, b.h, dk(f, 0.6)), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, f), R(b.x + 1, b.y + 1.5, b.w - 2, 0.7, dk(f, 0.6))); break }
    case 'trap': case 'ladder': {
      const f = m.t === 'ladder' ? '#d8a868' : '#a07850', vert = (m.k ?? 'n') === 'n' || m.k === 'z'
      o.push(R(b.x, b.y, b.w, b.h, m.t === 'ladder' ? '#2a2a2a' : '#4a3020'))
      const n = Math.floor((vert ? b.h : b.w) / 3)
      for (let i = 0; i < n; i++) o.push(vert ? R(b.x + 0.5, b.y + i * 3 + 0.5, b.w - 1, m.t === 'ladder' ? 1.2 : 2.2, f) : R(b.x + i * 3 + 0.5, b.y + 0.5, m.t === 'ladder' ? 1.2 : 2.2, b.h - 1, f))
      if (m.t === 'ladder') o.push(vert ? R(b.x, b.y, 1, b.h, f) : R(b.x, b.y, b.w, 1, f), vert ? R(b.x + b.w - 1, b.y, 1, b.h, f) : R(b.x, b.y + b.h - 1, b.w, 1, f))
      // pijl naar boven (richting k)
      const ax = b.x + b.w / 2, ay = b.y + b.h / 2
      const d = { n: [0, -1], z: [0, 1], w: [-1, 0], o: [1, 0] }[m.k ?? 'n']
      for (let i = 0; i < 3; i++) o.push(R(ax + d[0] * (i * 1.5 + 1) - 0.75, ay + d[1] * (i * 1.5 + 1) - 0.75, 1.5, 1.5, '#ffd23f'))
      break
    }
    case 'dakraam': o.push(R(b.x, b.y, b.w, b.h, '#7fd0ff', { opacity: 0.28 }), R(b.x, b.y, b.w, b.h, 'none', { stroke: '#c8a070', strokeWidth: 1, strokeDasharray: '2 1' })); break
    case 'doos': o.push(R(b.x, b.y, b.w, b.h, '#8a5a2a'), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#c08a4a'), R(b.x + b.w / 2 - 0.5, b.y + 0.5, 1, b.h - 1, '#e8c888')); break
    case 'pizza': o.push(R(b.x, b.y, b.w, b.h, '#b8a882'), R(b.x + 0.5, b.y + 0.5, b.w - 1, b.h - 1, '#e8dcb8'), R(b.x + b.w / 2 - 1.5, b.y + b.h / 2 - 1.5, 3, 3, '#c83a2a', { rx: 1.5 })); break
    case 'web': {
      const g = '#c8c8c8'
      for (let i = 1; i <= 3; i++) o.push(R(b.x, b.y + i * b.h / 4, i * b.w / 4, 0.5, g), R(b.x + i * b.w / 4, b.y, 0.5, i * b.h / 4, g))
      for (let i = 0; i < b.w; i += 1.5) o.push(R(b.x + i, b.y + i * b.h / b.w, 1, 1, g))
      break
    }
    case 'vlek': o.push(R(b.x, b.y + b.h * 0.2, b.w, b.h * 0.6, '#5a4a2a', { rx: b.h * 0.3, opacity: 0.55 }), R(b.x + b.w * 0.6, b.y, b.w * 0.3, b.h * 0.5, '#5a4a2a', { rx: b.h * 0.2, opacity: 0.45 })); break
    default: { const f = c ?? '#888'; o.push(R(b.x, b.y, b.w, b.h, dk(f)), R(b.x + 1, b.y + 1, b.w - 2, b.h - 2, f)) }
  }
  return o.filter((e): e is ReactElement => e !== null)
}

// vloerpatronen (SVG-patterns)
export function Patterns() {
  return <defs>
    <pattern id="v-hout" width="16" height="4" patternUnits="userSpaceOnUse"><rect width="16" height="4" fill="#b98a58" /><rect y="3.5" width="16" height="0.5" fill="#9a6e42" /><rect x="10" width="0.5" height="4" fill="#9a6e42" /></pattern>
    <pattern id="v-laminaat" width="16" height="4" patternUnits="userSpaceOnUse"><rect width="16" height="4" fill="#cdb898" /><rect y="3.5" width="16" height="0.5" fill="#b09a78" /><rect x="5" width="0.5" height="4" fill="#b09a78" /></pattern>
    <pattern id="v-tegel" width="4" height="4" patternUnits="userSpaceOnUse"><rect width="4" height="4" fill="#d8d4cc" /><rect width="4" height="0.5" fill="#b8b4ac" /><rect width="0.5" height="4" fill="#b8b4ac" /></pattern>
    <pattern id="v-tapijt" width="3" height="3" patternUnits="userSpaceOnUse"><rect width="3" height="3" fill="#5a5d66" /><rect x="1" y="1" width="1" height="1" fill="#666a74" /></pattern>
    <pattern id="v-buiten" width="8" height="8" patternUnits="userSpaceOnUse"><rect width="8" height="8" fill="#6a6e6a" /><rect width="8" height="0.6" fill="#555955" /><rect width="0.6" height="8" fill="#555955" /><rect x="3" y="3" width="1" height="1" fill="#7a7e7a" /></pattern>
  </defs>
}

/* muren: raster van halve tegels; een muur waar twee verschillende ruimtes (of binnen/buiten) elkaar raken */
function walls(v: Verdiep) {
  const G = 2, W = Math.round(v.w * G), H = Math.round(v.h * G)
  const own: number[][] = Array.from({ length: H }, () => Array(W).fill(-1))
  v.kamers.forEach((k, i) => k.r.forEach(([x, y, w, h]) => {
    for (let yy = Math.round(y * G); yy < Math.round((y + h) * G); yy++) for (let xx = Math.round(x * G); xx < Math.round((x + w) * G); xx++) if (own[yy]?.[xx] !== undefined) own[yy][xx] = i
  }))
  const at = (x: number, y: number) => (x < 0 || y < 0 || x >= W || y >= H) ? -1 : own[y][x]
  const segs: ReactElement[] = [], u = S / G, T = 2.2
  for (let y = 0; y <= H; y++) for (let x = 0; x <= W; x++) {
    if (x < W && at(x, y) !== at(x, y - 1) && (at(x, y) >= 0 || at(x, y - 1) >= 0)) segs.push(R(x * u - T / 2, y * u - T / 2, u + T, T, '#f4efe1'))
    if (y < H && at(x, y) !== at(x - 1, y) && (at(x, y) >= 0 || at(x - 1, y) >= 0)) segs.push(R(x * u - T / 2, y * u - T / 2, T, u + T, '#f4efe1'))
  }
  return segs
}

export type Pick = { kamer: Kamer; m?: Meubel }
/** Wat er in een kamer te zien is: krot + gekochte meubels; in je eigen kamer ook de nog te kopen meubels (ghost). */
export function zichtbaar(k: Kamer, owned: Record<string, Set<string>>, me: string) {
  const mine = k.van === me, heb = k.van ? owned[k.van] ?? new Set<string>() : null
  const list: { m: Meubel; ghost?: boolean; krot?: boolean }[] = []
  if (heb) for (const m of krot(k, heb)) list.push({ m, krot: true })
  for (const m of k.m) {
    if (!heb || m.vast || heb.has(m.id)) list.push({ m })
    else if (mine) list.push({ m, ghost: true })
  }
  return list
}
type Props = {
  v: Verdiep
  owned: Record<string, Set<string>>   // per huisgenoot: gekochte meubel-id's
  me: string
  eqOf: (n: string) => Eq
  plantHp: Record<string, number>
  alert: Set<string>                     // kamers met een poetstaak die nu open staat
  sel?: string                           // id van gekozen meubel of kamer
  onPick: (p: Pick) => void
}

export default function PlanView({ v, owned, me, eqOf, plantHp, alert, sel, onPick }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [px, setPx] = useState(0)
  useEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => setPx(el.clientWidth))
    ro.observe(el); setPx(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  const P = 1 // rand rond het plan, in tegels
  const VW = v.w + 2 * P, VH = v.h + 2 * P, tile = px / VW
  rk = 0

  const floors = v.kamers.map(k => k.r.map((r, i) => <rect key={k.id + i} x={r[0] * S} y={r[1] * S} width={r[2] * S} height={r[3] * S} fill={`url(#v-${k.vloer})`} />))
  const items: ReactElement[] = [], over: ReactElement[] = []
  for (const k of v.kamers) {
    const list = zichtbaar(k, owned, me)
    // tapijten en vloerdingen eerst, dakramen laatst
    const order = (t: string) => ['tapijt', 'vlek'].includes(t) ? 0 : t === 'dakraam' ? 2 : 1
    list.sort((a, b) => order(a.m.t) - order(b.m.t))
    for (const { m, ghost } of list) {
      const s = m.id === sel
      items.push(<g key={k.id + m.id} opacity={ghost ? 0.3 : 1} style={{ cursor: 'pointer' }}
        onClick={e => { e.stopPropagation(); onPick({ kamer: k, m }) }}>
        {draw(m)}
        {ghost && <rect x={m.r[0] * S} y={m.r[1] * S} width={m.r[2] * S} height={m.r[3] * S} fill="none" stroke="#ffd23f" strokeWidth={0.8} strokeDasharray="1.5 1" />}
      </g>)
      if (m.plant && plantHp[m.plant] !== undefined) {
        const hp = plantHp[m.plant], x = m.r[0] * S, y = (m.r[1] + m.r[3]) * S + 0.5, w = m.r[2] * S
        over.push(<g key={'hp' + m.id}><rect x={x} y={y} width={w} height={1.6} fill="#111" /><rect x={x + 0.3} y={y + 0.3} width={(w - 0.6) * hp / 100} height={1} fill={HP(hp)} /></g>)
      }
      if (s) over.push(<rect key={'sel' + m.id} x={m.r[0] * S - 1} y={m.r[1] * S - 1} width={m.r[2] * S + 2} height={m.r[3] * S + 2} fill="none" stroke="#ffd23f" strokeWidth={1} className="knipper" />)
    }
    const [x, y, w] = k.r[0]
    over.push(<text key={'n' + k.id} x={(x + 0.3) * S} y={(y + 0.3) * S + 3.2} fontSize={3.4} fill={k.van ? (byName[k.van]?.c ?? '#fff') : '#fff'} stroke="#0c2733" strokeWidth={0.8} paintOrder="stroke" className="font-pixel" style={{ pointerEvents: 'none' }}>{k.n}</text>)
    if (alert.has(k.id)) over.push(<g key={'!' + k.id} className="knipper" style={{ pointerEvents: 'none' }}>
      <rect x={(x + w - 1.3) * S} y={(y + 0.3) * S} width={6} height={7} fill="#ffd23f" stroke="#0c2733" strokeWidth={0.8} />
      <rect x={(x + w - 1.3) * S + 2.5} y={(y + 0.3) * S + 1.3} width={1} height={3} fill="#0c2733" /><rect x={(x + w - 1.3) * S + 2.5} y={(y + 0.3) * S + 5} width={1} height={1} fill="#0c2733" />
    </g>)
    if (k.id === sel) k.r.forEach((r, i) => over.push(<rect key={'ks' + k.id + i} x={r[0] * S + 1} y={r[1] * S + 1} width={r[2] * S - 2} height={r[3] * S - 2} fill="none" stroke="#ffd23f" strokeWidth={1} strokeDasharray="2 1" className="knipper" />))
  }
  const opening = (o: Opening, raam: boolean, i: number) => {
    const T = raam ? 2.4 : 3.2, x = o.x * S, y = o.y * S, l = o.l * S
    const r = o.d === 'h' ? [x, y - T / 2, l, T] : [x - T / 2, y, T, l]
    return <g key={(raam ? 'r' : 'd') + i}>
      <rect x={r[0]} y={r[1]} width={r[2]} height={r[3]} fill={raam ? '#7fd0ff' : '#c9a46a'} />
      {raam && (o.d === 'h' ? <rect x={x} y={y - 0.3} width={l} height={0.6} fill="#fff" /> : <rect x={x - 0.3} y={y} width={0.6} height={l} fill="#fff" />)}
    </g>
  }

  return <div ref={box} className="relative w-full select-none">
    <svg viewBox={`${-P * S} ${-P * S} ${VW * S} ${VH * S}`} className="pix block h-auto w-full" role="img" aria-label={'Grondplan ' + v.n}>
      <Patterns />
      <g onClick={e => {
        // klik op een vloer: kamer onder de muis zoeken
        const svg = e.currentTarget.ownerSVGElement; if (!svg) return
        const pt = svg.createSVGPoint(); pt.x = e.clientX; pt.y = e.clientY
        const q = pt.matrixTransform(svg.getScreenCTM()?.inverse()); const tx = q.x / S, ty = q.y / S
        const k = v.kamers.find(k => k.r.some(([x, y, w, h]) => tx >= x && tx < x + w && ty >= y && ty < y + h))
        if (k) onPick({ kamer: k })
      }}>{floors}</g>
      {items}
      {walls(v)}
      {v.deuren.map((o, i) => opening(o, false, i))}
      {v.ramen.map((o, i) => opening(o, true, i))}
      {over}
      {v.labels?.map((l, i) => <text key={'l' + i} x={l.x * S} y={l.y * S} fontSize={3.6} fill="#a9c3c9" textAnchor="middle" className="font-pixel">{l.t}</text>)}
    </svg>
    {/* huisgenoten in hun kamer */}
    {tile > 0 && v.kamers.filter(k => k.van && k.plek && byName[k.van]).map(k => {
      const p = byName[k.van!], [x, y] = k.plek!
      return <div key={'av' + k.id} className="pointer-events-none absolute" style={{ left: (x + P) * tile, top: (y + P) * tile, transform: 'translate(-50%, -100%)' }}>
        <Avatar p={p} eq={eqOf(p.n)} walk={p.n === me} size={Math.max(28, tile * 2.6)} />
      </div>
    })}
  </div>
}
