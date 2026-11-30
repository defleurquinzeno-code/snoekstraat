// Achievements: worden berekend uit wat al in Firestore staat (klaar, kast, aanwezig).
// Er wordt niets extra opgeslagen; "nieuw" onthoudt elk toestel zelf (localStorage).
import { useEffect, useMemo, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'
import { Card, CardContent } from '@/components/ui/8bit/card'
import { Progress } from '@/components/ui/8bit/progress'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { PEOPLE, byName, iso, addD, START } from './data'
import { standaard, type Aanwezig } from './Eten'

type Done = { by: string; pts: number; at: number; foto?: string }
type Feiten = {
  vuilnis: number; water: number; poets: number; koelkast: number; bonsai: number; foto: number
  koken: number; kocht: number; quests: number; earned: number; items: number; meubels: number
  thuisReeks: number; wegReeks: number; laat: number; gasten: number; vroeg: number; nacht: number
}
type Ach = { id: string; i: string; n: string; d: string; f: keyof Feiten; tiers: number[] }
const TIER = ['Brons', 'Zilver', 'Goud']
const TIER_C = ['#cd7f32', '#c0c0c0', '#ffd23f']

export const ACH: Ach[] = [
  { id: 'start', i: '⭐', n: 'Eerste stap', d: 'Vink taken af', f: 'quests', tiers: [1, 25, 100] },
  { id: 'vuilnis', i: '🗑', n: 'Vuilniskoning', d: 'Zet het vuilnis buiten', f: 'vuilnis', tiers: [3, 10, 25] },
  { id: 'water', i: '💧', n: 'Plantenfluisteraar', d: 'Geef planten water', f: 'water', tiers: [10, 50, 150] },
  { id: 'bonsai', i: '🌳', n: 'Bonsaiheld', d: 'Red de bonsai', f: 'bonsai', tiers: [1] },
  { id: 'poets', i: '🧽', n: 'Poetsridder', d: 'Doe poetstaken', f: 'poets', tiers: [3, 15, 40] },
  { id: 'koelkast', i: '🧊', n: 'IJskoude held', d: 'Kuis de koelkast uit', f: 'koelkast', tiers: [1, 4, 10] },
  { id: 'foto', i: '📷', n: 'Fotograaf', d: 'Zet foto\'s in het dagboek', f: 'foto', tiers: [5, 25, 75] },
  { id: 'chef', i: '👨‍🍳', n: 'Chef van de Snoekstraat', d: 'Kook voor het huis', f: 'koken', tiers: [1, 10, 30] },
  { id: 'kocht', i: '🛒', n: 'Boodschapper', d: 'Koop iets van de lijst', f: 'kocht', tiers: [10, 50, 150] },
  { id: 'rijk', i: '🪙', n: 'Snokkerbaron', d: 'Verdien snokkers', f: 'earned', tiers: [250, 1000, 3000] },
  { id: 'mode', i: '👑', n: 'Modekoning', d: 'Koop kleren in de winkel', f: 'items', tiers: [1, 5, 13] },
  { id: 'meubel', i: '🛋', n: 'Binnenhuisarchitect', d: 'Richt je kamer in', f: 'meubels', tiers: [1, 5, 15] },
  { id: 'thuis', i: '🏠', n: 'Huismus', d: 'Dagen op rij thuis gegeten', f: 'thuisReeks', tiers: [7, 30, 90] },
  { id: 'weg', i: '🧳', n: 'Wereldreiziger', d: 'Dagen op rij afgemeld', f: 'wegReeks', tiers: [3, 7, 14] },
  { id: 'laat', i: '🦉', n: 'Nachtuil', d: 'Keer laat thuis', f: 'laat', tiers: [3, 10, 30] },
  { id: 'gast', i: '🎉', n: 'Gastvrij', d: 'Gasten meegebracht', f: 'gasten', tiers: [1, 10, 30] },
  { id: 'vroeg', i: '🐓', n: 'Vroege vogel', d: 'Taken afgevinkt vóór 8 uur', f: 'vroeg', tiers: [1, 10, 30] },
  { id: 'nacht', i: '🌙', n: 'Nachtwerker', d: 'Taken afgevinkt na middernacht', f: 'nacht', tiers: [1, 5, 15] },
]

/** behaalde trap (0 = nog niets, 1 = brons, …) */
export const level = (a: Ach, v: number) => a.tiers.filter(t => v >= t).length

function feiten(n: string, done: Record<string, Done>, aw: Record<string, Aanwezig>, earned: number, items: number, meubels: number): Feiten {
  const f: Feiten = { vuilnis: 0, water: 0, poets: 0, koelkast: 0, bonsai: 0, foto: 0, koken: 0, kocht: 0, quests: 0, earned, items, meubels, thuisReeks: 0, wegReeks: 0, laat: 0, gasten: 0, vroeg: 0, nacht: 0 }
  for (const [key, v] of Object.entries(done)) {
    if (v.by !== n) continue
    const k = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key
    f.quests++
    if (k === 'vuilnis') f.vuilnis++
    else if (k.startsWith('water-')) f.water++
    else if (k.startsWith('taak-') || k.startsWith('poets') || k.startsWith('maand')) { f.poets++; if (k === 'taak-koelkast') f.koelkast++ }
    else if (k === 'bonsai-redden') f.bonsai++
    else if (k === 'koken') f.koken++
    else if (k.startsWith('kocht-')) f.kocht++
    if (v.foto) f.foto++
    const h = new Date(v.at).getHours()
    if (h >= 5 && h < 8) f.vroeg++
    if (h < 5) f.nacht++
  }
  // aanwezigheid: van de start van de app tot vandaag; zonder document geldt de standaard
  const today = new Date(); today.setHours(0, 0, 0, 0)
  let thuis = 0, weg = 0
  for (let d = new Date(START); d <= today; d = addD(d, 1)) {
    const k = iso(d), a = aw[k + '_' + n], s = (a ?? standaard(n, k)).s
    thuis = s !== 'weg' ? thuis + 1 : 0
    weg = a && a.s === 'weg' ? weg + 1 : 0 // enkel echt afgemeld telt
    f.thuisReeks = Math.max(f.thuisReeks, thuis); f.wegReeks = Math.max(f.wegReeks, weg)
    if (a?.s === 'laat') f.laat++
    if (a && a.s !== 'weg') f.gasten += a.g || 0
  }
  return f
}

type Props = {
  me: string
  done: Record<string, Done>
  stats: Record<string, { earned: number; owned: string[]; meubels?: Record<string, number>; eq: Eq }>
}

export default function Prestaties({ me, done, stats }: Props) {
  const [aw, setAw] = useState<Record<string, Aanwezig>>({})
  const [wie, setWie] = useState(me)
  useEffect(() => onSnapshot(collection(db, 'aanwezig'),
    s => { const o: Record<string, Aanwezig> = {}; s.forEach(x => { o[x.id] = x.data() as Aanwezig }); setAw(o) }, () => setAw({})), [])

  const alle = useMemo(() => Object.fromEntries(PEOPLE.map(p => {
    const s = stats[p.n]
    return [p.n, feiten(p.n, done, aw, s?.earned ?? 0, s?.owned.length ?? 0, Object.keys(s?.meubels ?? {}).length)]
  })), [done, aw, stats])

  // "nieuw": trappen die dit toestel nog niet gezien heeft (enkel voor jezelf)
  const seenKey = 'snoek-ach-' + me
  const [seen] = useState<Record<string, number>>(() => { try { return JSON.parse(localStorage.getItem(seenKey) || '{}') } catch { return {} } })
  useEffect(() => {
    const now = Object.fromEntries(ACH.map(a => [a.id, level(a, alle[me][a.f])]))
    try { localStorage.setItem(seenKey, JSON.stringify(now)) } catch { /* privémodus: geen probleem */ }
  }, [alle, me, seenKey])

  const f = alle[wie], p = byName[wie]
  const behaald = (n: string) => ACH.reduce((a, x) => a + level(x, alle[n][x.f]), 0)
  const max = ACH.reduce((a, x) => a + x.tiers.length, 0)

  return <>
    <h2 className="mt-8 font-pixel text-2xl font-bold">Achievements</h2>
    <p className="mb-3 text-sm text-muted-foreground">Brons, zilver en goud. Tik op een huisgenoot om zijn of haar prijzenkast te zien.</p>
    <div className="mb-4 flex flex-wrap gap-2">
      {PEOPLE.map(x => <button key={x.n} aria-pressed={wie === x.n} onClick={() => setWie(x.n)}
        className={`flex items-center gap-1 border-4 pr-2 ${wie === x.n ? 'border-coin' : 'border-muted'}`}>
        <Avatar p={x} eq={stats[x.n]?.eq ?? {}} size={36} />
        <span className="font-pixel text-sm">{x.n} · {behaald(x.n)}/{max}</span>
      </button>)}
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {ACH.map(a => {
        const v = f[a.f], lv = level(a, v), next = a.tiers[lv], prev = lv ? a.tiers[lv - 1] : 0
        const nieuw = wie === me && lv > (seen[a.id] ?? 0)
        return <Card key={a.id} className={lv ? '' : 'opacity-60'}>
          <CardContent className="relative flex h-full flex-col items-center gap-1 p-2 text-center">
            {nieuw && <span className="absolute top-1 right-1 bg-coin px-1 font-pixel text-xs text-primary-foreground">Nieuw!</span>}
            <span className={`text-3xl ${lv ? '' : 'grayscale'}`} aria-hidden>{a.i}</span>
            <b className="font-pixel text-sm leading-tight">{a.n}</b>
            <small className="text-xs text-muted-foreground">{a.d}</small>
            <div className="flex gap-1" aria-label={lv ? `${TIER[lv - 1]} behaald` : 'Nog niet behaald'}>
              {a.tiers.map((t, i) => <span key={t} title={`${a.tiers.length === 1 ? 'Behaald' : TIER[i]}: ${t}`} className="size-3 border-2 border-foreground"
                style={{ background: i < lv ? (a.tiers.length === 1 ? TIER_C[2] : TIER_C[i]) : 'transparent' }} />)}
            </div>
            {next !== undefined
              ? <><Progress value={Math.min(100, Math.round((v - prev) / (next - prev) * 100))} variant="retro" progressBg="bg-yellow-400" className="mt-auto h-2 w-full" />
                <small className="font-pixel text-xs">{v} / {next}</small></>
              : <small className="mt-auto font-pixel text-xs text-coin">Voltooid ✓</small>}
          </CardContent>
        </Card>
      })}
    </div>
    {p?.away && <p className="mt-2 text-xs text-muted-foreground">{wie} staat standaard op "weg": enkel echte afmeldingen tellen voor Wereldreiziger.</p>}
  </>
}
