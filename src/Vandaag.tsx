// Strook "Vandaag" onder het huis, met de gidssnoek: hij zwemt naar het dringendste kaartje en tikt
// ertegen. Is alles in orde, dan dobbert hij rond en blaast belletjes. Tik op de snoek voor een tip.
import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { Vis } from './Zee'

export type Item = {
  k: string
  i: string        // icoon
  t: string        // titel
  s?: string       // onderregel
  urg?: 0 | 1 | 2  // 0 = info, 1 = vandaag, 2 = dringend (snoek zwemt erheen)
  go: () => void
}

const PRAAT = ['Blub.', 'Alles kits in de Snoekstraat.', 'Ik zwem hier gewoon wat rond.', 'Heb je al water gedronken? De planten wel?', 'Snokkers zijn geen vis. Of wel?', 'Blub blub. Dat is snoeks voor "goed bezig".']

export default function Vandaag({ items }: { items: Item[] }) {
  const rij = useRef<HTMLDivElement>(null)
  const kaart = useRef<(HTMLButtonElement | null)[]>([])
  const doel = items.findIndex(x => x.urg === 2)
  const [x, setX] = useState(0)
  const [rechts, setRechts] = useState(false)
  const [praat, setPraat] = useState('')
  const vorige = useRef(0)

  // positie van de snoek: midden boven het doel-kaartje (of rustig in het midden als alles in orde is)
  const meet = useCallback(() => {
    const r = rij.current; if (!r) return
    const el = doel >= 0 ? kaart.current[doel] : null
    const nx = el ? el.offsetLeft - r.scrollLeft + el.offsetWidth / 2 - 24 : r.clientWidth / 2 - 24
    const bx = Math.max(0, Math.min(r.clientWidth - 48, nx))
    setRechts(bx > vorige.current + 2 ? true : bx < vorige.current - 2 ? false : rechts)
    vorige.current = bx
    setX(bx)
  }, [doel, rechts])
  useLayoutEffect(() => { meet() }, [meet, items.length])
  useEffect(() => {
    const r = rij.current; if (!r) return
    const f = () => meet()
    r.addEventListener('scroll', f, { passive: true }); window.addEventListener('resize', f)
    return () => { r.removeEventListener('scroll', f); window.removeEventListener('resize', f) }
  }, [meet])
  // dringend kaartje in beeld schuiven, zodat de snoek er echt naartoe zwemt
  useEffect(() => { if (doel >= 0) kaart.current[doel]?.scrollIntoView({ behavior: 'smooth', block: 'nearest', inline: 'center' }) }, [doel])
  useEffect(() => { if (!praat) return; const t = setTimeout(() => setPraat(''), 3500); return () => clearTimeout(t) }, [praat])

  const zeg = () => setPraat(doel >= 0 ? `Kijk: ${items[doel].t}!` : PRAAT[Math.floor(Math.random() * PRAAT.length)])

  return <section aria-label="Vandaag" className="mt-3">
    <div className="relative h-9">
      <button aria-label="Gidssnoek" onClick={zeg}
        className={`gidssnoek absolute top-1 ${doel >= 0 ? 'tik' : 'rust'}`} style={{ transform: `translateX(${x}px)` }}>
        <span className="block" style={{ transform: rechts ? 'scaleX(-1)' : undefined }}><Vis soort="snoek" size={48} /></span>
        {doel < 0 && <><i className="bel" style={{ left: 2 }} /><i className="bel" style={{ left: 8, animationDelay: '1.1s' }} /></>}
      </button>
      {praat && <div role="status" className="absolute top-0 z-10 max-w-[70%] border-4 border-foreground bg-card px-2 py-1 font-pixel text-xs"
        style={{ left: Math.min(x + 40, (rij.current?.clientWidth ?? 300) * 0.3) }}>{praat}</div>}
    </div>
    <div className="mb-1 flex items-baseline gap-2">
      <h2 className="font-pixel text-lg font-bold">Vandaag</h2>
      {items.length > 1 && <small className="text-xs text-muted-foreground">veeg ◀ ▶</small>}
    </div>
    <div ref={rij} className="-mx-3 flex snap-x gap-2 overflow-x-auto px-3 pb-2 sm:-mx-5 sm:px-5">
      {items.map((it, i) => <button key={it.k} ref={el => { kaart.current[i] = el }} onClick={it.go}
        className={`flex min-h-16 w-44 shrink-0 snap-start items-start gap-2 border-4 bg-card p-2 text-left ${it.urg === 2 ? 'border-accent' : it.urg === 1 ? 'border-coin' : 'border-muted'}`}>
        <span className="text-2xl leading-none" aria-hidden>{it.i}</span>
        <span className="min-w-0">
          <b className="block text-sm leading-tight">{it.t}</b>
          {it.s && <small className="block text-xs leading-tight text-muted-foreground">{it.s}</small>}
        </span>
      </button>)}
    </div>
  </section>
}
