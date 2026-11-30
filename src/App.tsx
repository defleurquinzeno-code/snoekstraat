import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { collection, deleteDoc, deleteField, doc, increment, limit, onSnapshot, orderBy, query, setDoc, updateDoc, addDoc } from 'firebase/firestore'
import { auth, db, provider } from './firebase'
import { Button } from '@/components/ui/8bit/button'
import { Card, CardContent } from '@/components/ui/8bit/card'
import { Input } from '@/components/ui/8bit/input'
import XpBar from '@/components/ui/8bit/xp-bar'
import { Progress } from '@/components/ui/8bit/progress'
import Avatar, { LookContext } from './Avatar'
import Uiterlijk from './Uiterlijk'
import { Zee } from './Zee'
import type { Eq } from './Avatar'
import credits from './credits.json'
import Eten from './Eten'
import Prestaties from './Prestaties'
import PlanView, { parsePlan, prijs, koopbaar } from './Plan'
import IsoView from './Iso'
import type { Pick, Meubel } from './Plan'
import {
  PEOPLE, byName, nameForEmail, quests, qkey, iso, fmt, addD, START, MON, weekIdx, WASTE,
  SHOP, TITLES, XPL, PLANTS, PAL, ROT, CHORES, careState, hpColor, type Care, type Look,
} from './data'

type Done = { by: string; pts: number; t: string; at: number; on?: string; foto?: string }
type Kast = { owned?: string[]; eq?: Eq; meubels?: Record<string, number> }
type Row = { id: string; t: string; by?: string; done?: boolean; at?: number }
type Foto = { id: string; by: string; k: string; t: string; at: number; img: string; r?: Record<string, string>; n?: number }
type Reactie = { id: string; by: string; t: string; at: number; img?: string }
type Tab = 'quests' | 'huis' | 'dagboek' | 'lijst' | 'snokkers'
const short = (d: Date) => `${d.getDate()} ${MON[d.getMonth()]}`
const hhmm = (d: Date) => `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`
const REACT: [string, string][] = [['👍', 'Top'], ['😂', 'Grappig'], ['🔥', 'Blinkt'], ['🤨', 'Nep?']]
// foto verkleinen tot max 800 px, JPEG ±100 KB, zodat hij als tekst in Firestore past (gratis, geen Storage nodig)
async function shrink(f: File, max = 800, q = 0.7) {
  const bmp = await createImageBitmap(f)
  const s = Math.min(1, max / Math.max(bmp.width, bmp.height))
  const c = document.createElement('canvas')
  c.width = Math.round(bmp.width * s); c.height = Math.round(bmp.height * s)
  c.getContext('2d')!.drawImage(bmp, 0, 0, c.width, c.height)
  bmp.close()
  return c.toDataURL('image/jpeg', q)
}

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

