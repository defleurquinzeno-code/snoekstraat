import { useEffect, useMemo, useRef, useState } from 'react'
import type { User } from 'firebase/auth'
import { getRedirectResult, onAuthStateChanged, signInWithPopup, signInWithRedirect, signOut } from 'firebase/auth'
import { collection, deleteDoc, deleteField, doc, increment, limit, onSnapshot, orderBy, query, setDoc, updateDoc, addDoc, where } from 'firebase/firestore'
import { auth, db, provider } from './firebase'
import { Button } from '@/components/ui/8bit/button'
import { Card, CardContent } from '@/components/ui/8bit/card'
import { Input } from '@/components/ui/8bit/input'
import XpBar from '@/components/ui/8bit/xp-bar'
import { Progress } from '@/components/ui/8bit/progress'
import Avatar, { LookContext } from './Avatar'
import Uiterlijk from './Uiterlijk'
import type { Eq } from './Avatar'
import credits from './credits.json'
import { BOUW } from './update'
import Eten from './Eten'
import Prestaties from './Prestaties'
import Meldingen from './Meldingen'
import Lade from './Lade'
import Vandaag, { type Item } from './Vandaag'
import PixIcon from './PixIcon'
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
type Tab = 'huis' | 'taken' | 'eten' | 'dagboek' | 'ik'
type LadeS = { k: 'care'; c: Care; t: string } | { k: 'pick' } | { k: 'kamer' } | { k: 'plant'; id: string } | null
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

