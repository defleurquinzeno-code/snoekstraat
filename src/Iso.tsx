import { useEffect, useRef, useState } from 'react'
import type { ReactElement } from 'react'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { byName } from './data'
import { S, HP, dk, draw, Patterns, zichtbaar } from './Plan'
import type { Plan, Meubel, Pick } from './Plan'

/* ---------- Isometrisch poppenhuis ----------
   Zelfde plan als het bovenaanzicht, maar schuin van voren (kant van de koer) bekeken:
   verdiepingen gestapeld op een grasblok, hoge muren enkel achteraan, vooraan open.
   x loopt naar rechtsonder, y naar linksonder, z omhoog. Eenheid: tegels van 50 cm. */
const U = 6          // schermpixels per tegel langs een as
const FH = 4.5       // hoogte van een verdieping (muren)
const GAP = 2.2      // extra ruimte tussen gestapelde verdiepingen
const LOW = 0.6      // binnenmuren en voorgevels: laag, zodat je binnen kijkt
// pastelpalet: lichte muren met warme schaduwkant, blauwe randen, paarse nacht
const C = { muurZ: '#f6dcd6', muurO: '#e6b9b6', kap: '#6f8ccb', plaatZ: '#6f8ccb', plaatO: '#536fae', glasZ: '#fbf1f4', glasO: '#efd9e3',
  gras: '#86b994', aardeZ: '#5d4a78', aardeO: '#463a60', stoep: '#b9b4cc', nacht: '#2e2640' }
const P = (x: number, y: number, z: number): [number, number] => [(x - y) * U, (x + y) * U / 2 - z * U]
const pts = (a: [number, number][]) => a.map(p => p[0].toFixed(2) + ',' + p[1].toFixed(2)).join(' ')
// het platte 2D-plan (S px per tegel) op hoogte z leggen
const flat = (z: number) => `matrix(${U / S} ${U / (2 * S)} ${-U / S} ${U / (2 * S)} 0 ${-z * U})`

// hoogte per soort (tegels); ontbreekt = 1
const H: Record<string, number> = {
  bed: 0.9, matras: 0.3, zetel: 1.4, fauteuil: 1.4, poef: 0.8, tafel: 1.5, bijzettafel: 1.1, nachtkast: 1, stoel: 0.9,
  bureaustoel: 0.9, kast: 4, commode: 2, tvmeubel: 1, rek: 3.2, boekenkast: 4, kleerrek: 3, bureau: 1.5, tapijt: 0.04,
  aanrecht: 1.8, spoelbak: 0.04, kookplaat: 0.04, koelkast: 3.6, wc: 0.9, lavabo: 1.7, douche: 0.2, bad: 1.1, wasmachine: 3.4,
  bak: 1, palet: 0.8, vuilbak: 1.6, prikbord: 2, whiteboard: 3, lavalamp: 0.8, doos: 1, pizza: 0.1, vlek: 0.02, web: 0.02, tv: 1.2,
}
const KLEUR: Record<string, string> = {
  bed: '#3b3b44', matras: '#a89a74', zetel: '#d8cfc0', fauteuil: '#d8cfc0', poef: '#d8cfc0', tafel: '#a0703f', bijzettafel: '#a0703f',
  nachtkast: '#a0703f', stoel: '#d8d4cc', bureaustoel: '#222222', kast: '#8a5a32', commode: '#8a5a32', tvmeubel: '#8a5a32', rek: '#d8b27a',
  boekenkast: '#d8b27a', kleerrek: '#cccccc', bureau: '#e8e8e8', aanrecht: '#e6e6e6', koelkast: '#b8c0c6', wc: '#eeeeee', lavabo: '#e8e8e8',
  douche: '#9fd8ff', bad: '#eeeeee', wasmachine: '#eeeeee', bak: '#e08a2a', palet: '#8a6a48', vuilbak: '#333333', prikbord: '#c8a070',
  whiteboard: '#eeeeee', lavalamp: '#2a6ad0', doos: '#c08a4a', tv: '#111111',
}
const VLAK = new Set(['tapijt', 'vlek', 'web', 'pizza', 'spoelbak', 'kookplaat'])