// reacties onder één dagboekfoto: enkel geladen als je ze openklapt
function Comments({ fotoId, me, run, eqOf }: { fotoId: string; me: string; run: (fn: () => Promise<void>) => Promise<void>; eqOf: (n: string) => Eq }) {
  const [rows, setRows] = useState<Reactie[]>([])
  const [t, setT] = useState('')
  const [img, setImg] = useState('')
  const [busy, setBusy] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)
  useEffect(() => onSnapshot(query(collection(db, 'foto', fotoId, 'reactie'), orderBy('at')),
    s => setRows(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Reactie, 'id'>) }))), () => setRows([])), [fotoId])
  const send = () => run(async () => {
    const tt = t.trim()
    if ((!tt && !img) || busy) return
    setBusy(true)
    try {
      await addDoc(collection(db, 'foto', fotoId, 'reactie'), { by: me, t: tt.slice(0, 500), at: Date.now(), ...(img ? { img } : {}) })
      await updateDoc(doc(db, 'foto', fotoId), { n: increment(1) })
      setT(''); setImg('')
    } finally { setBusy(false) }
  })
  return <div className="mt-3 border-t-4 border-muted pt-2">
    {rows.length === 0 && <p className="mb-2 text-sm text-muted-foreground">Nog geen reacties.</p>}
    {rows.map(c => { const p = byName[c.by]; return <div key={c.id} className="mb-2 flex gap-2">
      {p && <Avatar p={p} eq={eqOf(p.n)} size={32} />}
      <div className="min-w-0 flex-1 text-sm">
        <b>{c.by}</b> <small className="text-muted-foreground">{short(new Date(c.at))} · {hhmm(new Date(c.at))}</small>
        {c.t && <p className="break-words">{c.t}</p>}
        {c.img && <img src={c.img} alt={'Foto van ' + c.by} loading="lazy" className="mt-1 max-h-60 border-4 border-foreground" />}
      </div>
      {c.by === me && <button aria-label="Reactie wissen" className="self-start px-1 text-muted-foreground"
        onClick={() => run(async () => { await deleteDoc(doc(db, 'foto', fotoId, 'reactie', c.id)); await updateDoc(doc(db, 'foto', fotoId), { n: increment(-1) }) })}>✕</button>}
    </div> })}
    {img && <div className="relative mb-2 inline-block">
      <img src={img} alt="Gekozen foto" className="max-h-32 border-4 border-coin" />
      <button aria-label="Foto weghalen" className="absolute top-0 right-0 bg-background px-1" onClick={() => setImg('')}>✕</button>
    </div>}
    <form className="flex gap-2" onSubmit={e => { e.preventDefault(); send() }}>
      <Input value={t} onChange={e => setT(e.target.value)} placeholder="Reageer…" maxLength={500} className="text-base" />
      <Button type="button" size="icon" variant="outline" aria-label="Foto toevoegen" onClick={() => fileRef.current?.click()}>📷</Button>
      <Button type="submit" disabled={busy || (!t.trim() && !img)}>↵</Button>
    </form>
    <input ref={fileRef} type="file" accept="image/*" hidden
      onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) run(async () => setImg(await shrink(f, 600))) }} />
  </div>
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
  const [fotos, setFotos] = useState<Foto[]>([])
  const [openFoto, setOpenFoto] = useState<string | null>(null)
  const camRef = useRef<HTMLInputElement>(null)
  const planRef = useRef<HTMLInputElement>(null)
  // grondplan: staat in Firestore (huis/plan), nooit in de openbare code. undefined = laden, null = nog niet ingeladen
  const [planJson, setPlanJson] = useState<string | null | undefined>(undefined)
  const [planErr, setPlanErr] = useState('')
  const [vd, setVd] = useState(0)
  const [alles, setAlles] = useState(true)        // 3D: alle verdiepingen gestapeld
  const [bovenaan, setBovenaan] = useState(false) // bovenaanzicht i.p.v. 3D
  const [pick, setPick] = useState<Pick | null>(null)
  const pending = useRef<{ c: Care; title: string; onDo?: () => void } | null>(null)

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
    const u4 = onSnapshot(doc(db, 'huis', 'plan'), s => { setPlanErr(''); setPlanJson(s.exists() ? String(s.data().json ?? '') : null) },
      () => { setPlanJson(null); setPlanErr('Grondplan laden mislukt. Staan de Firestore-regels voor `huis` al in de console?') })
    return () => { u1(); u2(); u3(); u4() }
  }, [me])
  const plan = useMemo(() => planJson ? parsePlan(planJson) : null, [planJson])
  // uiterlijk (look/{Naam}): stil falen zolang de regels voor `look` nog niet in de console staan
  const [looks, setLooks] = useState<Record<string, Look>>({})
  useEffect(() => {
    if (!me || DEMO) return
    return onSnapshot(collection(db, 'look'), s => { const o: Record<string, Look> = {}; s.forEach(d => { o[d.id] = d.data() as Look }); setLooks(o) }, () => setLooks({}))
  }, [me])

  // dagboek enkel laden als het open staat (foto's zijn zwaar)
  useEffect(() => {
    if (!me || DEMO || tab !== 'dagboek') return
    return onSnapshot(query(collection(db, 'foto'), orderBy('at', 'desc'), limit(40)),
      s => setFotos(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Foto, 'id'>) }))),
      () => setErr('Dagboek laden mislukt.'))
  }, [me, tab])

  const stats = useMemo(() => {
    const out: Record<string, { earned: number; bal: number; lv: number; prog: number; title: string; owned: string[]; eq: Eq; meubels: Record<string, number> }> = {}
    for (const p of PEOPLE) {
      let earned = 0
      for (const v of Object.values(done)) if (v.by === p.n) earned += Number(v.pts) || 0
      const k = kast[p.n] || {}
      const owned = Array.isArray(k.owned) ? k.owned : []
      // meubels: id → betaalde prijs (zo klopt het saldo ook zonder het plan)
      const meubels = k.meubels && typeof k.meubels === 'object' ? k.meubels : {}
      const spent = owned.reduce((a, id) => a + (SHOP.find(s => s.id === id)?.p ?? 0), 0)
        + Object.values(meubels).reduce((a, v) => a + (Number(v) || 0), 0)
      const lv = Math.floor(earned / XPL) + 1
      out[p.n] = { earned, bal: earned - spent, lv, prog: Math.round((earned % XPL) / XPL * 100), title: TITLES[Math.min(lv - 1, TITLES.length - 1)], owned, eq: k.eq && typeof k.eq === 'object' ? k.eq : {}, meubels }
    }
    return out
  }, [done, kast])

  // laatste keer per Care-sleutel: klaar/{datum}:{k} met de grootste `at`
  const lastOf = useMemo(() => {
    const o: Record<string, Done> = {}
    for (const [key, v] of Object.entries(done)) {
      const i = key.indexOf(':'); if (i < 0) continue
      const k = key.slice(i + 1)
      if (!o[k] || v.at > o[k].at) o[k] = v
    }
    return o
  }, [done])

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
      <Zee />
      <img src="./icon-192.png" alt="" className="pix size-28" />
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

  /* ---------- healthbars (planten + kuislijst) ---------- */
  const now = Date.now()
  const careInfo = (c: Care) => {
    const k = iso(today) + ':' + c.k, l = lastOf[c.k]
    return { k, dn: done[k] as Done | undefined, l, st: careState(c, l ? l.at : null, now) }
  }
  // beurtrol: de volgende na wie het laatst deed, anders de startpositie
  const whoFor = (c: Care) => {
    if (c.rot === undefined) return null
    const l = lastOf[c.k], i = l ? ROT.indexOf(l.by) : -1
    return i >= 0 ? ROT[(i + 1) % ROT.length] : ROT[c.rot % ROT.length]
  }
  const careStatus = (c: Care) => {
    const { dn, l, st } = careInfo(c)
    if (dn) return `Vandaag gedaan door ${dn.by}`
    const when = st.late ? `Te laat sinds ${fmt(st.due)}` : st.open ? `Mag nu · liefst vóór ${fmt(st.due)}` : `Kan vanaf ${fmt(st.opens)}`
    return l ? `${when} · laatst: ${l.by}${l.on ? ', ' + l.on : ''}` : when
  }
  const needsPhoto = (c: Care) => c.k.startsWith('taak-')
  const toggleCare = (c: Care, title: string, onDo?: () => void) => guard(async () => {
    const { k, dn, st } = careInfo(c)
    if (dn) {
      if (dn.by !== me) return say(`Enkel ${dn.by} kan dit ongedaan maken`)
      await deleteDoc(doc(db, 'klaar', k))
      if (dn.foto) await deleteDoc(doc(db, 'foto', dn.foto))
      say('Ongedaan gemaakt')
    }
    else if (st.open) {
      if (needsPhoto(c)) return askPhoto(c, title, onDo)
      onDo?.(); await award(k, c.pts, title, { on: fmt(today) })
    }
  })
  // camera openen; na het kiezen van de foto gaat withPhoto verder
  function askPhoto(c: Care, title: string, onDo?: () => void) {
    pending.current = { c, title, onDo }
    camRef.current?.click()
  }
  const withPhoto = (f: File) => guard(async () => {
    const p = pending.current; pending.current = null
    if (!p || !me) return
    const { k, dn, st } = careInfo(p.c)
    if (dn || !st.open) return
    say('Foto verwerken…')
    const img = await shrink(f)
    const ref = doc(collection(db, 'foto'))
    await setDoc(ref, { by: me, k: p.c.k, t: p.title, at: Date.now(), img })
    p.onDo?.()
    await award(k, p.c.pts, p.title, { on: fmt(today), foto: ref.id })
  })
  const careRow = (c: Care, title = c.n) => {
    const { dn, st } = careInfo(c), w = whoFor(c), p = w ? byName[w] : null
    return <div key={c.k} className={`mb-3 flex items-center gap-3 border-4 bg-card p-2 ${dn ? 'border-dashed border-muted opacity-60' : st.open ? 'border-foreground' : 'border-muted'}`}>
      {p ? <Avatar p={p} eq={stats[p.n].eq} size={48} /> : <span className="grid size-12 shrink-0 place-items-center font-pixel text-2xl text-muted-foreground">★</span>}
      <div className="min-w-0 flex-1">
        <b className={`block ${dn ? 'line-through' : ''}`}>{title}</b>
        <Progress value={st.hp} variant="retro" progressBg={hpColor(st.hp)} className="my-1 h-3" />
        <small className="block text-muted-foreground">{c.s}{p && !dn ? ` · beurt van ${p.n}` : ''}<br />{careStatus(c)}</small>
      </div>
      <span className="font-pixel font-bold text-coin">+{c.pts}</span>
      <Button size="icon" variant={dn ? 'secondary' : 'default'} disabled={dn ? dn.by !== me : !st.open} aria-label={(dn ? 'Ongedaan: ' : 'Gedaan: ') + title}
        onClick={() => toggleCare(c, title)}>{dn ? '✓' : st.open && needsPhoto(c) ? '📷' : ''}</Button>
    </div>
  }
  const plantTitle = (c: Care) => 'Water: ' + c.n
  const todo = [...CHORES, ...PLANTS]
    .map(c => ({ c, i: careInfo(c) }))
    .filter(x => x.i.dn || x.i.st.open)
    .sort((a, b) => Number(!!a.i.dn) - Number(!!b.i.dn) || a.i.st.hp - b.i.st.hp)

  /* ---------- grondplan ---------- */
  const verdiep = plan?.verdiepen[Math.min(vd, plan.verdiepen.length - 1)]
  const ownedM = Object.fromEntries(PEOPLE.map(p => [p.n, new Set(Object.keys(stats[p.n].meubels))]))
  const plantHp = Object.fromEntries(PLANTS.map(pl => [pl.id, careInfo(pl).st.hp]))
  // kamers waar een poetstaak nu open staat en vandaag nog niet gedaan is
  const alert = new Set((verdiep?.kamers ?? []).filter(k => k.taken?.some(t => {
    const c = CHORES.find(x => x.k === t); if (!c) return false
    const i = careInfo(c); return !i.dn && i.st.open
  })).map(k => k.id))
  const mijnKamer = plan?.verdiepen.flatMap((v, i) => v.kamers.map(k => ({ i, k }))).find(x => x.k.van === me)
  const geplaatst = new Set(plan?.verdiepen.flatMap(v => v.kamers.flatMap(k => k.m.map(m => m.plant))) ?? [])
  const koopMeubel = (m: Meubel) => guard(async () => {
    const p = prijs(m)
    if (my.meubels[m.id] !== undefined || my.bal < p) return
    // volledig document schrijven: de regels verwachten owned + eq + meubels
    await setDoc(doc(db, 'kast', me), { owned: my.owned, eq: my.eq, meubels: { ...my.meubels, [m.id]: p } })
    say(`${m.n ?? m.t} gekocht!`)
  })
  const laadPlan = (f: File) => guard(async () => {
    const txt = await f.text()
    if (!parsePlan(txt)) { setErr('Dat bestand is geen geldig grondplan (plan.json).'); return }
    await setDoc(doc(db, 'huis', 'plan'), { json: txt, by: me, at: Date.now() })
    say('Grondplan ingeladen')
  })
  const pickInfo = () => {
    if (!pick) return null
    const { kamer: k, m } = pick, pl = m?.plant ? PLANTS.find(p => p.id === m.plant) : undefined
    const taken = !m ? CHORES.filter(c => k.taken?.includes(c.k)) : []
    const koop = m && k.van && !m.vast && !m.id.startsWith('krot-')
    const heeft = koop && ownedM[k.van!]?.has(m.id)
    return <Card className="mt-3">
      <CardContent className="p-3">
        <div className="mb-2 flex items-start gap-2">
          <div className="flex-1">
            <b className="font-pixel text-lg">{m?.n ?? k.n}</b>
            <small className="block text-muted-foreground">{m ? k.n : k.van ? `Kamer van ${k.van}` : 'Voor iedereen'}</small>
          </div>
          <button aria-label="Sluiten" className="px-2 font-pixel" onClick={() => setPick(null)}>✕</button>
        </div>
        {pl && careRow(pl, plantTitle(pl))}
        {m?.id.startsWith('krot-') && <p className="text-sm text-muted-foreground">Krot. Verdwijnt als {k.van === me ? 'je' : k.van} echte meubels koopt.</p>}
        {koop && (k.van === me
          ? heeft ? <p className="text-sm text-ok">Van jou.</p>
            : <Button disabled={my.bal < prijs(m)} onClick={() => koopMeubel(m)}>Koop · {prijs(m)}</Button>
          : <p className="text-sm text-muted-foreground">Van {k.van}.</p>)}
        {taken.map(c => careRow(c))}
        {!m && !taken.length && !k.van && <p className="text-sm text-muted-foreground">Hier moet nu niets gebeuren.</p>}
      </CardContent>
    </Card>
  }

  return (<LookContext.Provider value={looks}>
    <div className="mx-auto max-w-3xl px-3 pt-3 pb-28 sm:px-5">
      <Zee />
      {/* HUD */}
      <Card className="mb-4">
        <CardContent className="flex items-center gap-3 p-3">
          <Avatar p={byName[me]} eq={my.eq} walk size={88} />
          <div className="flex-1">
            <h1 className="flex items-center gap-2 font-pixel text-2xl leading-none font-bold sm:text-3xl"><img src="./icon-192.png" alt="" className="pix size-8 sm:size-9" />Snoekstraat</h1>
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
        {wk === Math.max(0, weekIdx(today)) && <>
          <h3 className="mt-5 mb-2 font-pixel text-base text-muted-foreground">Nu te doen · huis</h3>
          {todo.length === 0
            ? <p className="mb-3 border-4 border-dashed border-muted p-3 text-sm text-muted-foreground">Alles in orde. Niets heeft nu zorg nodig.</p>
            : todo.map(({ c }) => careRow(c, c.k.startsWith('water-') ? plantTitle(c) : c.n))}
        </>}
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
                disabled={dn ? dn.by !== me : Math.abs(+q.d - +today) > 8 * 864e5}
                onClick={() => guard(async () => { if (dn) { await deleteDoc(doc(db, 'klaar', k)); say('Ongedaan gemaakt') } else await award(k, q.pts, q.t) })}>{dn ? '✓' : ''}</Button>
            </div>
          </div>
        })}
      </section>}

      {/* HUIS: planten + kuislijst met healthbars */}
      {tab === 'huis' && <section>
        <h2 className="font-pixel text-2xl font-bold">Grondplan</h2>
        {plan === null || !verdiep ? <div className="mt-2 mb-6 border-4 border-dashed border-muted p-4 text-sm text-muted-foreground">
          {planJson === undefined ? 'Laden…' : <>
            <p className="mb-3">{planErr || (planJson ? 'Het opgeslagen grondplan is beschadigd.' : 'Nog geen grondplan. Het staat niet in de code maar in de afgeschermde databank: laad plan.json één keer in.')}</p>
            <Button variant="outline" onClick={() => planRef.current?.click()}>Plan inladen</Button>
          </>}
        </div> : <>
          <p className="mb-3 text-sm text-muted-foreground">Tik op een kamer of meubel. ! = er moet gepoetst worden. Je eigen kamer begint als krot: koop je meubels met snokkers.</p>
          <div className="mb-3 flex flex-wrap gap-2">
            {!bovenaan && <Button size="sm" variant={alles ? 'default' : 'outline'} onClick={() => { setAlles(true); setPick(null) }}>Huis</Button>}
            {plan!.verdiepen.map((v, i) => <Button key={v.id} size="sm" variant={i === vd && (bovenaan || !alles) ? 'default' : 'outline'} onClick={() => { setVd(i); setAlles(false); setPick(null) }}>{v.n}</Button>)}
            <Button size="sm" variant="outline" className="ml-auto" onClick={() => { setBovenaan(b => !b); setPick(null) }}>{bovenaan ? '3D' : 'Plan'}</Button>
          </div>
          <Card><CardContent className="p-2" style={{ background: '#2e2640' }}>
            {bovenaan
              ? <div className="mx-auto" style={{ maxWidth: `min(100%, calc(72svh * ${(verdiep.w + 2) / (verdiep.h + 2)}))` }}>
                <PlanView v={verdiep} owned={ownedM} me={me} eqOf={n => stats[n]?.eq ?? {}} plantHp={plantHp} alert={alert}
                  sel={pick?.m?.id ?? pick?.kamer.id} onPick={p => setPick(p)} />
              </div>
              : <div className="mx-auto max-w-2xl">
                <IsoView plan={plan!} vd={alles ? null : Math.min(vd, plan!.verdiepen.length - 1)} owned={ownedM} me={me} eqOf={n => stats[n]?.eq ?? {}}
                  plantHp={plantHp} alert={alert} sel={pick?.m?.id ?? pick?.kamer.id} onPick={p => setPick(p)}
                  onFloor={i => { setVd(i); setAlles(false); setPick(null) }} />
              </div>}
          </CardContent></Card>
          {!bovenaan && alles && <p className="mt-2 text-xs text-muted-foreground">Tik op een verdieping om binnen te kijken.</p>}
          {pickInfo()}

          {mijnKamer && <>
            <h3 className="mt-6 mb-2 font-pixel text-xl font-bold">Mijn kamer</h3>
            <p className="mb-3 text-sm text-muted-foreground">Je hebt {my.bal} snokkers. Gekocht = meteen in je kamer.
              {(mijnKamer.i !== vd || alles) && <> <button className="text-coin underline" onClick={() => { setVd(mijnKamer.i); setAlles(false); setPick(null) }}>Toon mijn kamer</button></>}</p>
            {koopbaar(mijnKamer.k).map(m => {
              const heb = my.meubels[m.id] !== undefined, p = prijs(m)
              return <div key={m.id} className={`mb-2 flex items-center gap-3 border-4 bg-card p-2 ${heb ? 'border-dashed border-muted opacity-60' : 'border-foreground'}`}>
                <b className="flex-1">{m.n ?? m.t}</b>
                {heb ? <span className="text-sm text-ok">✓ Van jou</span>
                  : <Button size="sm" disabled={my.bal < p} onClick={() => koopMeubel(m)}>Koop · {p}</Button>}
              </div>
            })}
          </>}
          {PLANTS.some(pl => !geplaatst.has(pl.id)) && <p className="mt-3 text-xs text-muted-foreground">Nog zonder plek in het plan: {PLANTS.filter(pl => !geplaatst.has(pl.id)).map(pl => pl.n).join(', ')}.</p>}
          <button className="mt-2 mb-6 text-xs text-muted-foreground underline" onClick={() => planRef.current?.click()}>Plan vervangen (plan.json)</button>
        </>}

        <h2 className="font-pixel text-2xl font-bold">Plantenhoek</h2>
        <p className="mb-4 text-sm text-muted-foreground">De healthbar zakt elke dag. Water geven vult hem weer, maar pas als de plant het nodig heeft.</p>
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3">
          {PLANTS.map(pl => {
            const { dn, st } = careInfo(pl)
            return <Card key={pl.id} className={watering === pl.id ? 'watering' : ''}>
              <CardContent className="flex h-full flex-col gap-2 p-3 text-center">
                <div className="relative overflow-hidden bg-gradient-to-b from-[#1d5a70] to-[#134152] pt-2">
                  <PixelPlant m={pl.m} cls={st.hp < 34 ? 'droop' : 'sway'} />
                  {st.hp < 15 && <><i className="leaf" style={{ left: '42%' }} /><i className="leaf" style={{ left: '58%', animationDelay: '1.4s' }} /></>}
                  <i className="drop" />
                </div>
                <b className="font-pixel text-lg">{pl.n}</b>
                <em className="-mt-2 text-xs text-muted-foreground">{pl.l}</em>
                <Progress value={st.hp} variant="retro" progressBg={hpColor(st.hp)} className="h-3" />
                <p className="text-left text-xs text-muted-foreground">{pl.s}<br />{careStatus(pl)}</p>
                <div className="mt-auto flex gap-2">
                  <Button className="flex-1" variant={dn ? 'secondary' : 'default'} disabled={dn ? dn.by !== me : !st.open}
                    onClick={() => toggleCare(pl, plantTitle(pl), () => { setWatering(pl.id); setTimeout(() => setWatering(''), 1900) })}>
                    {dn ? '✓ Ongedaan' : st.open ? `Water +${pl.pts}` : `Vanaf ${short(st.opens)}`}
                  </Button>
                  {!dn && st.open && <Button size="icon" variant="outline" aria-label={'Water geven met foto: ' + pl.n}
                    onClick={() => askPhoto(pl, plantTitle(pl), () => { setWatering(pl.id); setTimeout(() => setWatering(''), 1900) })}>📷</Button>}
                </div>
              </CardContent>
            </Card>
          })}
        </div>

        <h2 className="mt-8 font-pixel text-2xl font-bold">Kuislijst</h2>
        <p className="mb-4 text-sm text-muted-foreground">Iedereen mag alles doen, maar de beurtrol zegt wie eerst aan zet is. Afvinken kan pas als het venster open is.</p>
        {CHORES.map(c => careRow(c))}
      </section>}

      {/* DAGBOEK */}
      {tab === 'dagboek' && <section>
        <h2 className="font-pixel text-2xl font-bold">Dagboek</h2>
        <p className="mb-4 text-sm text-muted-foreground">Bewijs dat het gedaan is, en plezier. Poetsen afvinken kan enkel met een foto; bij planten mag het.</p>
        {fotos.length === 0 && <p className="border-4 border-dashed border-muted p-4 text-muted-foreground">Nog geen foto's. Tijd om iets te poetsen!</p>}
        <div className="grid gap-4 sm:grid-cols-2">
          {fotos.map(f => {
            const p = byName[f.by], r = f.r ?? {}
            return <Card key={f.id}>
              <CardContent className="p-2">
                <img src={f.img} alt={f.t} loading="lazy" className="w-full border-4 border-foreground" />
                <div className="mt-2 flex items-center gap-2">
                  {p && <Avatar p={p} eq={stats[p.n].eq} size={40} />}
                  <div className="min-w-0 flex-1">
                    <b className="block">{f.t}</b>
                    <small className="block text-muted-foreground">{f.by} · {fmt(new Date(f.at))} · {hhmm(new Date(f.at))}</small>
                  </div>
                </div>
                <div className="mt-2 flex flex-wrap gap-2">
                  {REACT.map(([e, l]) => {
                    const n = Object.values(r).filter(x => x === e).length, mine = r[me] === e
                    return <button key={e} title={l} aria-label={l} aria-pressed={mine}
                      className={`min-h-10 border-4 px-2 ${mine ? 'border-coin' : 'border-muted'}`}
                      onClick={() => guard(() => updateDoc(doc(db, 'foto', f.id), { ['r.' + me]: mine ? deleteField() : e }))}>
                      {e}{n > 0 && <span className="ml-1 font-pixel">{n}</span>}
                    </button>
                  })}
                  <button aria-expanded={openFoto === f.id} className={`min-h-10 border-4 px-2 ${openFoto === f.id ? 'border-coin' : 'border-muted'}`}
                    onClick={() => setOpenFoto(o => o === f.id ? null : f.id)}>
                    💬{(f.n ?? 0) > 0 && <span className="ml-1 font-pixel">{f.n}</span>}
                  </button>
                  {Object.entries(r).length > 0 && <small className="self-center text-xs text-muted-foreground">{Object.entries(r).map(([w, e]) => w + ' ' + e).join(' · ')}</small>}
                </div>
                {openFoto === f.id && <Comments fotoId={f.id} me={me} run={guard} eqOf={n => stats[n]?.eq ?? {}} />}
              </CardContent>
            </Card>
          })}
        </div>
      </section>}

      {/* LIJST */}
      {tab === 'lijst' && <section>
        <Eten me={me} run={guard} award={award} done={done} lijst={list} eqOf={n => stats[n]?.eq ?? {}} />
        <h2 className="mt-8 mb-3 font-pixel text-2xl font-bold">Boodschappen</h2>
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
                // snokkers voor kopen: enkel één keer per item, en enkel je eigen afvinking terugdraaien
                const kk = 'kocht-' + r.id, prev = done[kk]
                if (!r.done) { if (!prev) await award(kk, 2, 'Gekocht: ' + r.t) }
                else if (prev?.by === me) await deleteDoc(doc(db, 'klaar', kk))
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

        <Uiterlijk p={byName[me]} eq={my.eq} look={looks[me] ?? {}}
          save={lk => guard(async () => { await setDoc(doc(db, 'look', me), lk); setLooks(o => ({ ...o, [me]: lk })) })} />

        <Prestaties me={me} done={done} stats={stats} />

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
                    await setDoc(doc(db, 'kast', me), { owned, eq, meubels: my.meubels })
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
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1">
          {([['quests', 'Quests'], ['huis', 'Huis'], ['dagboek', 'Dagboek'], ['lijst', 'Eten'], ['snokkers', 'Snokkers']] as [Tab, string][]).map(([t, l]) =>
            <button key={t} onClick={() => { setTab(t); window.scrollTo(0, 0) }} aria-current={tab === t}
              className={`min-h-12 border-4 font-pixel text-xs font-bold sm:text-base ${tab === t ? 'border-coin bg-card text-coin' : 'border-transparent'}`}>{l}</button>)}
        </div>
      </nav>
      {/* verborgen camera: opent de achtercamera op gsm, elders de bestandskiezer */}
      <input ref={planRef} type="file" accept="application/json,.json" hidden
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) laadPlan(f) }} />
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) withPhoto(f); else pending.current = null }} />
      {toast && <div key={toast.k} className="toast pointer-events-none fixed top-4 left-1/2 z-30 border-4 border-foreground bg-coin px-4 py-2 font-pixel text-lg font-bold text-primary-foreground">{toast.t}</div>}
    </div>
  </LookContext.Provider>)
}
