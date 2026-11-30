import { useEffect, useMemo, useState } from 'react'
import type { User } from 'firebase/auth'
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { collection, deleteDoc, doc, onSnapshot, orderBy, query, setDoc, updateDoc, addDoc } from 'firebase/firestore'
import { auth, db, provider } from './firebase'
import { Button } from '@/components/ui/8bit/button'
import { Card, CardContent } from '@/components/ui/8bit/card'
import { Input } from '@/components/ui/8bit/input'
import XpBar from '@/components/ui/8bit/xp-bar'
import { Progress } from '@/components/ui/8bit/progress'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import credits from './credits.json'
import {
  PEOPLE, byName, nameForEmail, quests, qkey, iso, fmt, addD, START, MON, weekIdx, WASTE,
  SHOP, TITLES, XPL, PLANTS, PAL,
} from './data'

type Done = { by: string; pts: number; t: string; at: number; on?: string }
type Kast = { owned?: string[]; eq?: Eq }
type Row = { id: string; t: string; by?: string; done?: boolean; at?: number }
type Tab = 'quests' | 'planten' | 'lijst' | 'snokkers'

const today = new Date(); today.setHours(0, 0, 0, 0)
const DEMO = import.meta.env.DEV && location.search.includes('demo')

function Coin({ n, big }: { n: number; big?: boolean }) {
  return (
    <span className={`inline-flex items-center gap-1.5 font-pixel font-bold text-coin ${big ? 'text-2xl' : 'text-lg'}`}>
      <svg viewBox="0 0 8 8" className="pix size-4" aria-hidden><path fill="#7a5c00" d="M2 0h4v1H2zM1 1h1v1H1zM6 1h1v1H6zM0 2h1v4H0zM7 2h1v4H7zM1 6h1v1H1zM6 6h1v1H6zM2 7h4v1H2z" /><path fill="#ffd23f" d="M2 1h4v6H2zM1 2h1v4H1zM6 2h1v4H6z" /><path fill="#fff6a8" d="M3 2h1v3H3z" /></svg>
      {n}
    </span>
  )
}

function PixelPlant({ m, cls }: { m: string[]; cls: string }) {
  const rects: React.ReactElement[] = []
  m.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) rects.push(<rect key={x + '-' + y} x={x} y={y} width={1} height={1} fill={PAL[ch]} />) }))
  return <svg viewBox="0 0 16 16" className="pix mx-auto size-28"><g className={cls}>{rects}</g></svg>
}

