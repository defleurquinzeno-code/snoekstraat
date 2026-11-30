// Achievements: worden berekend uit wat al in Firestore staat (klaar, kast, aanwezig).
// Er wordt niets extra opgeslagen; "nieuw" onthoudt elk toestel zelf (localStorage).
import { useEffect, useMemo, useState } from 'react'
import { collection, onSnapshot } from 'firebase/firestore'
import { db } from './firebase'
import { Card, CardContent } from '@/components/ui/8bit/card'
import { Progress } from '@/components/ui/8bit/progress'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { PEOPLE, byName, iso, addD, START, PLANTS, careState, weekIdx } from './data'
import { standaard, type Aanwezig } from './Eten'
import { leesVangst, type Vangst } from './Zee'

type Done = { by: string; pts: number; at: number; t?: string; foto?: string }
type Feiten = {
  vuilnis: number; water: number; poets: number; koelkast: number; bonsai: number; foto: number
  koken: number; kocht: number; quests: number; earned: number; items: number; meubels: number
  thuisReeks: number; wegReeks: number; laat: number; gasten: number; vroeg: number; nacht: number
  // geheim
  necro: number; gietbeurt: number; wcEend: number; spook: number; friet: number; kookReeks: number
  spaghetti: number; feest: number; vampier: number; zoon: number; blut: number; pauw: number
  hamster: number; aagje: number; snoekWeek: number; visser: number; goudvis: number
}
// h = hint zolang een geheime achievement nog niet behaald is
type Ach = { id: string; i: string; n: string; d: string; f: keyof Feiten; tiers: number[]; h?: string }
const TIER = ['Brons', 'Zilver', 'Goud']
const TIER_C = ['#cd7f32', '#c0c0c0', '#ffd23f']

