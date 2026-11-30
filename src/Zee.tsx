// Decoratieve achtergrond: nachtelijk kanaal met sterren, belletjes en zwemmende vissen.
// Tik op een vis (waar geen kaart of knop over ligt) en hij schiet weg; het toestel telt je vangst
// (localStorage 'snoek-vissen'), goed voor twee geheime achievements.
import { useEffect, useRef, useState, type CSSProperties } from 'react'

type Soort = 'snoek' | 'voorn' | 'baars' | 'goud'
const ART: Record<Soort, string[]> = {
  snoek: [
    '....KKK.........',
    '.KKKGGGGGGGGK.KK',
    'KgegggyggggygKfK',
    'KmgggggggyggggK.',
    '.KlllllllgggK.fK',
    '..KKKKKKKKKK..KK',
  ],
  voorn: [
    '...KKKKK..KK',
    '.KKssssssKrK',
    'KessssssssrK',
    '.KwwwwwwsKrK',
    '...KrKKKK.KK',
  ],
  baars: [
    '..K.K.K......',
    '.KrKrKrKKK..K',
    'KeyDyyDyyDKyK',
    'KyyDyyDyyDKyK',
    '.KwwwwwwwKKyK',
    '..KrKKKKK..KK',
  ],
  goud: [
    '..KKKK..KK',
    '.KooooKKoK',
    'KeoooooKoK',
    '.KyyyyoKoK',
    '..KKKK..KK',
  ],
}
const KLR: Record<string, string> = {
  K: '#0a1c24', G: '#2f5822', g: '#5d8f3a', y: '#d6cc68', l: '#d6dea0', f: '#c46830', e: '#f2f2f2', m: '#28401e',
  s: '#9fb4bc', w: '#dfe8ea', r: '#c8443a', D: '#3c4a22', o: '#ffb020',
}
// per soort andere tinten voor dezelfde letters
const KLR_SOORT: Partial<Record<Soort, Record<string, string>>> = {
  baars: { y: '#a8b048', w: '#e6e2b0', r: '#d0602a' },
  goud: { y: '#ffe070' },
}
const NAAM: Record<Soort, string> = { snoek: 'Snoek', voorn: 'Voorn', baars: 'Baars', goud: 'Gouden vis' }

export function Vis({ soort, size }: { soort: Soort; size: number }) {
  const a = ART[soort], w = a[0].length, h = a.length, k = { ...KLR, ...KLR_SOORT[soort] }
  return (
    <svg className="pix" width={size} height={size * h / w} viewBox={`0 0 ${w} ${h}`} aria-hidden>
      {a.flatMap((r, y) => [...r].map((c, x) => c === '.' ? null : <rect key={x + '-' + y} x={x} y={y} width={1.02} height={1.02} fill={k[c]} />))}
    </svg>
  )
}

const VISSEN: { soort: Soort; top: string; size: number; dur: number; delay: number; terug: boolean }[] = [
  { soort: 'snoek', top: '18%', size: 64, dur: 46, delay: -10, terug: false },
  { soort: 'voorn', top: '29%', size: 30, dur: 30, delay: -4, terug: true },
  { soort: 'baars', top: '37%', size: 40, dur: 38, delay: -20, terug: false },
  { soort: 'snoek', top: '47%', size: 44, dur: 60, delay: -38, terug: true },
  { soort: 'voorn', top: '55%', size: 26, dur: 26, delay: -15, terug: false },
  { soort: 'baars', top: '63%', size: 34, dur: 42, delay: -7, terug: true },
  { soort: 'snoek', top: '74%', size: 80, dur: 52, delay: -24, terug: false },
  { soort: 'voorn', top: '84%', size: 28, dur: 34, delay: -28, terug: true },
  { soort: 'baars', top: '91%', size: 30, dur: 48, delay: -33, terug: false },
  // zeldzaam: zwemt maar 10% van de tijd voorbij (± 30 s per 5 min), op een willekeurig moment
  { soort: 'goud', top: '68%', size: 28, dur: 300, delay: -Math.random() * 300, terug: true },
]
const BELLEN = [
  { left: '6%', size: 6, dur: 11, delay: -2 },
  { left: '14%', size: 4, dur: 14, delay: -9 },
  { left: '31%', size: 8, dur: 17, delay: -5 },
  { left: '52%', size: 4, dur: 12, delay: -11 },
  { left: '68%', size: 6, dur: 15, delay: -1 },
  { left: '83%', size: 8, dur: 13, delay: -7 },
  { left: '94%', size: 4, dur: 10, delay: -4 },
]
const UITROEP = ['Blub!', 'Plons!', 'Hap!', 'Splash!', 'Gevangen!']
const ONTSNAPT = ['Ontsnapt!', 'Net mis!', 'Te glad!', 'Weg is hij!', 'Blub…']
// een gewone vis telt maar af en toe: kans per tik, en ten vroegste een paar minuten na de vorige vangst
const KANS = 0.3, WACHT = 3 * 60_000

export const VANGST_KEY = 'snoek-vissen'
export type Vangst = { n: number; goud: number; laatst?: number }
export function leesVangst(): Vangst {
  try { return { n: 0, goud: 0, ...JSON.parse(localStorage.getItem(VANGST_KEY) || '{}') } } catch { return { n: 0, goud: 0 } }
}

