// Eten: aanwezigheid per avond + weekmenu (wie kookt, wie eet mee, recept, ingrediënten naar de lijst)
import { useEffect, useState } from 'react'
import { addDoc, collection, deleteDoc, deleteField, doc, onSnapshot, orderBy, query, setDoc, updateDoc, where } from 'firebase/firestore'
import { db } from './firebase'
import { Button } from '@/components/ui/8bit/button'
import { Card, CardContent } from '@/components/ui/8bit/card'
import { Input } from '@/components/ui/8bit/input'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { PEOPLE, byName, iso, addD, fmt } from './data'

// aanwezig/{datum}_{Naam}: zonder document = standaard (thuis; Tymen standaard weg, want vaak in Brussel)
export type Status = 'thuis' | 'laat' | 'weg'
export type Aanwezig = { d: string; by: string; s: Status; uur?: string; r?: string; g: number; at: number; vast?: Status }
// menu/{datum}: gerecht, receptlink (bv. Foodbag), ingrediënten, vrijwillige kok
// ing = ingrediënten als één tekst, één per lijn (max 3000 tekens, zo controleerbaar in de regels)
export type Menu = { d: string; g: string; url?: string; ing: string; kok?: string; by: string; at: number }
const ingLines = (s: string) => s.split('\n').map(x => x.trim()).filter(Boolean)
export const KOOK_PTS = 30
const DAGEN = 7
const S_LABEL: Record<Status, string> = { thuis: 'Thuis', laat: 'Laat', weg: 'Weg' }
const S_ICON: Record<Status, string> = { thuis: '🍽', laat: '⏰', weg: '✗' }

export function standaard(n: string, d: string): Aanwezig {
  return { d, by: n, s: byName[n]?.away ? 'weg' : 'thuis', g: 0, at: 0 }
}

// Op zondagavond (LOCK_UUR) ligt de week erna vast. Wie daarna van thuis/laat naar weg gaat,
// krijgt een strafadje (een pintje atten). `vast` = de status op het moment van vastleggen;
// die wordt bij de eerste wijziging na het vastleggen mee bewaard en blijft daarna staan (regels).
export const LOCK_UUR = 20
export function lockMoment(d: string) {
  const [y, m, dd] = d.split('-').map(Number), x = new Date(y, m - 1, dd)
  x.setDate(x.getDate() - ((x.getDay() + 6) % 7) - 1) // zondag vóór die week
  x.setHours(LOCK_UUR, 0, 0, 0)
  return x
}
export const ligtVast = (d: string) => Date.now() >= +lockMoment(d)
export const vastStatus = (a: Aanwezig): Status => a.vast ?? a.s
export const isAdje = (a: Aanwezig) => ligtVast(a.d) && vastStatus(a) !== 'weg' && a.s === 'weg'

// eigen aanwezigheid bewaren (ook gebruikt door het Bord)
export async function zetAanwezig(me: string, cur: Aanwezig, patch: Partial<Aanwezig>) {
  const d = cur.d, next: Aanwezig = { ...cur, ...patch, d, by: me, at: Date.now() }
  const lock = ligtVast(d)
  if (lock && next.s === 'weg' && cur.s !== 'weg' && vastStatus(cur) !== 'weg'
    && !confirm('🔒 Deze week ligt al vast.\nAfmelden = strafadje: een pintje atten! 🍺\n\nToch afmelden?')) return
  // velden die niet bij de status horen weglaten
  const out: Record<string, unknown> = { d, by: me, s: next.s, g: Math.max(0, Math.min(10, next.g || 0)), at: next.at }
  if (next.s === 'laat' && next.uur) out.uur = next.uur
  if (next.s !== 'thuis' && next.r) out.r = next.r.slice(0, 80)
  if (cur.vast) out.vast = cur.vast
  else if (lock) out.vast = cur.s // eerste wijziging na het vastleggen: de oude status was de vastgelegde
  await setDoc(doc(db, 'aanwezig', d + '_' + me), out)
}

type Props = {
  me: string
  run: (fn: () => Promise<void>) => Promise<void>
  award: (key: string, pts: number, t: string) => Promise<void>
  done: Record<string, { by: string }>
  lijst: { t: string; done?: boolean }[]
  eqOf: (n: string) => Eq
  dagen?: number // 1 = enkel vanavond (submenu Eten > Vanavond), standaard de hele week
}