export const ACH: Ach[] = [
  { id: 'start', i: '⭐', n: 'Eerste stap', d: 'Vink taken af', f: 'quests', tiers: [1, 25, 100] },
  { id: 'vuilnis', i: '🗑', n: 'Vuilniskoning', d: 'Zet het vuilnis buiten', f: 'vuilnis', tiers: [3, 10, 25] },
  { id: 'water', i: '💧', n: 'Plantenfluisteraar', d: 'Geef planten water', f: 'water', tiers: [10, 50, 150] },
  { id: 'bonsai', i: '🌳', n: 'Bonsaiheld', d: 'Red de bonsai', f: 'bonsai', tiers: [1] },
  { id: 'poets', i: '🧽', n: 'Poetsridder', d: 'Doe poetstaken', f: 'poets', tiers: [3, 15, 40] },
  { id: 'koelkast', i: '🧊', n: 'IJskoude held', d: 'Kuis de koelkast uit', f: 'koelkast', tiers: [1, 4, 10] },
  { id: 'foto', i: '📷', n: 'Fotograaf', d: 'Zet foto\'s op Snoekgram', f: 'foto', tiers: [5, 25, 75] },
  { id: 'chef', i: '👨‍🍳', n: 'Chef van de Snoekstraat', d: 'Kook voor het huis', f: 'koken', tiers: [1, 10, 30] },
  { id: 'kocht', i: '🛒', n: 'Boodschapper', d: 'Koop iets van de lijst', f: 'kocht', tiers: [10, 50, 150] },
  { id: 'rijk', i: '🪙', n: 'Snokkerbaron', d: 'Verdien snokkers', f: 'earned', tiers: [250, 1000, 3000] },
  { id: 'mode', i: '👑', n: 'Modekoning', d: 'Koop kleren in de winkel', f: 'items', tiers: [1, 10, 30] },
  { id: 'meubel', i: '🛋', n: 'Binnenhuisarchitect', d: 'Richt je kamer in', f: 'meubels', tiers: [1, 5, 15] },
  { id: 'thuis', i: '🏠', n: 'Huismus', d: 'Dagen op rij thuis gegeten', f: 'thuisReeks', tiers: [7, 30, 90] },
  { id: 'weg', i: '🧳', n: 'Wereldreiziger', d: 'Dagen op rij afgemeld', f: 'wegReeks', tiers: [3, 7, 14] },
  { id: 'laat', i: '🦉', n: 'Nachtuil', d: 'Keer laat thuis', f: 'laat', tiers: [3, 10, 30] },
  { id: 'gast', i: '🎉', n: 'Gastvrij', d: 'Gasten meegebracht', f: 'gasten', tiers: [1, 10, 30] },
  { id: 'vroeg', i: '🐓', n: 'Vroege vogel', d: 'Taken afgevinkt vóór 8 uur', f: 'vroeg', tiers: [1, 10, 30] },
  { id: 'nacht', i: '🌙', n: 'Nachtwerker', d: 'Taken afgevinkt na middernacht', f: 'nacht', tiers: [1, 5, 15] },
  // ---------- geheime achievements ----------
  { id: 'necro', i: '🧟', n: 'Necromancer', d: 'Een plant met 0 health water gegeven', f: 'necro', tiers: [1], h: 'Sommige dingen zijn nooit echt dood…' },
  { id: 'giet', i: '🐟', n: 'De grote gietbeurt', d: 'Alle 8 planten op één dag water gegeven', f: 'gietbeurt', tiers: [1], h: 'Eén dag, acht dorstige monden.' },
  { id: 'wc', i: '🚽', n: 'WC-eend', d: 'De badkamer 3 keer na elkaar zelf gepoetst', f: 'wcEend', tiers: [1], h: 'Iemand voelt zich thuis op de pot.' },
  { id: 'spook', i: '👻', n: 'Spookpoetser', d: 'Gepoetst tussen 2 en 5 uur \'s nachts', f: 'spook', tiers: [1], h: 'Wie poetst er als het huis slaapt?' },
  { id: 'friet', i: '🍟', n: 'Frietkotkampioen', d: '3 keer afgemeld voor frieten, pizza of kebab', f: 'friet', tiers: [1], h: 'Ergens ruikt het naar mayonaise.' },
  { id: 'marathon', i: '🔥', n: 'Kookmarathon', d: '3 avonden op rij gekookt', f: 'kookReeks', tiers: [1], h: 'De pannen worden niet meer koud.' },
  { id: 'spaghetti', i: '🍝', n: 'Spaghettimonster', d: 'Hetzelfde gerecht 5 keer gekookt', f: 'spaghetti', tiers: [1], h: 'Waarom iets anders proberen?' },
  { id: 'feest', i: '🎊', n: 'Huisfeest', d: '5 of meer gasten op één avond', f: 'feest', tiers: [1], h: 'De Snoekstraat is te klein.' },
  { id: 'vampier', i: '🦇', n: 'Vampier', d: 'Laat thuis rond 3 uur of later', f: 'vampier', tiers: [1], h: 'Thuis voor de zon opkomt.' },
  { id: 'zoon', i: '🚆', n: 'Verloren zoon', d: '5 keer thuis terwijl je standaard weg bent', f: 'zoon', tiers: [1], h: 'Brussel laat hem gaan.' },
  { id: 'blut', i: '💸', n: 'Blut', d: 'Exact 0 snokkers over na een aankoop', f: 'blut', tiers: [1], h: 'Elke laatste cent.' },
  { id: 'pauw', i: '🦚', n: 'Pauw', d: 'Van kop tot teen aangekleed: hoed, bril, nek, shirt, trui, jas, broek en schoenen', f: 'pauw', tiers: [1], h: 'Meer is meer.' },
  { id: 'hamster', i: '🐹', n: 'Hamsteraar', d: '15 of meer items van jou tegelijk op de lijst', f: 'hamster', tiers: [1], h: 'Voor de winter.' },
  { id: 'aagje', i: '🕵️', n: 'Nieuwsgierig aagje', d: 'De prijzenkast van alle huisgenoten bekeken', f: 'aagje', tiers: [1], h: 'Kijken mag, toch?' },
  { id: 'snoekweek', i: '🐟', n: 'Snoek van de week', d: 'Een week lang de meeste snokkers van het huis', f: 'snoekWeek', tiers: [1, 3, 10], h: 'De grootste vis in de vijver.' },
  { id: 'visser', i: '🎣', n: 'Visser', d: '50 vissen in het kanaal aangetikt', f: 'visser', tiers: [50], h: 'Er zwemt meer in het kanaal dan je denkt.' },
  { id: 'goudvis', i: '✨', n: 'Gouden vis', d: 'De zeldzame gouden vis gevangen', f: 'goudvis', tiers: [1], h: 'Soms glinstert er iets in het water.' },
]
// Pauw: van kop tot teen aangekleed (de echte kledingslots, niet zwaard of huisdier)
const SLOTS = ['hat', 'face', 'nek', 'shirt', 'trui', 'jas', 'legs', 'feet']
const FRIET = /friet|frietkot|pizza|kebab|durum|dürüm|frituur/i

/** behaalde trap (0 = nog niets, 1 = brons, …) */
export const level = (a: Ach, v: number) => a.tiers.filter(t => v >= t).length

