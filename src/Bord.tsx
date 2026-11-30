// Bord: de aanwezigheidslijst van het whiteboard in de keuken, maar met de avatars.
// Rijen = huisgenoten, kolommen = maandag t.e.m. zondag. Leest dezelfde aanwezig/ en menu/ als Eten.
import { useEffect, useState } from 'react'
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from './firebase'
import { Card, CardContent } from '@/components/ui/8bit/card'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { PEOPLE, iso, addD, MON } from './data'
import { standaard, zetAanwezig } from './Eten'
import type { Aanwezig, Menu, Status } from './Eten'

const KOP = ['MA', 'DI', 'WOE', 'DO', 'VRIJ', 'ZAT', 'ZON']
const VOLGENDE: Record<Status, Status> = { thuis: 'laat', laat: 'weg', weg: 'thuis' }
const COLS = { gridTemplateColumns: '44px repeat(7, minmax(0, 1fr)) 26px' }

type Props = { me: string; run: (fn: () => Promise<void>) => Promise<void>; eqOf: (n: string) => Eq }

export default function Bord({ me, run, eqOf }: Props) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const vandaag = iso(today)
  const [wk, setWk] = useState(0) // 0 = deze week
  const ma = addD(today, -((today.getDay() + 6) % 7) + wk * 7)
  const days = Array.from({ length: 7 }, (_, i) => addD(ma, i))
  const van = iso(days[0]), tot = iso(days[6])
  const [aw, setAw] = useState<Record<string, Aanwezig>>({})
  const [menu, setMenu] = useState<Record<string, Menu>>({})

  useEffect(() => {
    const q = (c: string) => query(collection(db, c), where('d', '>=', van), where('d', '<=', tot), orderBy('d'))
    const u1 = onSnapshot(q('aanwezig'), s => { const o: Record<string, Aanwezig> = {}; s.forEach(x => { o[x.id] = x.data() as Aanwezig }); setAw(o) }, () => setAw({}))
    const u2 = onSnapshot(q('menu'), s => { const o: Record<string, Menu> = {}; s.forEach(x => { o[x.id] = x.data() as Menu }); setMenu(o) }, () => setMenu({}))
    return () => { u1(); u2() }
  }, [van, tot])

  const status = (n: string, d: string) => aw[d + '_' + n] ?? standaard(n, d)
  const thuis = (a: Aanwezig) => a.s !== 'weg'
  // vroegere dagen kun je niet meer aanpassen; max. 7 weken vooruit (regels: 60 dagen)
  const magZetten = (d: string) => d >= vandaag

  const avonden = (n: string) => days.filter(day => thuis(status(n, iso(day)))).length
  const meest = Math.max(...PEOPLE.map(p => avonden(p.n)))

  return <section>
    <div className="mb-3 flex items-center justify-between gap-2">
      <button className="min-h-10 border-4 border-muted px-3 font-pixel font-bold disabled:opacity-30" disabled={wk <= -4} onClick={() => setWk(w => w - 1)} aria-label="Vorige week">◀</button>
      <div className="text-center">
        <b className="block font-pixel text-lg">{wk === 0 ? 'Deze week' : wk === 1 ? 'Volgende week' : wk === -1 ? 'Vorige week' : `Week van ${ma.getDate()} ${MON[ma.getMonth()]}`}</b>
        <small className="text-xs text-muted-foreground">{ma.getDate()} {MON[ma.getMonth()]} – {days[6].getDate()} {MON[days[6].getMonth()]}</small>
      </div>
      <button className="min-h-10 border-4 border-muted px-3 font-pixel font-bold disabled:opacity-30" disabled={wk >= 7} onClick={() => setWk(w => w + 1)} aria-label="Volgende week">▶</button>
    </div>

    <Card className="mb-3">
      <CardContent className="p-1.5 sm:p-3">
        {/* kop: dagen */}
        <div className="grid items-end border-b-4 border-foreground pb-1" style={COLS}>
          <span />
          {days.map((day, i) => { const d = iso(day); return <div key={d} className={`text-center font-pixel leading-tight ${d === vandaag ? 'text-coin' : d < vandaag ? 'text-muted-foreground' : ''}`}>
            <b className="block text-[11px] sm:text-sm">{KOP[i]}</b>
            <span className="text-[10px] sm:text-xs">{day.getDate()}</span>
          </div> })}
          <b className="text-center font-pixel text-[11px] sm:text-sm" title="Avonden thuis deze week">#</b>
        </div>

        {/* rijen: huisgenoten */}
        {PEOPLE.map(p => {
          const n = avonden(p.n)
          return <div key={p.n} className={`grid items-center border-b-2 border-muted py-1 ${p.n === me ? 'bg-coin/10' : ''}`} style={COLS}>
            <div className="flex flex-col items-center">
              <Avatar p={p} eq={eqOf(p.n)} size={34} />
              <span className="max-w-full truncate font-pixel text-[9px] leading-none sm:text-xs">{p.n}</span>
            </div>
            {days.map(day => {
              const d = iso(day), a = status(p.n, d), kookt = menu[d]?.kok === p.n
              const eigen = p.n === me && magZetten(d)
              const inhoud = <>
                {a.s === 'weg'
                  ? <span className="font-pixel text-lg leading-none text-muted-foreground/60">·</span>
                  : <Avatar p={p} eq={eqOf(p.n)} size={30} walk={d === vandaag} />}
                {a.s === 'laat' && <span className="font-pixel text-[9px] leading-none text-coin">{a.uur || '⏰'}</span>}
                {kookt && <span className="absolute top-0 right-0 text-[11px] leading-none" title={`${p.n} kookt`}>🍳</span>}
                {a.g > 0 && a.s !== 'weg' && <span className="absolute bottom-0 left-0 bg-coin px-0.5 font-pixel text-[9px] leading-none text-primary-foreground">+{a.g}</span>}
              </>
              const cls = `relative flex h-12 flex-col items-center justify-center border-l-2 border-muted/50 ${d === vandaag ? 'bg-coin/15' : ''} ${d < vandaag ? 'opacity-50' : ''}`
              const tip = `${p.n}, ${KOP[(day.getDay() + 6) % 7].toLowerCase()} ${day.getDate()}: ${a.s === 'laat' ? 'laat' + (a.uur ? ' (' + a.uur + ')' : '') : a.s}${a.r ? ' – ' + a.r : ''}${kookt ? ', kookt' : ''}`
              return eigen
                ? <button key={d} className={cls + ' active:scale-90'} title={tip} aria-label={tip + '. Tik om te wijzigen'}
                  onClick={() => run(() => zetAanwezig(me, a, { s: VOLGENDE[a.s] }))}>{inhoud}</button>
                : <div key={d} className={cls} title={tip}>{inhoud}</div>
            })}
            <span className={`text-center font-pixel text-sm font-bold ${n === meest && n > 0 ? 'text-coin' : ''}`} title={`${n} avonden thuis`}>{n}{n === meest && n > 0 && <span className="block text-[10px] leading-none">👑</span>}</span>
          </div>
        })}

        {/* voet: aantal eters per avond */}
        <div className="grid items-center pt-1" style={COLS}>
          <span className="text-center text-sm" title="Eters (met gasten)">🍽</span>
          {days.map(day => {
            const d = iso(day), e = PEOPLE.reduce((s, p) => { const a = status(p.n, d); return s + (thuis(a) ? 1 + a.g : 0) }, 0)
            return <b key={d} className={`text-center font-pixel text-sm ${d === vandaag ? 'text-coin' : d < vandaag ? 'text-muted-foreground' : ''}`}>{e}</b>
          })}
          <span />
        </div>
      </CardContent>
    </Card>

    <p className="text-xs text-muted-foreground">
      Avatar = thuis · <span className="text-coin">⏰/uur</span> = later thuis (bord opzij) · <b>·</b> = weg · 🍳 = kookt · +1 = gast · 👑 = meeste avonden thuis.
      Tik op je eigen vakje om te wisselen: thuis → laat → weg. Uur, reden en gasten zet je bij Vanavond of Week.
    </p>
  </section>
}
