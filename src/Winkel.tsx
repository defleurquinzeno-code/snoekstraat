// Kledingwinkel met afdelingen (T-shirts, Truien, Jassen, Broeken, Schoenen, Accessoires).
// Kopen = meteen aan; nog eens tikken = uit of weer aan. Alles komt in kast/{Naam}.
import { useState } from 'react'
import { doc, setDoc } from 'firebase/firestore'
import { db } from './firebase'
import { Button } from '@/components/ui/8bit/button'
import { Card, CardContent } from '@/components/ui/8bit/card'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { SHOP, CATS, type Cat, type Person } from './data'

type Mijn = { bal: number; owned: string[]; eq: Eq; meubels: Record<string, number> }

export default function Winkel({ me, p, my, run, say }: { me: string; p: Person; my: Mijn; run: (fn: () => Promise<void>) => Promise<void>; say: (t: string) => void }) {
  const [cat, setCat] = useState<Cat>('tshirt')
  const [alleenBetaalbaar, setAlleen] = useState(false)
  const lijst = SHOP.filter(it => it.cat === cat && (!alleenBetaalbaar || my.owned.includes(it.id) || it.p <= my.bal))

  const kies = (id: string) => run(async () => {
    const it = SHOP.find(x => x.id === id); if (!it) return
    const own = my.owned.includes(it.id), on = my.eq[it.slot] === it.id
    const owned = [...my.owned], eq = { ...my.eq }
    if (!own) { if (my.bal < it.p) return; owned.push(it.id); eq[it.slot] = it.id; say(`${it.n} gekocht!`) }
    else if (on) delete eq[it.slot]; else eq[it.slot] = it.id
    // volledig document schrijven: de regels verwachten owned + eq (+ meubels)
    await setDoc(doc(db, 'kast', me), { owned, eq, meubels: my.meubels })
  })

  return <>
    <h2 className="mt-6 font-pixel text-xl font-bold">Winkel</h2>
    <p className="mb-2 text-sm text-muted-foreground">Je hebt {my.bal} snokkers. Gekocht = meteen aan; tik nog eens om uit of aan te doen.</p>
    {/* afdelingen */}
    <div className="-mx-3 mb-2 flex gap-1 overflow-x-auto px-3 pb-1 sm:-mx-5 sm:px-5" role="tablist" aria-label="Afdelingen">
      {CATS.map(([k, l]) => {
        const n = SHOP.filter(it => it.cat === k), heb = n.filter(it => my.owned.includes(it.id)).length
        return <button key={k} role="tab" aria-selected={cat === k} onClick={() => setCat(k)}
          className={`min-h-10 shrink-0 border-4 px-2 font-pixel text-xs font-bold ${cat === k ? 'border-coin bg-card text-coin' : 'border-muted'}`}>
          {l} <span className="opacity-70">{heb}/{n.length}</span>
        </button>
      })}
    </div>
    <label className="mb-3 flex items-center gap-2 text-sm text-muted-foreground">
      <input type="checkbox" checked={alleenBetaalbaar} onChange={e => setAlleen(e.target.checked)} className="size-4 accent-[var(--color-coin,#ffd23f)]" />
      Enkel wat ik kan betalen
    </label>
    {lijst.length === 0 && <p className="border-4 border-dashed border-muted p-3 text-sm text-muted-foreground">Nog niets betaalbaar in deze afdeling. Tijd om te poetsen!</p>}
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
      {lijst.map(it => {
        const own = my.owned.includes(it.id), on = my.eq[it.slot] === it.id
        return <Card key={it.id} className={on ? 'border-ok' : ''}>
          <CardContent className="flex h-full flex-col items-center gap-1 p-2 text-center">
            <Avatar p={p} eq={{ ...my.eq, [it.slot]: it.id }} size={80} label={it.n} />
            <b className="font-pixel text-base leading-tight">{it.n}</b>
            <small className="min-h-8 text-xs text-muted-foreground">{it.d}</small>
            <Button className="mt-auto" variant={own ? 'outline' : 'default'} disabled={!own && my.bal < it.p} onClick={() => kies(it.id)}>
              {own ? (on ? 'Uitdoen' : 'Aandoen') : `Koop · ${it.p}`}
            </Button>
          </CardContent>
        </Card>
      })}
    </div>
  </>
}