type Item = { key: number; el: ReactElement }
let seq = 0
// doos met zichtbare boven-, zuid- (links) en oostkant (rechts)
function doos(x: number, y: number, w: number, d: number, z0: number, h: number, kleur: string | [string, string], top?: ReactElement | string, props: Record<string, unknown> = {}) {
  const z1 = z0 + h, c = typeof kleur === 'string' ? kleur : kleur[0]
  const zuid = typeof kleur === 'string' ? dk(kleur, 0.78) : kleur[0], oost = typeof kleur === 'string' ? dk(kleur, 0.62) : kleur[1]
  return <g key={'b' + seq++} {...props}>
    {h > 0.05 && <>
      <polygon points={pts([P(x, y + d, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x, y + d, z1)])} fill={zuid} />
      <polygon points={pts([P(x + w, y, z0), P(x + w, y + d, z0), P(x + w, y + d, z1), P(x + w, y, z1)])} fill={oost} />
    </>}
    {typeof top === 'string' || top === undefined
      ? <polygon points={pts([P(x, y, z1), P(x + w, y, z1), P(x + w, y + d, z1), P(x, y + d, z1)])} fill={top ?? c} />
      : top}
  </g>
}

const LEAF = ['..g..g..', '.gGg.Gg.', 'gGgGgGgG', '.GgGgGg.', 'gGgGgGgg', '.gGgGgG.', '..tttt..', '..TTTT..']
const TREE = ['...pPp...', '..pPpPp..', '.pPpPpPp.', 'pPpPpPpPp', '.pPpPpPp.', '..pPpPp..', '....b....', '....b....', '...bbb...']
const SC: Record<string, string> = { g: '#3fae4a', G: '#1f6e34', t: '#d9774a', T: '#a8512c', p: '#ff7aa8', P: '#d84a7a', b: '#6a4a30' }
// rechtopstaand pixelplaatje (plant, boom) met de voet op schermpunt (sx, sy)
function sprite(m: string[], sx: number, sy: number, px: number) {
  const w = m[0].length * px, h = m.length * px, o: ReactElement[] = []
  m.forEach((row, yy) => [...row].forEach((ch, xx) => { if (SC[ch]) o.push(<rect key={xx + '-' + yy} x={sx - w / 2 + xx * px} y={sy - h + yy * px} width={px + 0.05} height={px + 0.05} fill={SC[ch]} />) }))
  return o
}

/** Eén meubel als 3D-blok (of plaatje), met het 2D-ontwerp als bovenkant. */
function meubel3d(m: Meubel, z0: number, onClick: () => void, opts: { ghost?: boolean; sel?: boolean; hp?: number }) {
  const [x, y, w, d] = m.r, c = m.c ?? KLEUR[m.t] ?? '#888888'
  const g: ReactElement[] = []
  if (m.t === 'dakraam') return null
  if (m.t === 'plant' || m.t === 'fiets') {
    const [sx, sy] = P(x + w / 2, y + d / 2, z0)
    if (m.t === 'plant') {
      const sz = Math.min(w, d) * U * 0.32
      g.push(...sprite(LEAF, sx, sy + sz, sz))
      if (opts.hp !== undefined) g.push(<rect key="hb" x={sx - 8 * sz / 2} y={sy - 7.5 * sz} width={8 * sz} height={1.6} fill="#111" />, <rect key="hp" x={sx - 8 * sz / 2 + 0.3} y={sy - 7.5 * sz + 0.3} width={(8 * sz - 0.6) * opts.hp / 100} height={1} fill={HP(opts.hp)} />)
    } else {
      // fiets: zijaanzicht rechtop
      const L = Math.max(w, d) * U * 0.9, s = L / (Math.max(w, d) * S)
      g.push(<g key="f" transform={`translate(${sx - L / 2} ${sy - 0.9 * S * s * 1.1}) scale(${s})`}>{draw({ ...m, r: [0, 0, Math.max(w, d), 0.9] })}</g>)
    }
  } else if (m.t === 'trap' || m.t === 'ladder') {
    if (m.neer) {
      // gat in de vloer met een lage leuning
      g.push(<polygon key="gat" points={pts([P(x, y, z0 + 0.01), P(x + w, y, z0 + 0.01), P(x + w, y + d, z0 + 0.01), P(x, y + d, z0 + 0.01)])} fill="#1a1410" />)
      g.push(doos(x + w - 0.12, y, 0.12, d, z0, 1.6, '#d8a868'))
    } else {
      const k = m.k ?? 'n', vert = k === 'n' || k === 'z', len = vert ? d : w, n = Math.max(3, Math.round(len / 0.55)), st = len / n
      const col = m.t === 'ladder' ? '#d8a868' : '#a07850'
      for (let i = 0; i < n; i++) {
        // trede i: van de lage kant naar de hoge kant (k = richting omhoog)
        const j = (k === 'n' || k === 'w') ? n - 1 - i : i
        const hz = FH * (i + 1) / n
        const sx = vert ? x : x + j * st, sy = vert ? y + j * st : y, sw = vert ? w : st, sd = vert ? st : d
        g.push(m.t === 'ladder' ? doos(sx, sy, sw, sd, z0 + hz - 0.15, 0.15, col) : doos(sx, sy, sw, sd, z0, hz, col))
      }
    }
  } else {
    const h = H[m.t] ?? 1, z1 = z0 + h
    const top = <g key="t" transform={flat(z1)}>{draw(m)}</g>
    // bovenkant tekenen op een effen ondergrond, zodat open patronen (rek, stoel) niet doorzichtig zijn
    g.push(doos(x, y, w, d, z0, h, c, <g key="tt"><polygon points={pts([P(x, y, z1), P(x + w, y, z1), P(x + w, y + d, z1), P(x, y + d, z1)])} fill={VLAK.has(m.t) ? 'none' : dk(c, 0.9)} />{top}</g>))
  }
  if (opts.sel) {
    const z1 = z0 + (m.t === 'plant' || m.t === 'fiets' ? 0 : H[m.t] ?? 1)
    g.push(<polygon key="sel" points={pts([P(x, y, z1), P(x + w, y, z1), P(x + w, y + d, z1), P(x, y + d, z1)])} fill="none" stroke="#ffd23f" strokeWidth={1} className="knipper" />)
  }
  if (opts.ghost) g.push(<polygon key="gh" points={pts([P(x, y, z0), P(x + w, y, z0), P(x + w, y + d, z0), P(x, y + d, z0)])} fill="none" stroke="#ffd23f" strokeWidth={0.6} strokeDasharray="1.5 1" />)
  return <g style={{ cursor: 'pointer' }} opacity={opts.ghost ? 0.35 : 1} onClick={e => { e.stopPropagation(); onClick() }}>{g}</g>
}

