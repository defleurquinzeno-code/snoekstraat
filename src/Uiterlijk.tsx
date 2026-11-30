import { Card, CardContent } from '@/components/ui/8bit/card'
import { Button } from '@/components/ui/8bit/button'
import Avatar from './Avatar'
import type { Eq } from './Avatar'
import { HAIR, HAIR_C, SKIN, EYES, CLOTH } from './data'
import type { Look, Opt, Person } from './data'

// Je mannetje gratis aanpassen: kapsel, kleuren, ogen. Winkelitems komen er bovenop.
export default function Uiterlijk({ p, eq, look, save }: { p: Person; eq: Eq; look: Look; save: (lk: Look) => void }) {
  const set = (k: keyof Look, v?: string) => {
    const nx: Look = { ...look }
    if (v === undefined || nx[k] === v) delete nx[k]; else nx[k] = v
    save(nx)
  }
  const shopShirt = !!eq.shirt
  // het kapsel dat gelijk is aan je eigen standaard (bv. Zeno = Warrig) niet dubbel tonen
  const eigen = HAIR.find(h => h.sprite === 'hair_' + p.n)
  const row = (k: keyof Look, title: string, opts: Opt[], note?: string, std?: Opt) => (
    <div className="mb-3">
      <h3 className="mb-1 font-pixel text-base">{title}{note && <small className="ml-2 font-sans text-xs text-muted-foreground">{note}</small>}</h3>
      <div className="flex flex-wrap gap-2">
        <button aria-pressed={!look[k] || look[k] === std?.id} onClick={() => set(k)}
          className={`min-h-10 border-4 px-2 text-xs font-bold ${!look[k] || look[k] === std?.id ? 'border-coin' : 'border-muted'}`}>{std ? `${std.n} (standaard)` : 'Standaard'}</button>
        {opts.filter(o => o.id !== std?.id).map(o => {
          const on = look[k] === o.id
          return o.c
            ? <button key={o.id} title={o.n} aria-label={`${title}: ${o.n}`} aria-pressed={on} onClick={() => set(k, o.id)}
                className={`size-10 border-4 ${on ? 'border-coin' : 'border-muted'}`} style={{ background: o.c }} />
            : <button key={o.id} aria-pressed={on} onClick={() => set(k, o.id)}
                className={`min-h-10 border-4 px-2 text-xs font-bold ${on ? 'border-coin' : 'border-muted'}`}>{o.n}</button>
        })}
      </div>
    </div>
  )
  return <>
    <h2 className="mt-8 font-pixel text-2xl font-bold">Uiterlijk</h2>
    <p className="mb-4 text-sm text-muted-foreground">Gratis. Kies je kapsel en kleuren; wat je in de winkel koopt komt erbovenop.</p>
    <Card>
      <CardContent className="flex flex-col gap-4 p-3 sm:flex-row">
        {/* blijft in beeld tijdens het scrollen (net onder de submenuknoppen), zodat je elke keuze meteen ziet */}
        <div className="sticky top-14 z-[5] -mx-3 -mt-3 flex items-center justify-center gap-3 border-b-4 border-muted bg-card px-3 py-1 sm:top-16 sm:mx-0 sm:mt-0 sm:flex-col sm:self-start sm:border-b-0 sm:p-0">
          <Avatar p={p} eq={eq} look={look} walk size={110} />
          {Object.keys(look).length > 0 && <Button variant="outline" onClick={() => save({})}>Alles terug</Button>}
        </div>
        <div className="flex-1">
          {row('hair', 'Kapsel', HAIR, undefined, eigen)}
          {row('hc', 'Haarkleur', HAIR_C, eq.beard ? 'ook je baard' : undefined)}
          {row('skin', 'Huid', SKIN)}
          {row('eyes', 'Ogen', EYES)}
          {row('sc', 'T-shirt', CLOTH, shopShirt ? 'zichtbaar als je het winkelshirt uitdoet' : undefined)}
          {row('pc', 'Broek', CLOTH)}
        </div>
      </CardContent>
    </Card>
  </>
}