export default function Eten({ me, run, award, done, lijst, eqOf, dagen = DAGEN }: Props) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const van = iso(today)
  const [aw, setAw] = useState<Record<string, Aanwezig>>({})
  const [menu, setMenu] = useState<Record<string, Menu>>({})
  const [edit, setEdit] = useState<string | null>(null)
  // enkel vanavond staat standaard open; andere dagen zijn een compacte regel die je openklikt
  const [open, setOpen] = useState<Set<string>>(() => new Set())
  const toggle = (d: string) => setOpen(o => { const n = new Set(o); if (n.has(d)) n.delete(d); else n.add(d); return n })

  useEffect(() => {
    const u1 = onSnapshot(query(collection(db, 'aanwezig'), where('d', '>=', van), orderBy('d')),
      s => { const o: Record<string, Aanwezig> = {}; s.forEach(x => { o[x.id] = x.data() as Aanwezig }); setAw(o) }, () => setAw({}))
    const u2 = onSnapshot(query(collection(db, 'menu'), where('d', '>=', van), orderBy('d')),
      s => { const o: Record<string, Menu> = {}; s.forEach(x => { o[x.id] = x.data() as Menu }); setMenu(o) }, () => setMenu({}))
    return () => { u1(); u2() }
  }, [van])

  const status = (n: string, d: string) => aw[d + '_' + n] ?? standaard(n, d)
  const zet = (d: string, patch: Partial<Aanwezig>) => zetAanwezig(me, status(me, d), patch)

  const days = Array.from({ length: dagen }, (_, i) => addD(today, i))
  return <section>
    {dagen > 1 && <p className="mb-3 text-sm text-muted-foreground">Tik op een dag om hem te openen. Vrijwillig koken: +{KOOK_PTS} snokkers als je na het eten afvinkt.</p>}
    {days.map((day, i) => {
      const d = iso(day), m = menu[d], mine = status(me, d)
      const eters = PEOPLE.filter(p => status(p.n, d).s !== 'weg')
      const gasten = PEOPLE.reduce((a, p) => a + (status(p.n, d).s !== 'weg' ? status(p.n, d).g : 0), 0)
      const kok = m?.kok ? byName[m.kok] : null
      const kookKey = d + ':koken', gekookt = done[kookKey]
      const dicht = i > 0 && !open.has(d) && edit !== d
      const kop = <div className="flex items-baseline justify-between gap-2">
        <h3 className="font-pixel text-lg font-bold">{i === 0 ? 'Vanavond' : fmt(day)}</h3>
        <span className="font-pixel text-sm text-coin">{eters.length + gasten} {eters.length + gasten === 1 ? 'eter' : 'eters'}{i > 0 && <span className="ml-2 text-foreground">{dicht ? '▾' : '▴'}</span>}</span>
      </div>
      if (dicht) return <Card key={d} className="mb-3">
        <button className="block w-full p-3 text-left" aria-expanded={false} onClick={() => toggle(d)}>
          {kop}
          <span className="mt-1 flex gap-2 text-sm">
            <span className="min-w-0 flex-1 truncate">{m?.g || <span className="text-muted-foreground">Nog geen gerecht</span>}{' · '}{kok ? <b>{kok.n} kookt</b> : <span className="text-muted-foreground">geen kok</span>}</span>
            <span className={mine.s === 'weg' ? 'text-muted-foreground' : mine.s === 'laat' ? 'text-coin' : ''}>Ik: {S_LABEL[mine.s]}{mine.g > 0 && mine.s !== 'weg' ? ` +${mine.g}` : ''}</span>
          </span>
        </button>
      </Card>
      return <Card key={d} className={`mb-3 ${i === 0 ? 'border-coin' : ''}`}>
        <CardContent className="flex flex-col gap-3 p-3">
          {i > 0 ? <button className="text-left" aria-expanded onClick={() => toggle(d)}>{kop}</button> : kop}

          {/* menu */}
          {edit === d
            ? <MenuForm d={d} m={m} me={me} lijst={lijst} run={run} close={() => setEdit(null)} />
            : <div className="flex items-start gap-2">
              <div className="min-w-0 flex-1">
                <b className="block">{m?.g || <span className="text-muted-foreground">Nog geen gerecht</span>}</b>
                {m?.url && <a className="text-sm text-coin underline" href={m.url} target="_blank" rel="noreferrer">Recept ↗</a>}
                {m && ingLines(m.ing ?? '').length > 0 && <small className="block text-muted-foreground">{ingLines(m.ing ?? '').length} ingrediënten</small>}
              </div>
              <Button size="sm" variant="outline" onClick={() => setEdit(d)}>{m?.g ? 'Wijzig' : 'Kies gerecht'}</Button>
            </div>}

          {/* kok */}
          <div className="flex flex-wrap items-center gap-2">
            {kok ? <><Avatar p={kok} eq={eqOf(kok.n)} size={40} /><span className="flex-1 text-sm"><b>{kok.n}</b> kookt</span></>
              : <span className="flex-1 text-sm text-muted-foreground">Nog geen kok</span>}
            {!m?.kok && <Button size="sm" onClick={() => run(async () => {
              if (m) await updateDoc(doc(db, 'menu', d), { kok: me, by: me, at: Date.now() })
              else await setDoc(doc(db, 'menu', d), { d, g: '', ing: '', kok: me, by: me, at: Date.now() })
            })}>Ik kook! +{KOOK_PTS}</Button>}
            {m?.kok === me && !gekookt && i === 0 && <Button size="sm" onClick={() => run(() => award(kookKey, KOOK_PTS, 'Gekookt: ' + (m.g || 'avondeten')))}>Gekookt ✓</Button>}
            {m?.kok === me && !gekookt && <Button size="sm" variant="outline" onClick={() => run(() => updateDoc(doc(db, 'menu', d), { kok: deleteField(), by: me, at: Date.now() }))}>Toch niet</Button>}
            {gekookt && <span className="font-pixel text-sm text-coin">Gekookt door {gekookt.by} ✓</span>}
          </div>

          {/* wie eet mee */}
          <div className="flex flex-wrap gap-1.5">
            {PEOPLE.map(p => { const a = status(p.n, d); return <div key={p.n} title={a.r || S_LABEL[a.s]}
              className={`flex items-center gap-1 border-2 pr-1.5 text-xs ${a.s === 'weg' ? 'border-dashed border-muted opacity-50' : a.s === 'laat' ? 'border-coin' : 'border-foreground'}`}>
              <Avatar p={p} eq={eqOf(p.n)} size={24} />
              <span>{p.n}{a.s !== 'thuis' && ' ' + S_ICON[a.s]}{isAdje(a) && ' 🍺'}{a.s === 'laat' && a.uur ? ' ' + a.uur : ''}{a.g > 0 && a.s !== 'weg' ? ` +${a.g}` : ''}</span>
            </div> })}
          </div>
          {PEOPLE.some(p => status(p.n, d).s === 'laat') && <small className="-mt-1 text-xs text-coin">Bord opzijzetten voor: {PEOPLE.filter(p => status(p.n, d).s === 'laat').map(p => p.n + (status(p.n, d).uur ? ` (${status(p.n, d).uur})` : '')).join(', ')}</small>}
          {PEOPLE.some(p => status(p.n, d).s === 'weg' && status(p.n, d).r) && <small className="-mt-1 text-xs text-muted-foreground">{PEOPLE.filter(p => status(p.n, d).s === 'weg' && status(p.n, d).r).map(p => `${p.n}: ${status(p.n, d).r}`).join(' · ')}</small>}

          {/* mijn aanwezigheid */}
          <div className="border-t-2 border-muted pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-sm font-bold">Ik:</span>
              {(['thuis', 'laat', 'weg'] as Status[]).map(s =>
                <Button key={s} size="sm" variant={mine.s === s ? 'default' : 'outline'} aria-pressed={mine.s === s}
                  onClick={() => run(() => zet(d, { s }))}>{S_LABEL[s]}</Button>)}
              {mine.s !== 'weg' && <span className="ml-auto flex items-center gap-1 text-sm">
                Gasten
                <Button size="sm" variant="outline" aria-label="Gast minder" disabled={mine.g <= 0} onClick={() => run(() => zet(d, { g: mine.g - 1 }))}>−</Button>
                <b className="w-4 text-center font-pixel">{mine.g}</b>
                <Button size="sm" variant="outline" aria-label="Gast meer" disabled={mine.g >= 10} onClick={() => run(() => zet(d, { g: mine.g + 1 }))}>+</Button>
              </span>}
            </div>
            {ligtVast(d) && <small className="mt-1 block text-xs text-muted-foreground">🔒 Ligt vast sinds zondag {LOCK_UUR}u{isAdje(mine) ? <b className="text-coin"> · strafadje: pintje atten 🍺</b> : vastStatus(mine) !== 'weg' ? ' · afmelden = strafadje 🍺' : ''}</small>}
            {mine.s === 'laat' && <label className="mt-2 flex items-center gap-2 text-sm">Thuis rond
              <Input type="time" defaultValue={mine.uur ?? ''} key={d + 'uur' + (mine.uur ?? '')} className="w-32 text-base"
                onBlur={e => { const v = e.target.value; if (v !== (mine.uur ?? '')) run(() => zet(d, { uur: v })) }} />
            </label>}
            {mine.s !== 'thuis' && <Input placeholder={mine.s === 'weg' ? 'Reden (optioneel), bv. etentje, Brussel' : 'Reden (optioneel), bv. training'} maxLength={80}
              defaultValue={mine.r ?? ''} key={d + 'r' + (mine.r ?? '')} className="mt-2 text-base"
              onBlur={e => { const v = e.target.value.trim(); if (v !== (mine.r ?? '')) run(() => zet(d, { r: v })) }} />}
          </div>
        </CardContent>
      </Card>
    })}
  </section>
}