type Props = {
  plan: Plan
  vd: number | null                    // null = alle verdiepingen gestapeld
  owned: Record<string, Set<string>>
  me: string
  eqOf: (n: string) => Eq
  plantHp: Record<string, number>
  alert: Set<string>
  sel?: string
  onPick: (p: Pick) => void
  onFloor: (i: number) => void          // klik in het overzicht: open die verdieping
}

export default function IsoView({ plan, vd, owned, me, eqOf, plantHp, alert, sel, onPick, onFloor }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [px, setPx] = useState(0)
  useEffect(() => {
    const el = box.current; if (!el) return
    const ro = new ResizeObserver(() => setPx(el.clientWidth))
    ro.observe(el); setPx(el.clientWidth)
    return () => ro.disconnect()
  }, [])
  seq = 0
  const shown = plan.verdiepen.map((v, i) => ({ v, i })).filter(x => vd === null || x.i === vd)
  const base = (j: number) => vd === null ? j * (FH + GAP) : 0  // j = positie in de stapel
  const ground = shown.some(x => x.i === 0)
  const W = Math.max(...shown.map(x => x.v.w)), D = Math.max(...shown.map(x => x.v.h))

  // schermgrenzen voor de viewBox
  const top = base(shown.length - 1) + FH + 1
  const corners: [number, number][] = []
  for (const cx of [-1.6, W + 1.6]) for (const cy of [-2.7, D + 1.6]) for (const cz of [-2.5, top]) corners.push(P(cx, cy, cz))
  // ruimte rechts voor de namen van de verdiepingen in het overzicht
  const minX = Math.min(...corners.map(c => c[0])), maxX = Math.max(...corners.map(c => c[0])) + (vd === null ? 44 : 0)
  const minY = Math.min(...corners.map(c => c[1])), maxY = Math.max(...corners.map(c => c[1]))
  const vbW = maxX - minX, vbH = maxY - minY, scale = px / vbW

  const layers: ReactElement[] = []
  const avatars: { n: string; sx: number; sy: number }[] = []
  // grasblok met stoep (straatkant = achteraan)
  if (ground) {
    const g0 = plan.verdiepen[0]
    layers.push(doos(-1.5, -2.6, g0.w + 3, g0.h + 4.1, -2.4, 2, [C.aardeZ, C.aardeO], C.gras))
    layers.push(doos(-1.5, -2.6, g0.w + 3, 2, -0.4, 0.02, C.stoep, C.stoep))
    const [tx, ty] = P(-1, g0.h + 0.8, -0.4), [ux, uy] = P(g0.w + 0.9, g0.h - 4, -0.4)
    layers.push(<g key="bomen" style={{ pointerEvents: 'none' }}>{sprite(TREE, tx, ty, 2.6)}{sprite(TREE, ux, uy, 2.2)}</g>)
    const [sx, sy] = P(g0.w / 2, -1.6, -0.4)
    layers.push(<text key="straat" x={sx} y={sy} fontSize={5} fill="#e8e8e8" textAnchor="middle" className="font-pixel" style={{ pointerEvents: 'none' }}>straat</text>)
  }

  shown.forEach(({ v, i }, j) => {
    const z = base(j), items: Item[] = []
    // vloerplaat per kamer, met het vloerpatroon als bovenkant
    for (const k of v.kamers) for (const r of k.r) {
      const [x, y, w, d] = r
      layers.push(doos(x, y, w, d, z - 0.45, 0.45, [C.plaatZ, C.plaatO],
        <g key="v" transform={flat(z)}><rect x={x * S} y={y * S} width={w * S} height={d * S} fill={`url(#v-${k.vloer})`}
          style={{ cursor: 'pointer' }} onClick={e => { e.stopPropagation(); if (vd === null) onFloor(i); else onPick({ kamer: k }) }} />
          {vd !== null && k.id === sel && <rect x={x * S + 1} y={y * S + 1} width={w * S - 2} height={d * S - 2} fill="none" stroke="#ffd23f" strokeWidth={1} strokeDasharray="2 1" className="knipper" />}
        </g>))
    }

    // muren op een raster van halve tegels (zoals in het bovenaanzicht)
    const G = 2, CW = Math.round(v.w * G), CH = Math.round(v.h * G)
    const own: number[][] = Array.from({ length: CH }, () => Array(CW).fill(-1))
    v.kamers.forEach((k, ki) => k.r.forEach(([x, y, w, h]) => {
      for (let yy = Math.round(y * G); yy < Math.round((y + h) * G); yy++) for (let xx = Math.round(x * G); xx < Math.round((x + w) * G); xx++) if (own[yy]?.[xx] !== undefined) own[yy][xx] = ki
    }))
    const at = (x: number, y: number) => (x < 0 || y < 0 || x >= CW || y >= CH) ? -1 : own[y][x]
    const inOpening = (list: typeof v.deuren, dir: 'h' | 'v', a: number, b: number) =>
      list.some(o => o.d === dir && Math.abs((dir === 'h' ? o.y : o.x) - a) < 0.01 && b >= (dir === 'h' ? o.x : o.y) - 0.01 && b + 0.5 <= (dir === 'h' ? o.x : o.y) + o.l + 0.01)
    const T = 0.25, wc: [string, string] = [C.muurZ, C.muurO], glas: [string, string] = [C.glasZ, C.glasO]
    const wall = (x: number, y: number, w: number, d: number, hoog: boolean, raam: boolean) => {
      const h = hoog ? FH : LOW
      if (!raam) return doos(x, y, w, d, z, h, wc, C.kap)
      if (!hoog) return doos(x, y, w, d, z, h, glas, C.kap)
      // raam in een hoge muur: borstwering, glas met een donker kader, bovenstuk
      return <g key={'r' + seq++}>{doos(x, y, w, d, z, 1.2, wc, C.kap)}{doos(x, y, w, d, z + 1.2, 0.12, ['#8a5a66', '#6e4652'])}{doos(x, y, w, d, z + 1.32, 2.06, glas, C.glasZ)}{doos(x, y, w, d, z + 3.38, 0.12, ['#8a5a66', '#6e4652'])}{doos(x, y, w, d, z + 3.5, FH - 3.5, wc, C.kap)}</g>
    }
    for (let yy = 0; yy <= CH; yy++) for (let xx = 0; xx <= CW; xx++) {
      const X = xx / G, Y = yy / G
      // horizontale muur op hoogte Y tussen cel erboven en eronder
      if (xx < CW) {
        const a = at(xx, yy - 1), b = at(xx, yy)
        if (a !== b && (a >= 0 || b >= 0) && !inOpening(v.deuren, 'h', Y, X))
          items.push({ key: X + Y, el: wall(X, Y - T / 2, 0.5, T, a === -1, inOpening(v.ramen, 'h', Y, X)) })
      }
      // verticale muur op X tussen cel links en rechts
      if (yy < CH) {
        const a = at(xx - 1, yy), b = at(xx, yy)
        if (a !== b && (a >= 0 || b >= 0) && !inOpening(v.deuren, 'v', X, Y))
          items.push({ key: X + Y, el: wall(X - T / 2, Y, T, 0.5, a === -1, inOpening(v.ramen, 'v', X, Y)) })
      }
    }

    // meubels
    for (const k of v.kamers) {
      const list = zichtbaar(k, owned, me)
      const vol = list.filter(x => !VLAK.has(x.m.t) && !['plant', 'fiets', 'trap', 'ladder', 'dakraam', 'lavalamp'].includes(x.m.t))
      for (const { m, ghost } of list) {
        // staat het op iets anders (plant op een kast, spoelbak in het aanrecht)? dan daarop zetten
        const cx = m.r[0] + m.r[2] / 2, cy = m.r[1] + m.r[3] / 2, area = m.r[2] * m.r[3]
        const onder = vol.filter(o => o.m !== m && o.m.r[2] * o.m.r[3] > area && cx > o.m.r[0] && cx < o.m.r[0] + o.m.r[2] && cy > o.m.r[1] && cy < o.m.r[1] + o.m.r[3])
        const z0 = z + Math.max(0, ...onder.map(o => H[o.m.t] ?? 1))
        const el = meubel3d(m, z0, () => vd === null ? onFloor(i) : onPick({ kamer: k, m }),
          { ghost, sel: vd !== null && m.id === sel, hp: m.plant ? plantHp[m.plant] : undefined })
        if (!el) continue
        // vloerdingen eerst, de rest volgens diepte (achteraan eerst)
        items.push({ key: VLAK.has(m.t) ? -1000 + cx + cy : cx + cy + (z0 - z) * 0.01 + 0.05, el: <g key={k.id + m.id}>{el}</g> })
      }
      if (k.van && k.plek && byName[k.van]) { const [sx, sy] = P(k.plek[0], k.plek[1], z); avatars.push({ n: k.van, sx, sy }) }
      if (vd !== null && alert.has(k.id)) {
        const [x, y, w, d] = k.r[0], [sx, sy] = P(x + w / 2, y + d / 2, z + FH - 0.5)
        items.push({ key: 9999, el: <g key={'!' + k.id} className="knipper" style={{ pointerEvents: 'none' }}>
          <rect x={sx - 3} y={sy - 4} width={6} height={8} fill="#ffd23f" stroke="#0c2733" strokeWidth={0.8} />
          <rect x={sx - 0.5} y={sy - 2.6} width={1} height={3.4} fill="#0c2733" /><rect x={sx - 0.5} y={sy + 1.6} width={1} height={1} fill="#0c2733" />
        </g> })
      }
      // naam van de kamer op de vloer
      const [lx, ly] = P(k.r[0][0] + 0.4, k.r[0][1] + 1.2, z)
      items.push({ key: 9000, el: <text key={'n' + k.id} x={lx} y={ly} fontSize={4.2} fill={k.van ? (byName[k.van]?.c ?? '#fff') : '#fff'} stroke={C.nacht} strokeWidth={0.9} paintOrder="stroke" className="font-pixel" style={{ pointerEvents: 'none' }}>{k.n}</text> })
    }
    items.sort((a, b) => a.key - b.key)
    layers.push(<g key={'vd' + v.id}>{items.map(x => x.el)}</g>)
    if (vd === null) {
      const [sx, sy] = P(v.w + 0.8, -0.4, z + 0.6)
      layers.push(<text key={'vn' + v.id} x={sx} y={sy} fontSize={5} fill="#f4efe1" stroke={C.nacht} strokeWidth={1} paintOrder="stroke" textAnchor="start" className="font-pixel" style={{ pointerEvents: 'none' }}>{v.n}</text>)
    }
  })

  return <div ref={box} className="relative w-full select-none">
    <svg viewBox={`${minX} ${minY} ${vbW} ${vbH}`} className="pix block h-auto w-full" role="img" aria-label="Huis in 3D">
      <Patterns />
      {layers}
    </svg>
    {/* mannetjes enkel in de weergave per verdieping (in de stapel zouden ze door de vloeren heen steken) */}
    {vd !== null && scale > 0 && avatars.map(a => byName[a.n] && <div key={'av' + a.n} className="pointer-events-none absolute"
      style={{ left: (a.sx - minX) * scale, top: (a.sy - minY) * scale, transform: 'translate(-50%, -92%)' }}>
      <Avatar p={byName[a.n]} eq={eqOf(a.n)} walk={a.n === me} size={Math.max(30, U * 3.6 * scale)} />
    </div>)}
  </div>
}
