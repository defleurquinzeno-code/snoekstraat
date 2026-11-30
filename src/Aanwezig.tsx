// Aanwezig: weekoverzicht van wie er mee-eet, en je eigen aanwezigheid per dag invullen.
// Leest/schrijft dezelfde aanwezig/ als Eten (zondagavond ligt de week erna vast → strafadje bij afmelden).
import { useEffect, useState } from 'react'
import { collection, onSnapshot, orderBy, query, where } from 'firebase/firestore'
import { db } from './firebase'
import { Card } from '@/components/ui/8bit/card'
import { Input } from '@/components/ui/8bit/input'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { PEOPLE, iso, addD, MON } from './data'
import { standaard, zetAanwezig, isAdje, ligtVast, lockMoment, LOCK_UUR } from './Eten'
import type { Aanwezig as A, Status } from './Eten'

const DAG = ['ma', 'di', 'wo', 'do', 'vr', 'za', 'zo']
const KEUZE: [Status, string, string][] = [['thuis', '🍽', 'Thuis'], ['laat', '⏰', 'Laat'], ['weg', '✗', 'Weg']]

type Props = { me: string; run: (fn: () => Promise<void>) => Promise<void>; eqOf: (n: string) => Eq }

export default function Aanwezig({ me, run, eqOf }: Props) {
  const today = new Date(); today.setHours(0, 0, 0, 0)
  const vandaag = iso(today)
  const [wk, setWk] = useState(0) // 0 = deze week
  const ma = addD(today, -((today.getDay() + 6) % 7) + wk * 7)
  const days = Array.from({ length: 7 }, (_, i) => addD(ma, i))
  const van = iso(days[0]), tot = iso(days[6])
  const [aw, setAw] = useState<Record<string, A>>({})

  useEffect(() => onSnapshot(query(collection(db, 'aanwezig'), where('d', '>=', van), where('d', '<=', tot), orderBy('d')),
    s => { const o: Record<string, A> = {}; s.forEach(x => { o[x.id] = x.data() as A }); setAw(o) }, () => setAw({})), [van, tot])

  const status = (n: string, d: string) => aw[d + '_' + n] ?? standaard(n, d)
  const lock = lockMoment(van)

  return <section>
    <div className="mb-2 flex items-center justify-between gap-2">
      <button className="min-h-10 px-3 font-pixel font-bold disabled:opacity-30" disabled={wk <= -4} onClick={() => setWk(w => w - 1)} aria-label="Vorige week">◀</button>
      <div className="text-center">
        <b className="block font-pixel text-lg">{wk === 0 ? 'Deze week' : wk === 1 ? 'Volgende week' : wk === -1 ? 'Vorige week' : `${ma.getDate()} ${MON[ma.getMonth()]} – ${days[6].getDate()} ${MON[days[6].getMonth()]}`}</b>
        <small className="text-xs text-muted-foreground">
          {ligtVast(van) ? '🔒 Ligt vast · afmelden = strafadje 🍺' : `Ligt vast op zondag ${lock.getDate()} ${MON[lock.getMonth()]} om ${LOCK_UUR}u`}
        </small>
      </div>
      <button className="min-h-10 px-3 font-pixel font-bold disabled:opacity-30" disabled={wk >= 7} onClick={() => setWk(w => w + 1)} aria-label="Volgende week">▶</button>
    </div>

    <Card>
      {days.map((day, i) => {
        const d = iso(day), mine = status(me, d), voorbij = d < vandaag
        const eters = PEOPLE.reduce((s, p) => { const a = status(p.n, d); return s + (a.s !== 'weg' ? 1 + a.g : 0) }, 0)
        return <div key={d} className={`border-muted px-2 py-2 ${i ? 'border-t-2' : ''} ${d === vandaag ? 'bg-coin/10' : ''} ${voorbij ? 'opacity-50' : ''}`}>
          <div className="flex items-center gap-2">
            {/* dag */}
            <div className={`w-9 shrink-0 text-center font-pixel leading-tight ${d === vandaag ? 'text-coin' : ''}`}>
              <b className="block text-sm uppercase">{DAG[i]}</b>
              <span className="text-xs">{day.getDate()}</span>
            </div>

            {/* wie eet mee */}
            <div className="flex min-w-0 flex-1 items-end">
              {/* wie weg is, staat er niet bij; wie een strafadje heeft, staat er als 🍺 */}
              {PEOPLE.filter(p => status(p.n, d).s !== 'weg' || isAdje(status(p.n, d))).map(p => {
                const a = status(p.n, d)
                const tip = `${p.n}: ${isAdje(a) ? 'strafadje 🍺' : a.s}${a.s === 'laat' && a.uur ? ' (' + a.uur + ')' : ''}${a.r ? ' – ' + a.r : ''}`
                if (isAdje(a)) return <div key={p.n} className="flex h-11 w-9 items-center justify-center text-2xl" title={tip} aria-label={tip}>🍺</div>
                return <div key={p.n} className="relative flex w-9 flex-col items-center" title={tip}>
                  <Avatar p={p} eq={eqOf(p.n)} size={44} label={tip} />
                  {a.s === 'laat' && <span className="font-pixel text-[10px] leading-none text-coin">{a.uur || '⏰'}</span>}
                  {a.g > 0 && <span className="absolute top-0 right-0 font-pixel text-[10px] leading-none text-coin">+{a.g}</span>}
                </div>
              })}
              {eters === 0 && <span className="self-center text-sm text-muted-foreground">Niemand thuis</span>}
            </div>
            {eters > 0 && <span className="shrink-0 font-pixel text-sm font-bold">{eters} 🍽</span>}

            {/* mijn keuze */}
            {!voorbij && <div className="flex shrink-0" role="group" aria-label={`Ik op ${DAG[i]} ${day.getDate()}`}>
              {KEUZE.map(([s, icoon, label]) => <button key={s} aria-label={label} aria-pressed={mine.s === s} title={label}
                onClick={() => mine.s !== s && run(() => zetAanwezig(me, mine, { s }))}
                className={`-ml-0.5 h-9 w-9 border-2 text-base first:ml-0 ${mine.s === s ? 'z-10 border-foreground bg-coin text-primary-foreground' : 'border-muted'}`}>{icoon}</button>)}
            </div>}
          </div>

          {/* bij laat: uur invullen */}
          {!voorbij && mine.s === 'laat' && <label className="mt-1.5 ml-11 flex items-center gap-2 text-sm">Thuis rond
            <Input type="time" defaultValue={mine.uur ?? ''} key={d + (mine.uur ?? '')} className="h-8 w-28 text-base"
              onBlur={e => { const v = e.target.value; if (v !== (mine.uur ?? '')) run(() => zetAanwezig(me, mine, { uur: v })) }} />
          </label>}
        </div>
      })}
    </Card>
    <p className="mt-2 text-xs text-muted-foreground">Wie weg is, staat er niet bij · ⏰ = later thuis · 🍺 = strafadje. Reden en gasten zet je bij Vanavond of Week.</p>
  </section>
}