export default function App() {
  const [user, setUser] = useState<User | null | undefined>(undefined)
  const [tab, setTab] = useState<Tab>('quests')
  const [wk, setWk] = useState(Math.max(0, weekIdx(today)))
  const [done, setDone] = useState<Record<string, Done>>({})
  const [kast, setKast] = useState<Record<string, Kast>>({})
  const [list, setList] = useState<Row[]>([])
  const [toast, setToast] = useState<{ t: string; k: number } | null>(null)
  const [err, setErr] = useState('')
  const [watering, setWatering] = useState('')
  const [newItem, setNewItem] = useState('')
  const [showCredits, setShowCredits] = useState(false)

  useEffect(() => DEMO ? setUser({ email: 'demo' } as User) : onAuthStateChanged(auth, setUser), [])
  const [me, setMe] = useState<string | null>(null)
  const [checked, setChecked] = useState(false)
  useEffect(() => {
    if (DEMO) { setMe('Louis'); setChecked(true); return }
    setChecked(false); nameForEmail(user?.email).then(n => { setMe(n); setChecked(true) })
  }, [user])

  useEffect(() => {
    if (!me || DEMO) return
    const fail = () => setErr('Verbinding met de databank mislukt. Herlaad de app.')
    const u1 = onSnapshot(collection(db, 'klaar'), s => { const o: Record<string, Done> = {}; s.forEach(d => { o[d.id] = d.data() as Done }); setDone(o) }, fail)
    const u2 = onSnapshot(collection(db, 'kast'), s => { const o: Record<string, Kast> = {}; s.forEach(d => { o[d.id] = d.data() as Kast }); setKast(o) }, fail)
    const u3 = onSnapshot(query(collection(db, 'lijst'), orderBy('at')), s => setList(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Row, 'id'>) }))), fail)
    return () => { u1(); u2(); u3() }
  }, [me])

  const stats = useMemo(() => {
    const out: Record<string, { earned: number; bal: number; lv: number; prog: number; title: string; owned: string[]; eq: Eq }> = {}
    for (const p of PEOPLE) {
      let earned = 0
      for (const v of Object.values(done)) if (v.by === p.n) earned += Number(v.pts) || 0
      const k = kast[p.n] || {}
      const owned = Array.isArray(k.owned) ? k.owned : []
      const spent = owned.reduce((a, id) => a + (SHOP.find(s => s.id === id)?.p ?? 0), 0)
      const lv = Math.floor(earned / XPL) + 1
      out[p.n] = { earned, bal: earned - spent, lv, prog: Math.round((earned % XPL) / XPL * 100), title: TITLES[Math.min(lv - 1, TITLES.length - 1)], owned, eq: k.eq && typeof k.eq === 'object' ? k.eq : {} }
    }
    return out
  }, [done, kast])

  const say = (t: string) => setToast({ t, k: Date.now() })
  async function guard(fn: () => Promise<void>) {
    try { setErr(''); await fn() } catch { setErr('Opslaan mislukt. Ben je ingelogd met het juiste Google-account?') }
  }
  async function award(key: string, pts: number, t: string, extra: Partial<Done> = {}) {
    if (!me) return
    const before = stats[me].lv
    await setDoc(doc(db, 'klaar', key), { by: me, pts, t, at: Date.now(), ...extra })
    say(`+${pts} snokkers!`)
    if (Math.floor((stats[me].earned + pts) / XPL) + 1 > before) setTimeout(() => say(`LEVEL UP! Level ${before + 1}`), 1900)
  }

  // iPhone/iPad en de app vanaf het beginscherm: inloggen via doorverwijzing, elders via popup
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent)
  const standalone = window.matchMedia('(display-mode: standalone)').matches || (navigator as { standalone?: boolean }).standalone === true
  useEffect(() => {
    if (DEMO) return
    getRedirectResult(auth).catch(e => setErr(`Inloggen mislukt (${(e as { code?: string }).code ?? 'onbekend'}). Probeer opnieuw.`))
  }, [])
  async function login() {
    setErr('')
    try {
      if (ios || standalone) await signInWithRedirect(auth, provider)
      else await signInWithPopup(auth, provider)
    } catch (e) {
      const code = (e as { code?: string }).code
      if (code === 'auth/popup-blocked' || code === 'auth/operation-not-supported-in-this-environment') await signInWithRedirect(auth, provider)
      else if (code !== 'auth/popup-closed-by-user' && code !== 'auth/cancelled-popup-request') setErr(`Inloggen mislukt (${code ?? 'onbekend'}). Probeer opnieuw.`)
    }
  }

  /* ---------- schermen vóór login ---------- */
  if (user === undefined || (user && !checked)) return <div className="grid min-h-svh place-items-center font-pixel text-xl">Laden…</div>
  if (!user || !me) return (
    <main className="mx-auto flex min-h-svh max-w-md flex-col items-center justify-center gap-6 p-6 text-center">
      <h1 className="font-pixel text-5xl font-bold">Snoekstraat</h1>
      <div className="flex gap-1">{PEOPLE.map(p => <Avatar key={p.n} p={p} eq={stats[p.n]?.eq} walk size={72} />)}</div>
      <p className="text-muted-foreground">Quests, snokkers en planten voor het huis.</p>
      {user && !me && <p className="text-accent">Dit account ({user.email}) hoort niet bij de Snoekstraat.</p>}
      {user && !me
        ? <Button onClick={() => signOut(auth)}>Ander account</Button>
        : <Button onClick={login}>Inloggen met Google</Button>}
      {err && <p className="text-accent">{err}</p>}
    </main>
  )

  const my = stats[me]
  const mon = addD(START, wk * 7)
  let lastDay = ''

  return (
    <div className="mx-auto max-w-3xl px-3 pt-3 pb-28 sm:px-5">
      {/* HUD */}
      <Card className="mb-4">
        <CardContent className="flex items-center gap-3 p-3">
          <Avatar p={byName[me]} eq={my.eq} walk size={88} />
          <div className="flex-1">
            <h1 className="font-pixel text-2xl leading-none font-bold sm:text-3xl">Snoekstraat</h1>
            <p className="mt-1 text-sm text-muted-foreground">{me} · Level {my.lv} · {my.title}</p>
            <XpBar value={my.prog} className="mt-2 max-w-56" />
          </div>
          <Coin n={my.bal} big />
        </CardContent>
      </Card>

      {/* QUESTS */}
      {tab === 'quests' && <section>
        <div className="mb-2 flex items-center gap-3">
          <Button size="icon" aria-label="Vorige week" disabled={wk <= 0} onClick={() => setWk(w => w - 1)}>◀</Button>
          <h2 className="flex-1 text-center font-pixel text-2xl font-bold">{wk === weekIdx(today) ? 'Deze week' : `Week van ${mon.getDate()} ${MON[mon.getMonth()]}`}</h2>
          <Button size="icon" aria-label="Volgende week" onClick={() => setWk(w => w + 1)}>▶</Button>
        </div>
        {quests(wk).map(q => {
          const k = qkey(q), dn = done[k], who = q.who ? byName[q.who] : null
          const day = fmt(q.d), head = day !== lastDay; lastDay = day
          return <div key={k}>
            {head && <h3 className="mt-5 mb-2 font-pixel text-base text-muted-foreground">{day}{iso(q.d) === iso(today) && ' · vandaag'}</h3>}
            <div className={`mb-3 flex items-center gap-3 border-4 bg-card p-2 ${dn ? 'border-dashed border-muted opacity-60' : 'border-foreground'}`}>
              {who ? <Avatar p={who} eq={stats[who.n].eq} size={48} /> : <span className="grid size-12 place-items-center font-pixel text-2xl text-muted-foreground">★</span>}
              <div className="flex-1">
                <b className={`block ${dn ? 'line-through' : ''}`}>{q.t}</b>
                {q.tags && q.tags.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{q.tags.map(t => <span key={t} className="px-1.5 text-xs font-bold text-white" style={{ background: WASTE[t].c }}>{WASTE[t].l}</span>)}</div>}
                <small className="block text-muted-foreground">{dn ? `Gedaan door ${dn.by}` : `${q.s} · ${who ? 'voor ' + who.n : 'iedereen'}`}</small>
              </div>
              <span className="font-pixel font-bold text-coin">+{q.pts}</span>
              <Button size="icon" variant={dn ? 'secondary' : 'default'} aria-label={(dn ? 'Ongedaan: ' : 'Gedaan: ') + q.t}
                onClick={() => guard(async () => { if (dn) { await deleteDoc(doc(db, 'klaar', k)); say('Ongedaan gemaakt') } else await award(k, q.pts, q.t) })}>{dn ? '✓' : ''}</Button>
            </div>
          </div>
        })}
      </section>}

      {/* PLANTEN */}
      {tab === 'planten' && <section>
        <h2 className="font-pixel text-2xl font-bold">Plantenhoek</h2>
        <p className="mb-4 text-sm text-muted-foreground">Winterritme: voel eerst aan de grond. Water gegeven? +3 snokkers per plant per dag.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {PLANTS.map(pl => {
            const k = iso(today) + ':water-' + pl.id
            let last: Done | null = null
            for (const [kk, v] of Object.entries(done)) if (kk.endsWith(':water-' + pl.id) && (!last || v.at > last.at)) last = v
            return <Card key={pl.id} className={watering === pl.id ? 'watering' : ''}>
              <CardContent className="flex flex-col gap-2 p-3 text-center">
                <div className="relative overflow-hidden bg-gradient-to-b from-[#1d5a70] to-[#134152] pt-2">
                  <PixelPlant m={pl.m} cls={pl.sad ? 'droop' : 'sway'} />
                  {pl.sad === 2 && <><i className="leaf" style={{ left: '42%' }} /><i className="leaf" style={{ left: '58%', animationDelay: '1.4s' }} /></>}
                  <i className="drop" />
                </div>
                <b className="font-pixel text-lg">{pl.n}</b>
                <em className="-mt-2 text-xs text-muted-foreground">{pl.l}</em>
                <Progress value={pl.hp} variant="retro" progressBg={pl.hp > 70 ? 'bg-green-500' : pl.hp > 35 ? 'bg-yellow-400' : 'bg-red-500'} className="h-3" />
                <p className="text-left text-xs text-muted-foreground">{pl.w}<br />{last ? `Laatst: ${last.on ?? ''} · ${last.by}` : 'Nog geen water bijgehouden'}</p>
                <Button disabled={!!done[k]} onClick={() => guard(async () => { setWatering(pl.id); setTimeout(() => setWatering(''), 1900); await award(k, 3, 'Water: ' + pl.n, { on: fmt(today) }) })}>
                  {done[k] ? 'Gedaan' : 'Water +3'}
                </Button>
              </CardContent>
            </Card>
          })}
        </div>
      </section>}

      {/* LIJST */}
      {tab === 'lijst' && <section>
        <h2 className="mb-3 font-pixel text-2xl font-bold">Boodschappen</h2>
        <form className="mb-4 flex gap-3" onSubmit={e => { e.preventDefault(); const t = newItem.trim(); if (!t) return; guard(async () => { await addDoc(collection(db, 'lijst'), { t: t.slice(0, 80), by: me, done: false, at: Date.now() }); setNewItem('') }) }}>
          <Input value={newItem} onChange={e => setNewItem(e.target.value)} placeholder="Wat is er op?" maxLength={80} className="text-base" />
          <Button type="submit">+</Button>
        </form>
        {list.length === 0 && <p className="border-4 border-dashed border-muted p-4 text-muted-foreground">Lijst is leeg. Alles in huis!</p>}
        {[...list.filter(r => !r.done), ...list.filter(r => r.done)].map(r =>
          <div key={r.id} className={`mb-3 flex items-center gap-3 border-4 bg-card p-2 ${r.done ? 'border-dashed border-muted opacity-60' : 'border-foreground'}`}>
            <div className="flex-1"><b className={r.done ? 'line-through' : ''}>{r.t}</b><small className="block text-muted-foreground">{r.by}</small></div>
            <Button size="icon" variant={r.done ? 'secondary' : 'default'} aria-label={'Gekocht: ' + r.t}
              onClick={() => guard(async () => {
                await updateDoc(doc(db, 'lijst', r.id), { done: !r.done })
                if (!r.done) await award('kocht-' + r.id, 2, 'Gekocht: ' + r.t); else await deleteDoc(doc(db, 'klaar', 'kocht-' + r.id))
              })}>{r.done ? '✓' : ''}</Button>
          </div>)}
        <div className="mt-4 flex flex-wrap gap-4">
          <Button variant="outline" onClick={async () => { try { await navigator.clipboard.writeText(list.filter(r => !r.done).map(r => '- ' + r.t).join('\n')); say('Lijst gekopieerd') } catch { setErr('Kopiëren lukt hier niet.') } }}>Kopieer lijst</Button>
          {list.some(r => r.done) && <Button variant="outline" onClick={() => guard(async () => { for (const r of list.filter(x => x.done)) await deleteDoc(doc(db, 'lijst', r.id)) })}>Gekochte wissen</Button>}
        </div>
        <p className="mt-5 text-sm text-muted-foreground">Collect&amp;Go heeft geen koppeling voor andere apps: kopieer de lijst en zoek de producten op in de <a className="text-coin underline" href="https://www.collectandgo.be/nl/ons-assortiment" target="_blank" rel="noreferrer">Collect&amp;Go-webshop</a>. Gekocht afvinken: +2 snokkers.</p>
      </section>}

      {/* SNOKKERS */}
      {tab === 'snokkers' && <section>
        <h2 className="font-pixel text-2xl font-bold">Snokkers</h2>
        <p className="mb-4 text-sm text-muted-foreground">Doe quests, verdien snokkers, kleed je mannetje aan.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {PEOPLE.map(p => { const s = stats[p.n]; return <Card key={p.n} className={p.n === me ? 'border-coin' : ''}>
            <CardContent className="flex flex-col items-center gap-1 p-3 text-center">
              <Avatar p={p} eq={s.eq} walk size={140} />
              <b className="font-pixel text-xl">{p.n}</b>
              <span className="font-pixel text-sm text-accent">Level {s.lv} · {s.title}</span>
              <XpBar value={s.prog} className="my-1 w-full" />
              <Coin n={s.bal} />
              <small className="text-xs text-muted-foreground">{p.away ? 'Vaak in Brussel · geen beurtrol' : `${s.earned} xp totaal`}</small>
            </CardContent>
          </Card> })}
        </div>

        <h2 className="mt-8 font-pixel text-2xl font-bold">Winkel</h2>
        <p className="mb-4 text-sm text-muted-foreground">Je hebt {my.bal} snokkers. Gekocht = meteen aan; tik nog eens om uit of aan te doen.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {SHOP.map(it => {
            const own = my.owned.includes(it.id), on = my.eq[it.slot] === it.id
            return <Card key={it.id} className={on ? 'border-ok' : ''}>
              <CardContent className="flex h-full flex-col items-center gap-1 p-3 text-center">
                <Avatar p={byName[me]} eq={{ ...my.eq, [it.slot]: it.id }} size={88} label={it.n} />
                <b className="font-pixel text-lg">{it.n}</b>
                <small className="min-h-8 text-xs text-muted-foreground">{it.d}</small>
                <Button className="mt-auto" variant={own ? 'outline' : 'default'} disabled={!own && my.bal < it.p}
                  onClick={() => guard(async () => {
                    const owned = [...my.owned], eq = { ...my.eq }
                    if (!own) { if (my.bal < it.p) return; owned.push(it.id); eq[it.slot] = it.id; say(`${it.n} gekocht!`) }
                    else if (on) delete eq[it.slot]; else eq[it.slot] = it.id
                    await setDoc(doc(db, 'kast', me), { owned, eq })
                  })}>{own ? (on ? 'Uitdoen' : 'Aandoen') : `Koop · ${it.p}`}</Button>
              </CardContent>
            </Card>
          })}
        </div>

        <div className="mt-8 flex flex-wrap gap-4">
          <Button variant="outline" onClick={() => setShowCredits(v => !v)}>Credits</Button>
          <Button variant="outline" onClick={() => signOut(auth)}>Uitloggen</Button>
        </div>
        {showCredits && <div className="mt-4 text-xs text-muted-foreground">
          <p className="mb-2">Interface: <a className="underline" href="https://github.com/TheOrcDev/8bitcn-ui">8bitcn/ui</a> (MIT). Personages: <a className="underline" href="https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator">Universal LPC Spritesheet Character Generator</a>, kleuren aangepast. Volledige lijst van makers en licenties (CC-BY-SA, GPL, OGA-BY, CC0) in het CREDITS-bestand van dat project. Gebruikte onderdelen:</p>
          <ul className="list-disc space-y-1 pl-5">{credits.map(c => <li key={c.f}>{c.f}: {c.a} ({c.l})</li>)}</ul>
        </div>}
      </section>}

      {err && <p className="mt-4 text-sm text-accent">{err}</p>}

      {/* tabbalk */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t-4 border-foreground bg-background px-2 pt-2 pb-[calc(0.5rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto grid max-w-3xl grid-cols-4 gap-1">
          {([['quests', 'Quests'], ['planten', 'Planten'], ['lijst', 'Lijst'], ['snokkers', 'Snokkers']] as [Tab, string][]).map(([t, l]) =>
            <button key={t} onClick={() => { setTab(t); window.scrollTo(0, 0) }} aria-current={tab === t}
              className={`min-h-12 border-4 font-pixel text-base font-bold ${tab === t ? 'border-coin bg-card text-coin' : 'border-transparent'}`}>{l}</button>)}
        </div>
      </nav>
      {toast && <div key={toast.k} className="toast pointer-events-none fixed top-4 left-1/2 z-30 border-4 border-foreground bg-coin px-4 py-2 font-pixel text-lg font-bold text-primary-foreground">{toast.t}</div>}
    </div>
  )
}