function PixelPlant({ m, cls, size = 'size-28' }: { m: string[]; cls: string; size?: string }) {
  const rects: React.ReactElement[] = []
  m.forEach((row, y) => [...row].forEach((ch, x) => { if (PAL[ch]) rects.push(<rect key={x + '-' + y} x={x} y={y} width={1} height={1} fill={PAL[ch]} />) }))
  return <svg viewBox="0 0 16 16" className={`pix mx-auto ${size}`}><g className={cls}>{rects}</g></svg>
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
  const [tab, setTab] = useState<Tab>('huis')
  // submenu per tabblad (één ding tegelijk, zo hoef je niet te scrollen)
  const [sub, setSub] = useState<Record<string, string>>({ taken: 'nu', eten: 'vanavond', ik: 'huisgenoten' })
  const [lade, setLade] = useState<LadeS>(null)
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

  // vanavond: menu en aanwezigheid (voor de strook "Vandaag" en het bolletje bij Eten)
  const [menuVan, setMenuVan] = useState<{ g?: string; kok?: string } | null>(null)
  const [awVan, setAwVan] = useState<Record<string, { s: string; g?: number }>>({})
  useEffect(() => {
    if (!me || DEMO) return
    const t = iso(today)
    const u1 = onSnapshot(doc(db, 'menu', t), s => setMenuVan(s.exists() ? s.data() as { g?: string; kok?: string } : null), () => setMenuVan(null))
    const u2 = onSnapshot(query(collection(db, 'aanwezig'), where('d', '==', t)),
      s => { const o: Record<string, { s: string; g?: number }> = {}; s.forEach(d => { o[d.id] = d.data() as { s: string; g?: number } }); setAwVan(o) }, () => setAwVan({}))
    return () => { u1(); u2() }
  }, [me])

  // dagboek enkel laden als het open staat (foto's zijn zwaar)
  useEffect(() => {
    if (!me || DEMO || tab !== 'dagboek') return
    return onSnapshot(query(collection(db, 'foto'), orderBy('at', 'desc'), limit(40)),
      s => setFotos(s.docs.map(d => ({ id: d.id, ...(d.data() as Omit<Foto, 'id'>) }))),
      () => setErr('Snoekgram laden mislukt.'))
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
  // inhoud van de lade bij een aangetikte kamer of meubel
  const pickBody = () => {
    if (!pick) return null
    const { kamer: k, m } = pick, pl = m?.plant ? PLANTS.find(p => p.id === m.plant) : undefined
    const taken = !m ? CHORES.filter(c => k.taken?.includes(c.k)) : []
    const koop = m && k.van && !m.vast && !m.id.startsWith('krot-')
    const heeft = koop && ownedM[k.van!]?.has(m.id)
    return <>
      <small className="mb-3 block text-muted-foreground">{m ? k.n : k.van ? `Kamer van ${k.van}` : 'Voor iedereen'}</small>
      {pl && careRow(pl, plantTitle(pl))}
      {m?.id.startsWith('krot-') && <p className="text-sm text-muted-foreground">Krot. Verdwijnt als {k.van === me ? 'je' : k.van} echte meubels koopt.</p>}
      {koop && (k.van === me
        ? heeft ? <p className="text-sm text-ok">Van jou.</p>
          : <Button disabled={my.bal < prijs(m)} onClick={() => koopMeubel(m)}>Koop · {prijs(m)}</Button>
        : <p className="text-sm text-muted-foreground">Van {k.van}.</p>)}
      {taken.map(c => careRow(c))}
      {!m && !taken.length && !k.van && <p className="text-sm text-muted-foreground">Hier moet nu niets gebeuren.</p>}
    </>
  }
  // je eigen kamer inrichten
  const kamerBody = () => mijnKamer && <>
    <p className="mb-3 text-sm text-muted-foreground">Je hebt {my.bal} snokkers. Gekocht = meteen in je kamer.
      {(mijnKamer.i !== vd || alles) && <> <button className="text-coin underline" onClick={() => { setVd(mijnKamer.i); setAlles(false); setLade(null); setPick(null) }}>Toon mijn kamer</button></>}</p>
    {koopbaar(mijnKamer.k).map(m => {
      const heb = my.meubels[m.id] !== undefined, p = prijs(m)
      return <div key={m.id} className={`mb-2 flex items-center gap-3 border-4 bg-card p-2 ${heb ? 'border-dashed border-muted opacity-60' : 'border-foreground'}`}>
        <b className="flex-1">{m.n ?? m.t}</b>
        {heb ? <span className="text-sm text-ok">✓ Van jou</span>
          : <Button size="sm" disabled={my.bal < p} onClick={() => koopMeubel(m)}>Koop · {p}</Button>}
      </div>
    })}
  </>
  // één plant groot (in de lade)
  const plantBody = (pl: typeof PLANTS[number]) => {
    const { dn, st } = careInfo(pl)
    const water = () => { setWatering(pl.id); setTimeout(() => setWatering(''), 1900) }
    return <div className={`flex flex-col gap-2 text-center ${watering === pl.id ? 'watering' : ''}`}>
      <div className="relative overflow-hidden bg-gradient-to-b from-[#1d5a70] to-[#134152] pt-2">
        <PixelPlant m={pl.m} cls={st.hp < 34 ? 'droop' : 'sway'} />
        {st.hp < 15 && <><i className="leaf" style={{ left: '42%' }} /><i className="leaf" style={{ left: '58%', animationDelay: '1.4s' }} /></>}
        <i className="drop" />
      </div>
      <em className="text-xs text-muted-foreground">{pl.l}</em>
      <Progress value={st.hp} variant="retro" progressBg={hpColor(st.hp)} className="h-3" />
      <p className="text-left text-sm text-muted-foreground">{pl.s}<br />{careStatus(pl)}</p>
      <div className="flex gap-2">
        <Button className="flex-1" variant={dn ? 'secondary' : 'default'} disabled={dn ? dn.by !== me : !st.open}
          onClick={() => toggleCare(pl, plantTitle(pl), water)}>
          {dn ? '✓ Ongedaan' : st.open ? `Water +${pl.pts}` : `Vanaf ${short(st.opens)}`}
        </Button>
        {!dn && st.open && <Button size="icon" variant="outline" aria-label={'Water geven met foto: ' + pl.n}
          onClick={() => askPhoto(pl, plantTitle(pl), water)}>📷</Button>}
      </div>
    </div>
  }
  // één vaste quest (vuilnis, …)
  const questRow = (q: ReturnType<typeof quests>[number]) => {
    const k = qkey(q), dn = done[k], who = q.who ? byName[q.who] : null
    return <div key={k} className={`mb-3 flex items-center gap-3 border-4 bg-card p-2 ${dn ? 'border-dashed border-muted opacity-60' : 'border-foreground'}`}>
      {who ? <Avatar p={who} eq={stats[who.n].eq} size={48} /> : <span className="grid size-12 place-items-center font-pixel text-2xl text-muted-foreground">★</span>}
      <div className="flex-1">
        <b className={`block ${dn ? 'line-through' : ''}`}>{q.t}</b>
        {q.tags && q.tags.length > 0 && <div className="mt-1 flex flex-wrap gap-1">{q.tags.map(t => <span key={t} className="px-1.5 text-xs font-bold text-white" style={{ background: WASTE[t].c }}>{WASTE[t].l}</span>)}</div>}
        <small className="block text-muted-foreground">{dn ? `Gedaan door ${dn.by}` : `${fmt(q.d)} · ${q.s} · ${who ? 'voor ' + who.n : 'iedereen'}`}</small>
      </div>
      <span className="font-pixel font-bold text-coin">+{q.pts}</span>
      <Button size="icon" variant={dn ? 'secondary' : 'default'} aria-label={(dn ? 'Ongedaan: ' : 'Gedaan: ') + q.t}
        disabled={dn ? dn.by !== me : Math.abs(+q.d - +today) > 8 * 864e5}
        onClick={() => guard(async () => { if (dn) { await deleteDoc(doc(db, 'klaar', k)); say('Ongedaan gemaakt') } else await award(k, q.pts, q.t) })}>{dn ? '✓' : ''}</Button>
    </div>
  }

  /* ---------- navigatie ---------- */
  const go = (t: Tab, s?: string) => { setTab(t); if (s) setSub(o => ({ ...o, [t]: s })); setLade(null); window.scrollTo(0, 0) }
  const sluitLade = () => { setLade(null); setPick(null) }

  /* ---------- strook "Vandaag" ---------- */
  const t0 = iso(today), wNu = Math.max(0, weekIdx(today))
  const eters = PEOPLE.filter(p => (awVan[t0 + '_' + p.n]?.s ?? (p.away ? 'weg' : 'thuis')) !== 'weg')
  const gasten = eters.reduce((a, p) => a + (Number(awVan[t0 + '_' + p.n]?.g) || 0), 0)
  const items: Item[] = []
  for (const c of CHORES) {
    const i = careInfo(c)
    if (i.dn || !i.st.open || whoFor(c) !== me) continue
    items.push({ k: c.k, i: '🧽', t: `${c.n}: jouw beurt`, s: i.st.late ? `Te laat sinds ${short(i.st.due)}` : `Liefst vóór ${short(i.st.due)}`, urg: i.st.late ? 2 : 1, go: () => setLade({ k: 'care', c, t: c.n }) })
  }
  for (const pl of PLANTS) {
    const i = careInfo(pl)
    if (i.dn || !i.st.open || i.st.hp >= 34) continue
    items.push({ k: pl.k, i: '💧', t: `${pl.n} heeft dorst`, s: `Health ${i.st.hp}%`, urg: i.st.hp < 15 ? 2 : 1, go: () => setLade({ k: 'plant', id: pl.id }) })
  }
  for (const q of [...quests(wNu), ...quests(wNu + 1)]) {
    const dd = Math.round((+q.d - +today) / 864e5)
    if (done[qkey(q)] || dd < 0 || dd > 1 || (q.who && q.who !== me)) continue
    items.push({ k: qkey(q), i: q.k === 'vuilnis' ? '🗑' : '⭐', t: `${q.t} ${dd === 0 ? 'vandaag' : 'morgen'}`, s: q.tags?.length ? q.tags.map(x => WASTE[x].l).join(', ') : q.s, urg: dd === 0 ? 2 : 1, go: () => go('taken', 'nu') })
  }
  items.push({ k: 'eten', i: '🍳', t: menuVan?.g || (menuVan ? 'Nog geen gerecht' : 'Wat eten we vanavond?'), s: `${eters.length + gasten} eters · ${menuVan?.kok ? menuVan.kok + ' kookt' : 'nog geen kok'}`, urg: menuVan && !menuVan.kok ? 1 : 0, go: () => go('eten', 'vanavond') })
  const opLijst = list.filter(r => !r.done).length
  if (opLijst) items.push({ k: 'lijst', i: '🛒', t: `${opLijst} op de boodschappenlijst`, s: 'Wie gaat er langs de winkel?', go: () => go('eten', 'lijst') })
  if (!items.some(x => x.urg)) items.unshift({ k: 'ok', i: '✨', t: 'Alles in orde', s: 'Niets dringends voor jou', go: () => go('taken', 'nu') })
  items.sort((a, b) => (b.urg ?? 0) - (a.urg ?? 0))
  // bolletjes op de tabbalk: wat er voor jou openstaat
  const badge: Partial<Record<Tab, number>> = {
    taken: items.filter(x => x.k.startsWith('taak-') || x.k.startsWith('water-') || x.k.includes(':')).length,
    eten: menuVan && !menuVan.kok ? 1 : 0,
  }

  /* ---------- lade ---------- */
  const ladePlant = lade?.k === 'plant' ? PLANTS.find(p => p.id === lade.id) : undefined
  const ladeTitel = !lade ? '' : lade.k === 'care' ? lade.t : lade.k === 'pick' ? (pick?.m?.n ?? pick?.kamer.n ?? '') : lade.k === 'kamer' ? 'Mijn kamer inrichten' : ladePlant?.n ?? ''
  const ladeBody = !lade ? null : lade.k === 'care' ? careRow(lade.c, lade.t) : lade.k === 'pick' ? pickBody() : lade.k === 'kamer' ? kamerBody() : ladePlant ? plantBody(ladePlant) : null

  const huisBlok = plan === null || !verdiep
    ? <div className="mb-2 border-4 border-dashed border-muted p-4 text-sm text-muted-foreground">
      {planJson === undefined ? 'Laden…' : planErr || (planJson ? 'Het opgeslagen grondplan is beschadigd.' : 'Nog geen grondplan.')}
    </div>
    : <>
      <div className="mb-2 flex flex-wrap gap-2">
        {!bovenaan && <Button size="sm" variant={alles ? 'default' : 'outline'} onClick={() => { setAlles(true); setPick(null) }}>Huis</Button>}
        {plan!.verdiepen.map((v, i) => <Button key={v.id} size="sm" variant={i === vd && (bovenaan || !alles) ? 'default' : 'outline'} onClick={() => { setVd(i); setAlles(false); setPick(null) }}>{v.n}</Button>)}
        <span className="ml-auto flex gap-2">
          {mijnKamer && <Button size="sm" variant="outline" onClick={() => setLade({ k: 'kamer' })}>🛋 Inrichten</Button>}
          <Button size="sm" variant="outline" onClick={() => { setBovenaan(b => !b); setPick(null) }}>{bovenaan ? '3D' : 'Plan'}</Button>
        </span>
      </div>
      <Card><CardContent className="p-2" style={{ background: '#2e2640' }}>
        {bovenaan
          ? <div className="mx-auto" style={{ maxWidth: `min(100%, calc(56svh * ${(verdiep.w + 2) / (verdiep.h + 2)}))` }}>
            <PlanView v={verdiep} owned={ownedM} me={me} eqOf={n => stats[n]?.eq ?? {}} plantHp={plantHp} alert={alert}
              sel={pick?.m?.id ?? pick?.kamer.id} onPick={p => { setPick(p); setLade(p ? { k: 'pick' } : null) }} />
          </div>
          : <div className="mx-auto max-w-2xl">
            <IsoView plan={plan!} vd={alles ? null : Math.min(vd, plan!.verdiepen.length - 1)} owned={ownedM} me={me} eqOf={n => stats[n]?.eq ?? {}}
              plantHp={plantHp} alert={alert} sel={pick?.m?.id ?? pick?.kamer.id} onPick={p => { setPick(p); setLade(p ? { k: 'pick' } : null) }}
              onFloor={i => { setVd(i); setAlles(false); setPick(null) }} />
          </div>}
      </CardContent></Card>
      <p className="mt-1 text-xs text-muted-foreground">{!bovenaan && alles ? 'Tik op een verdieping om binnen te kijken.' : 'Tik op een kamer of meubel. ! = poetsen.'}</p>
    </>

  const NAV: [Tab, string][] = [['huis', 'Huis'], ['taken', 'Taken'], ['eten', 'Eten'], ['dagboek', 'Snoekgram'], ['ik', 'Ik']]

  return (<LookContext.Provider value={looks}>
    <div className="mx-auto max-w-3xl px-3 pt-3 pb-28 sm:px-5">
      {/* HUD: smal, zodat het huis de ruimte krijgt */}
      <div className="mb-3 flex items-center gap-2 border-4 border-foreground bg-card px-2 py-1">
        <Avatar p={byName[me]} eq={my.eq} walk size={44} />
        <div className="min-w-0 flex-1">
          <h1 className="flex items-center gap-1.5 font-pixel text-lg leading-none font-bold"><img src="./icon-192.png" alt="" className="pix size-6" />Snoekstraat</h1>
          <div className="mt-1 flex items-center gap-2">
            <small className="shrink-0 font-pixel text-xs text-muted-foreground">{me} · Lv {my.lv}</small>
            <XpBar value={my.prog} className="max-w-36 flex-1" />
          </div>
        </div>
        <button aria-label={`${my.bal} snokkers, naar de winkel`} onClick={() => go('ik', 'kleerkast')}><Coin n={my.bal} /></button>
      </div>

      {/* HUIS: het poppenhuis + strook Vandaag met de gidssnoek */}
      {tab === 'huis' && <section>
        {huisBlok}
        <Vandaag items={items} />
        {plan && PLANTS.some(pl => !geplaatst.has(pl.id)) && <p className="mt-2 text-xs text-muted-foreground">Nog zonder plek in het plan: {PLANTS.filter(pl => !geplaatst.has(pl.id)).map(pl => pl.n).join(', ')}.</p>}
      </section>}

      {/* TAKEN */}
      {tab === 'taken' && <section>
        <Sub v={sub.taken} set={v => go('taken', v)} opts={[['nu', 'Nu'], ['week', 'Week'], ['planten', 'Planten'], ['kuis', 'Kuis']]} />
        {sub.taken === 'nu' && <>
          {todo.length === 0 && quests(wNu).every(q => done[qkey(q)])
            ? <p className="mb-3 border-4 border-dashed border-muted p-3 text-sm text-muted-foreground">Alles in orde. Niets heeft nu zorg nodig.</p>
            : <>
              {todo.map(({ c }) => careRow(c, c.k.startsWith('water-') ? plantTitle(c) : c.n))}
              {quests(wNu).filter(q => !done[qkey(q)] && +q.d >= +today - 864e5).map(questRow)}
            </>}
        </>}
        {sub.taken === 'week' && <>
          <div className="mb-3 flex items-center gap-3">
            <Button size="icon" aria-label="Vorige week" disabled={wk <= 0} onClick={() => setWk(w => w - 1)}>◀</Button>
            <h2 className="flex-1 text-center font-pixel text-xl font-bold">{wk === weekIdx(today) ? 'Deze week' : `Week van ${mon.getDate()} ${MON[mon.getMonth()]}`}</h2>
            <Button size="icon" aria-label="Volgende week" onClick={() => setWk(w => w + 1)}>▶</Button>
          </div>
          {quests(wk).map(questRow)}
          <p className="text-xs text-muted-foreground">Planten en poetsen hebben geen vaste dag meer: die staan bij Nu, Planten en Kuis.</p>
        </>}
        {sub.taken === 'planten' && <>
          <p className="mb-3 text-sm text-muted-foreground">Tik op een plant. De healthbar zakt elke dag; water geven kan pas als de plant het nodig heeft.</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {PLANTS.map(pl => {
              const { dn, st } = careInfo(pl)
              return <button key={pl.id} onClick={() => setLade({ k: 'plant', id: pl.id })}
                className={`flex flex-col items-center gap-1 border-4 bg-card p-1.5 ${dn ? 'border-dashed border-muted' : st.open ? 'border-foreground' : 'border-muted'}`}>
                <PixelPlant m={pl.m} cls={st.hp < 34 ? 'droop' : 'sway'} size="size-14" />
                <b className="w-full truncate font-pixel text-xs">{pl.n}</b>
                <div className="w-full px-1.5 py-1"><Progress value={st.hp} variant="retro" progressBg={hpColor(st.hp)} className="h-2 w-full" /></div>
                <small className="text-[10px] text-muted-foreground">{dn ? '✓ vandaag' : st.open ? (st.late ? 'dorst!' : 'mag nu') : 'vanaf ' + short(st.opens)}</small>
              </button>
            })}
          </div>
        </>}
        {sub.taken === 'kuis' && <>
          <p className="mb-3 text-sm text-muted-foreground">Iedereen mag alles doen, maar de beurtrol zegt wie eerst aan zet is. Afvinken met een foto, pas als het venster open is.</p>
          {CHORES.map(c => careRow(c))}
        </>}
      </section>}

      {/* ETEN */}
      {tab === 'eten' && <section>
        <Sub v={sub.eten} set={v => go('eten', v)} opts={[['vanavond', 'Vanavond'], ['week', 'Week'], ['lijst', `Lijst${opLijst ? ' · ' + opLijst : ''}`]]} />
        {sub.eten === 'vanavond' && <Eten me={me} run={guard} award={award} done={done} lijst={list} eqOf={n => stats[n]?.eq ?? {}} dagen={1} />}
        {sub.eten === 'week' && <Eten me={me} run={guard} award={award} done={done} lijst={list} eqOf={n => stats[n]?.eq ?? {}} />}
        {sub.eten === 'lijst' && <>
          <form className="mb-4 flex gap-3" onSubmit={e => { e.preventDefault(); const t = newItem.trim(); if (!t) return; guard(async () => { await addDoc(collection(db, 'lijst'), { t: t.slice(0, 80), by: me, done: false, at: Date.now() }); setNewItem('') }) }}>
            <Input value={newItem} onChange={e => setNewItem(e.target.value)} placeholder="Wat is er op?" maxLength={80} className="text-base" />
            <Button type="submit">+</Button>
          </form>
          {list.length === 0 && <p className="border-4 border-dashed border-muted p-4 text-muted-foreground">Lijst is leeg. Alles in huis!</p>}
          {[...list.filter(r => !r.done), ...list.filter(r => r.done)].map(r =>
            <div key={r.id} className={`mb-2 flex items-center gap-3 border-4 bg-card p-2 ${r.done ? 'border-dashed border-muted opacity-60' : 'border-foreground'}`}>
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
        </>}
      </section>}

      {/* DAGBOEK */}
      {tab === 'dagboek' && <section>
        <h2 className="font-pixel text-2xl font-bold">Snoekgram</h2>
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

      {/* IK */}
      {tab === 'ik' && <section>
        <Sub v={sub.ik} set={v => go('ik', v)} opts={[['huisgenoten', 'Huisgenoten'], ['kleerkast', 'Kleerkast'], ['prijzen', 'Prijzenkast'], ['instellingen', '⚙']]} />
        {sub.ik === 'huisgenoten' && <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {PEOPLE.map(p => { const s = stats[p.n]; return <Card key={p.n} className={p.n === me ? 'border-coin' : ''}>
            <CardContent className="flex flex-col items-center gap-1 p-2 text-center">
              <Avatar p={p} eq={s.eq} walk size={104} />
              <b className="font-pixel text-lg">{p.n}</b>
              <span className="font-pixel text-xs text-accent">Level {s.lv} · {s.title}</span>
              <XpBar value={s.prog} className="my-1 w-full" />
              <Coin n={s.bal} />
              <small className="text-xs text-muted-foreground">{p.away ? 'Vaak in Brussel · geen beurtrol' : `${s.earned} xp totaal`}</small>
            </CardContent>
          </Card> })}
        </div>}
        {sub.ik === 'kleerkast' && <>
          <Uiterlijk p={byName[me]} eq={my.eq} look={looks[me] ?? {}}
            save={lk => guard(async () => { await setDoc(doc(db, 'look', me), lk); setLooks(o => ({ ...o, [me]: lk })) })} />
          <h2 className="mt-6 font-pixel text-xl font-bold">Winkel</h2>
          <p className="mb-3 text-sm text-muted-foreground">Je hebt {my.bal} snokkers. Gekocht = meteen aan; tik nog eens om uit of aan te doen.</p>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
            {SHOP.map(it => {
              const own = my.owned.includes(it.id), on = my.eq[it.slot] === it.id
              return <Card key={it.id} className={on ? 'border-ok' : ''}>
                <CardContent className="flex h-full flex-col items-center gap-1 p-2 text-center">
                  <Avatar p={byName[me]} eq={{ ...my.eq, [it.slot]: it.id }} size={80} label={it.n} />
                  <b className="font-pixel text-base">{it.n}</b>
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
        </>}
        {sub.ik === 'prijzen' && <Prestaties me={me} done={done} stats={stats} lijst={list} />}
        {sub.ik === 'instellingen' && <>
          <Meldingen me={me} run={guard} say={say} />
          <div className="mt-6 flex flex-wrap gap-4">
            <Button variant="outline" onClick={() => setShowCredits(v => !v)}>Credits</Button>
            <Button variant="outline" onClick={() => signOut(auth)}>Uitloggen</Button>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">Versie van {BOUW}</p>
          {showCredits && <div className="mt-4 text-xs text-muted-foreground">
            <p className="mb-2">Interface: <a className="underline" href="https://github.com/TheOrcDev/8bitcn-ui">8bitcn/ui</a> (MIT). Personages: <a className="underline" href="https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator">Universal LPC Spritesheet Character Generator</a>, kleuren aangepast. Volledige lijst van makers en licenties (CC-BY-SA, GPL, OGA-BY, CC0) in het CREDITS-bestand van dat project. Gebruikte onderdelen:</p>
            <ul className="list-disc space-y-1 pl-5">{credits.map(c => <li key={c.f}>{c.f}: {c.a} ({c.l})</li>)}</ul>
          </div>}
        </>}
      </section>}

      {err && <p className="mt-4 text-sm text-accent">{err}</p>}

      {/* tabbalk met icoontjes en bolletjes */}
      <nav className="fixed inset-x-0 bottom-0 z-20 border-t-4 border-foreground bg-background px-2 pt-1.5 pb-[calc(0.4rem+env(safe-area-inset-bottom))]">
        <div className="mx-auto grid max-w-3xl grid-cols-5 gap-1">
          {NAV.map(([t, l]) => {
            const n = badge[t] ?? 0
            return <button key={t} onClick={() => go(t)} aria-current={tab === t ? 'page' : undefined} aria-label={n ? `${l}, ${n} open` : l}
              className={`flex min-h-12 flex-col items-center justify-center gap-0.5 border-4 ${tab === t ? 'border-coin bg-card text-coin' : 'border-transparent'}`}>
              <span className="relative flex h-[22px] items-center" aria-hidden><PixIcon n={t} />
                {n > 0 && <span className="absolute -top-1.5 -right-3.5 min-w-4 bg-accent px-0.5 text-center font-pixel text-[10px] leading-4 text-white">{n}</span>}
              </span>
              <span className="font-pixel text-[10px] font-bold sm:text-xs">{l}</span>
            </button>
          })}
        </div>
      </nav>

      <Lade open={!!lade} titel={ladeTitel} onClose={sluitLade}>{ladeBody}</Lade>

      {/* verborgen camera: opent de achtercamera op gsm, elders de bestandskiezer */}
      <input ref={camRef} type="file" accept="image/*" capture="environment" hidden
        onChange={e => { const f = e.target.files?.[0]; e.target.value = ''; if (f) withPhoto(f); else pending.current = null }} />
      {toast && <div key={toast.k} className="toast pointer-events-none fixed top-4 left-1/2 z-50 border-4 border-foreground bg-coin px-4 py-2 font-pixel text-lg font-bold text-primary-foreground">{toast.t}</div>}
    </div>
  </LookContext.Provider>)
}

// submenu: vaste rij knoppen bovenaan een tabblad, blijft staan als je scrolt
function Sub({ v, set, opts }: { v: string; set: (v: string) => void; opts: [string, string][] }) {
  return <div className="sticky top-0 z-10 -mx-3 mb-3 flex gap-1 overflow-x-auto bg-background/95 px-3 py-2 sm:-mx-5 sm:px-5" role="tablist">
    {opts.map(([k, l]) => <button key={k} role="tab" aria-selected={v === k} onClick={() => set(k)}
      className={`min-h-10 shrink-0 border-4 px-3 font-pixel text-sm font-bold ${v === k ? 'border-coin bg-card text-coin' : 'border-muted'}`}>{l}</button>)}
  </div>
}