// alles wat voor iedereen samen berekend wordt: per sleutel de afvinkingen op tijd, en winnaars per week
type Samen = { perKey: Record<string, { by: string; at: number }[]>; weekWinst: Record<string, number> }
function samen(done: Record<string, Done>): Samen {
  const perKey: Samen['perKey'] = {}, perWeek: Record<number, Record<string, number>> = {}
  for (const [key, v] of Object.entries(done)) {
    const k = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key
    ;(perKey[k] ??= []).push({ by: v.by, at: v.at })
    const w = weekIdx(new Date(v.at))
    if (w >= 0) { const o = (perWeek[w] ??= {}); o[v.by] = (o[v.by] ?? 0) + (Number(v.pts) || 0) }
  }
  for (const l of Object.values(perKey)) l.sort((a, b) => a.at - b.at)
  // enkel afgelopen weken, en enkel bij een duidelijke winnaar (geen gelijkspel)
  const weekWinst: Record<string, number> = {}, nu = weekIdx(new Date())
  for (const [w, o] of Object.entries(perWeek)) {
    if (+w >= nu) continue
    const top = Object.entries(o).sort((a, b) => b[1] - a[1])
    if (top[0] && top[0][1] > 0 && (!top[1] || top[1][1] < top[0][1])) weekWinst[top[0][0]] = (weekWinst[top[0][0]] ?? 0) + 1
  }
  return { perKey, weekWinst }
}

type Extra = { bal: number; eq: Eq; lijst: { t: string; by?: string; done?: boolean }[]; aagje: boolean; vangst?: Vangst }
function feiten(n: string, done: Record<string, Done>, aw: Record<string, Aanwezig>, earned: number, items: number, meubels: number, sm: Samen, x: Extra): Feiten {
  const f: Feiten = { vuilnis: 0, water: 0, poets: 0, koelkast: 0, bonsai: 0, foto: 0, koken: 0, kocht: 0, quests: 0, earned, items, meubels, thuisReeks: 0, wegReeks: 0, laat: 0, gasten: 0, vroeg: 0, nacht: 0,
    necro: 0, gietbeurt: 0, wcEend: 0, spook: 0, friet: 0, kookReeks: 0, spaghetti: 0, feest: 0, vampier: 0, zoon: 0, blut: 0, pauw: 0, hamster: 0, aagje: 0, snoekWeek: 0, visser: 0, goudvis: 0 }
  const waterPerDag: Record<string, Set<string>> = {}, kookDagen: string[] = [], gerechten: Record<string, number> = {}
  for (const [key, v] of Object.entries(done)) {
    if (v.by !== n) continue
    const k = key.includes(':') ? key.slice(key.indexOf(':') + 1) : key
    const dag = key.includes(':') ? key.slice(0, key.indexOf(':')) : ''
    f.quests++
    const h = new Date(v.at).getHours()
    if (k === 'vuilnis') f.vuilnis++
    else if (k.startsWith('water-')) {
      f.water++
      ;(waterPerDag[dag] ??= new Set()).add(k)
      // health vlak vóór deze beurt: vanaf de vorige beurt (van eender wie)
      const pl = PLANTS.find(p => p.k === k), l = sm.perKey[k] ?? []
      const i = l.findIndex(e => e.at === v.at && e.by === v.by)
      if (pl && careState(pl, i > 0 ? l[i - 1].at : null, v.at).hp === 0) f.necro++
    }
    else if (k.startsWith('taak-') || k.startsWith('poets') || k.startsWith('maand')) {
      f.poets++
      if (k === 'taak-koelkast') f.koelkast++
      if (k.startsWith('taak-') && h >= 2 && h < 5) f.spook++
    }
    else if (k === 'bonsai-redden') f.bonsai++
    else if (k === 'koken') {
      f.koken++; kookDagen.push(dag)
      const g = (v.t ?? '').replace(/^Gekookt:\s*/, '').trim().toLowerCase()
      if (g && g !== 'avondeten') gerechten[g] = (gerechten[g] ?? 0) + 1
    }
    else if (k.startsWith('kocht-')) f.kocht++
    if (v.foto) f.foto++
    if (h >= 5 && h < 8) f.vroeg++
    if (h < 5) f.nacht++
  }
  f.gietbeurt = Object.values(waterPerDag).some(s => s.size >= PLANTS.length) ? 1 : 0
  f.spaghetti = Object.values(gerechten).some(c => c >= 5) ? 1 : 0
  // koken: langste reeks opeenvolgende dagen
  kookDagen.sort()
  let r = 0
  kookDagen.forEach((d, i) => { r = i > 0 && iso(addD(new Date(kookDagen[i - 1] + 'T12:00'), 1)) === d ? r + 1 : 1; if (r >= 3) f.kookReeks = 1 })
  // badkamer: 3 keer na elkaar door dezelfde persoon
  let reeks = 0
  for (const e of sm.perKey['taak-badkamer'] ?? []) { reeks = e.by === n ? reeks + 1 : 0; if (reeks >= 3) f.wcEend = 1 }
  f.snoekWeek = sm.weekWinst[n] ?? 0
  // toestand van nu (kan later weer verdwijnen; daarom onthoudt het toestel wat je ooit had)
  f.blut = x.bal === 0 && (items > 0 || meubels > 0) ? 1 : 0
  f.pauw = SLOTS.every(s => x.eq[s]) ? 1 : 0
  f.hamster = x.lijst.filter(l => !l.done && l.by === n).length >= 15 ? 1 : 0
  f.aagje = x.aagje ? 1 : 0
  f.visser = x.vangst?.n ?? 0; f.goudvis = x.vangst?.goud ?? 0
  // geheim, uit de aanwezigheid
  let zoon = 0
  for (const a of Object.values(aw)) {
    if (a.by !== n) continue
    if (a.s === 'weg' && a.r && FRIET.test(a.r)) f.friet++
    if (a.s !== 'weg' && a.g >= 5) f.feest = 1
    if (a.s === 'laat' && a.uur && a.uur >= '03:00' && a.uur < '07:00') f.vampier = 1
    if (a.s !== 'weg' && byName[n]?.away) zoon++
  }
  f.friet = f.friet >= 3 ? 1 : 0
  f.zoon = zoon >= 5 ? 1 : 0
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
  stats: Record<string, { earned: number; bal: number; owned: string[]; meubels?: Record<string, number>; eq: Eq }>
  lijst: { t: string; by?: string; done?: boolean }[]
}