type Plons = { id: number; x: number; y: number; t: string; goud: boolean }
type Schrik = { id: number; x: number; y: number; i: number }

/** Ligt er op dit punt iets met een eigen achtergrond (kaart, balk, knop) over de zee? */
function bedekt(el: Element | null) {
  for (let e = el; e && e !== document.body && e !== document.documentElement; e = e.parentElement) {
    if (e.closest('button, a, input, textarea, select, label, [role="button"], [role="dialog"]')) return true
    const s = getComputedStyle(e)
    if (s.backgroundImage !== 'none' || !/^(transparent|rgba\(0, 0, 0, 0\))$/.test(s.backgroundColor)) return true
  }
  return false
}

export function Zee() {
  const refs = useRef<(HTMLDivElement | null)[]>([])
  const [ronde, setRonde] = useState<number[]>(() => VISSEN.map(() => 0))
  const [plons, setPlons] = useState<Plons[]>([])
  const [schrik, setSchrik] = useState<Schrik[]>([])

  useEffect(() => {
    let start: { x: number; y: number; t: number } | null = null, id = 0
    const down = (e: PointerEvent) => { start = { x: e.clientX, y: e.clientY, t: Date.now() } }
    const up = (e: PointerEvent) => {
      // enkel een korte tik, geen scroll of sleep
      if (!start || Math.hypot(e.clientX - start.x, e.clientY - start.y) > 12 || Date.now() - start.t > 600) return
      if (bedekt(e.target as Element)) return
      const i = refs.current.findIndex(el => {
        const r = el?.querySelector('svg')?.getBoundingClientRect()
        return r && e.clientX > r.left - 10 && e.clientX < r.right + 10 && e.clientY > r.top - 10 && e.clientY < r.bottom + 10
      })
      if (i < 0) return
      const r = refs.current[i]!.querySelector('svg')!.getBoundingClientRect(), v = VISSEN[i], goud = v.soort === 'goud'
      const st = leesVangst(), nu = Date.now()
      const telt = goud || (nu - (st.laatst ?? 0) > WACHT && Math.random() < KANS)
      if (telt) {
        st.n++; if (goud) st.goud++; st.laatst = nu
        try { localStorage.setItem(VANGST_KEY, JSON.stringify(st)) } catch { /* privémodus */ }
      }
      const kies = (l: string[]) => l[Math.floor(Math.random() * l.length)]
      const t = goud ? 'Gouden vis! ✨ Doe een wens' : telt ? `${kies(UITROEP)} ${NAAM[v.soort]} · 🐟 ${st.n}` : kies(ONTSNAPT)
      const p = { id: ++id, x: e.clientX, y: e.clientY, t, goud }, s = { id, x: r.left, y: r.top, i }
      setPlons(l => [...l, p]); setSchrik(l => [...l, s])
      setRonde(l => l.map((n, j) => j === i ? n + 1 : n)) // vis begint opnieuw buiten beeld
      setTimeout(() => { setPlons(l => l.filter(x => x !== p)); setSchrik(l => l.filter(x => x !== s)) }, 1800)
      navigator.vibrate?.(goud ? [30, 40, 30] : 15)
    }
    document.addEventListener('pointerdown', down, { passive: true })
    document.addEventListener('pointerup', up, { passive: true })
    return () => { document.removeEventListener('pointerdown', down); document.removeEventListener('pointerup', up) }
  }, [])

  return (
    <div className="zee" aria-hidden>
      <div className="sterren" />
      <div className="sterren sterren-2" />
      {BELLEN.map((b, i) => <span key={i} className="bel" style={{ left: b.left, width: b.size, height: b.size, animationDuration: b.dur + 's', animationDelay: b.delay + 's' }} />)}
      {VISSEN.map((v, i) => {
        // na een tik: opnieuw van buiten beeld (de gouden vis laat minstens een kwartier op zich wachten)
        const delay = ronde[i] === 0 ? v.delay : v.soort === 'goud' ? 900 : 4
        return (
          <div key={i + '-' + ronde[i]} ref={el => { refs.current[i] = el }} className={'zwem' + (v.terug ? ' terug' : '') + (v.soort === 'goud' ? ' zelden' : '')}
            style={{ top: v.top, animationDuration: v.dur + 's', animationDelay: delay + 's' }}>
            <div className="dobber"><Vis soort={v.soort} size={v.size} /></div>
          </div>
        )
      })}
      {schrik.map(s => {
        const v = VISSEN[s.i]
        return <div key={s.id} className={'schrik' + (v.terug ? ' terug' : '')} style={{ left: s.x, top: s.y }}><Vis soort={v.soort} size={v.size} /></div>
      })}
      {plons.map(p => (
        <div key={p.id} className="plons" style={{ left: p.x, top: p.y }}>
          {[0, 1, 2, 3, 4, 5].map(k => <span key={k} className="spat" style={{ '--a': k * 60 + 'deg' } as CSSProperties} />)}
          {/* gecentreerd boven de tik, maar altijd minstens 8px binnen het scherm */}
          <b ref={el => {
            if (!el) return
            const w = el.offsetWidth, rand = 8
            el.style.left = Math.min(Math.max(-w / 2, rand - p.x), window.innerWidth - rand - p.x - w) + 'px'
          }} className={'font-pixel ' + (p.goud ? 'text-coin' : '')}>{p.t}</b>
        </div>
      ))}
      <div className="golven" />
    </div>
  )
}