function MenuForm({ d, m, me, lijst, run, close }: { d: string; m?: Menu; me: string; lijst: { t: string; done?: boolean }[]; run: Props['run']; close: () => void }) {
  const [g, setG] = useState(m?.g ?? '')
  const [url, setUrl] = useState(m?.url ?? '')
  const [ing, setIng] = useState(m?.ing ?? '')
  const lines = () => ingLines(ing).slice(0, 40).map(s => s.slice(0, 80))
  const okUrl = !url.trim() || /^https:\/\/\S+$/.test(url.trim())
  const save = () => run(async () => {
    const out: Record<string, unknown> = { d, g: g.trim().slice(0, 80), ing: lines().join('\n').slice(0, 3000), by: me, at: Date.now() }
    if (url.trim()) out.url = url.trim().slice(0, 300)
    if (m?.kok) out.kok = m.kok
    await setDoc(doc(db, 'menu', d), out)
    close()
  })
  // ingrediënten op de boodschappenlijst zetten (zonder dubbels van wat er al op staat)
  const toList = () => run(async () => {
    const have = new Set(lijst.filter(r => !r.done).map(r => r.t.toLowerCase()))
    let n = 0
    for (const t of lines()) if (!have.has(t.toLowerCase())) { await addDoc(collection(db, 'lijst'), { t, by: me, done: false, at: Date.now() }); n++ }
    alertN(n)
  })
  const [msg, setMsg] = useState('')
  const alertN = (n: number) => setMsg(n ? `${n} op de lijst gezet` : 'Alles staat al op de lijst')
  return <div className="flex flex-col gap-2">
    <Input value={g} onChange={e => setG(e.target.value)} placeholder="Gerecht, bv. Thaise curry" maxLength={80} className="text-base" />
    <Input value={url} onChange={e => setUrl(e.target.value)} placeholder="Link naar het recept (Foodbag), optioneel" maxLength={300} className="text-base" inputMode="url" />
    {!okUrl && <small className="text-xs text-accent">De link moet beginnen met https://</small>}
    <textarea value={ing} onChange={e => setIng(e.target.value)} rows={5} placeholder={'Ingrediënten, één per lijn\n2 uien\n400 g kip'}
      className="border-4 border-foreground bg-background p-2 text-base" />
    {msg && <small className="text-xs text-coin">{msg}</small>}
    <div className="flex flex-wrap gap-2">
      <Button size="sm" disabled={!okUrl} onClick={save}>Opslaan</Button>
      <Button size="sm" variant="outline" disabled={lines().length === 0} onClick={toList}>Op boodschappenlijst</Button>
      <Button size="sm" variant="outline" onClick={close}>Annuleer</Button>
      {m && (!m.kok || m.kok === me) && <Button size="sm" variant="outline" className="ml-auto" onClick={() => run(async () => { await deleteDoc(doc(db, 'menu', d)); close() })}>Wis</Button>}
    </div>
  </div>
}