// kleine hulp: lezen/schrijven in localStorage zonder te crashen (privémodus)
const lees = <T,>(k: string, d: T): T => { try { return JSON.parse(localStorage.getItem(k) || 'null') ?? d } catch { return d } }
const schrijf = (k: string, v: unknown) => { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* geen probleem */ } }

export default function Prestaties({ me, done, stats, lijst }: Props) {
  const [aw, setAw] = useState<Record<string, Aanwezig>>({})
  const [wie, setWie] = useState(me)
  useEffect(() => onSnapshot(collection(db, 'aanwezig'),
    s => { const o: Record<string, Aanwezig> = {}; s.forEach(x => { o[x.id] = x.data() as Aanwezig }); setAw(o) }, () => setAw({})), [])

  // Nieuwsgierig aagje: welke prijzenkasten heb je op dit toestel al bekeken
  const aagjeKey = 'snoek-aagje-' + me
  const [bekeken, setBekeken] = useState<string[]>(() => lees(aagjeKey, [me]))
  const kies = (n: string) => {
    setWie(n)
    setBekeken(b => { const nb = b.includes(n) ? b : [...b, n]; schrijf(aagjeKey, nb); return nb })
  }

  // vissen aangetikt in de achtergrond (Zee.tsx), per toestel
  const [vangst] = useState<Vangst>(leesVangst)
  const sm = useMemo(() => samen(done), [done])
  const alle = useMemo(() => Object.fromEntries(PEOPLE.map(p => {
    const s = stats[p.n]
    return [p.n, feiten(p.n, done, aw, s?.earned ?? 0, s?.owned.length ?? 0, Object.keys(s?.meubels ?? {}).length, sm,
      { bal: s?.bal ?? -1, eq: s?.eq ?? {}, lijst, aagje: p.n === me && PEOPLE.every(x => bekeken.includes(x.n)), vangst: p.n === me ? vangst : undefined })]
  })), [done, aw, stats, sm, lijst, bekeken, me])

  // wat je zelf ooit behaald hebt blijft behaald (sommige geheimen hangen af van je toestand van nu)
  const ooitKey = 'snoek-ooit-' + me, seenKey = 'snoek-ach-' + me
  const [ooit, setOoit] = useState<Record<string, number>>(() => lees(ooitKey, {}))
  const [seen] = useState<Record<string, number>>(() => lees(seenKey, {}))
  const lvl = (n: string, a: Ach) => Math.max(level(a, alle[n][a.f]), n === me ? ooit[a.id] ?? 0 : 0)
  useEffect(() => {
    const now = Object.fromEntries(ACH.map(a => [a.id, Math.max(level(a, alle[me][a.f]), ooit[a.id] ?? 0)]))
    if (ACH.some(a => now[a.id] !== (ooit[a.id] ?? 0))) { setOoit(now); schrijf(ooitKey, now) }
    schrijf(seenKey, now)
  }, [alle, me, ooit, ooitKey, seenKey])

  const f = alle[wie], p = byName[wie]
  const gewoon = ACH.filter(a => !a.h)
  const max = gewoon.reduce((a, x) => a + x.tiers.length, 0)
  const behaald = (n: string) => gewoon.reduce((a, x) => a + lvl(n, x), 0)
  const geheim = (n: string) => ACH.filter(a => a.h && lvl(n, a) > 0).length

  return <>
    <h2 className="mt-8 font-pixel text-2xl font-bold">Achievements</h2>
    <p className="mb-3 text-sm text-muted-foreground">Brons, zilver en goud, en een paar geheime. Tik op een huisgenoot om zijn of haar prijzenkast te zien.</p>
    <div className="mb-4 flex flex-wrap gap-2">
      {PEOPLE.map(x => <button key={x.n} aria-pressed={wie === x.n} onClick={() => kies(x.n)}
        className={`flex items-center gap-1 border-4 pr-2 ${wie === x.n ? 'border-coin' : 'border-muted'}`}>
        <Avatar p={x} eq={stats[x.n]?.eq ?? {}} size={36} />
        <span className="font-pixel text-sm">{x.n} · {behaald(x.n)}/{max}{geheim(x.n) > 0 ? ` · ${geheim(x.n)}?` : ''}</span>
      </button>)}
    </div>
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {ACH.map(a => {
        const v = f[a.f], lv = lvl(wie, a), next = a.tiers[lv], prev = lv ? a.tiers[lv - 1] : 0
        const nieuw = wie === me && lv > (seen[a.id] ?? 0)
        const verborgen = !!a.h && lv === 0
        if (verborgen) return <Card key={a.id} className="border-dashed opacity-70">
          <CardContent className="flex h-full flex-col items-center gap-1 p-2 text-center">
            <span className="font-pixel text-3xl text-muted-foreground" aria-hidden>?</span>
            <b className="font-pixel text-sm">???</b>
            <small className="text-xs text-muted-foreground italic">"{a.h}"</small>
            <small className="mt-auto font-pixel text-xs text-muted-foreground">Geheim</small>
          </CardContent>
        </Card>
        return <Card key={a.id} className={`${lv ? '' : 'opacity-60'} ${a.h ? 'border-coin' : ''}`}>
          <CardContent className="relative flex h-full flex-col items-center gap-1 p-2 text-center">
            {nieuw && <span className={`absolute top-1 right-1 bg-coin px-1 font-pixel text-xs text-primary-foreground ${a.h ? 'animate-pulse' : ''}`}>{a.h ? 'Geheim ontdekt!' : 'Nieuw!'}</span>}
            <span className={`text-3xl ${lv ? '' : 'grayscale'}`} aria-hidden>{a.i}</span>
            <b className="font-pixel text-sm leading-tight">{a.n}</b>
            <small className="text-xs text-muted-foreground">{a.d}</small>
            <div className="flex gap-1" aria-label={lv ? `${TIER[lv - 1]} behaald` : 'Nog niet behaald'}>
              {a.tiers.map((t, i) => <span key={t} title={`${a.tiers.length === 1 ? 'Behaald' : TIER[i]}: ${t}`} className="size-3 border-2 border-foreground"
                style={{ background: i < lv ? (a.tiers.length === 1 ? TIER_C[2] : TIER_C[i]) : 'transparent' }} />)}
            </div>
            {next !== undefined
              // de retro-balk tekent zijn rand 4 px buiten zichzelf: ruimte rondom laten
              ? <div className="mt-auto w-full px-1.5 pt-2">
                <Progress value={Math.min(100, Math.max(0, Math.round((v - prev) / (next - prev) * 100)))} variant="retro" progressBg="bg-yellow-400" className="h-2 w-full" />
                <small className="mt-2 block font-pixel text-xs">{v} / {next}</small>
              </div>
              : <small className="mt-auto font-pixel text-xs text-coin">{a.h ? 'Geheim ✓' : 'Voltooid ✓'}</small>}
          </CardContent>
        </Card>
      })}
    </div>
    {p?.away && <p className="mt-2 text-xs text-muted-foreground">{wie} staat standaard op "weg": enkel echte afmeldingen tellen voor Wereldreiziger.</p>}
  </>
}
