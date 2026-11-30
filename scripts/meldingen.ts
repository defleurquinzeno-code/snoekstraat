// Dagelijkse pushmeldingen. Draait in GitHub Actions (.github/workflows/meldingen.yml) met het
// serviceaccount; gebruikt dezelfde logica als de app (src/data.ts).
// Lokaal proberen zonder te versturen: DRY=1 node --experimental-strip-types scripts/meldingen.ts
import { PEOPLE, ROT, CHORES, PLANTS, byName, careState, quests, qkey, iso, weekIdx } from '../src/data.ts'

type Done = { by: string; pts: number; at: number }
type Menu = { kok?: string; g?: string } | null
type Aanwezig = Record<string, { s: string }>

/** Per huisgenoot de regels die in de melding komen (lege lijst = geen melding). */
export function berichten(done: Record<string, Done>, menu: Menu, aanwezig: Aanwezig, now: Date): Record<string, string[]> {
  const today = new Date(now); today.setHours(0, 0, 0, 0)
  const t = iso(today), nu = +now
  const lastOf: Record<string, Done> = {}
  for (const [key, v] of Object.entries(done)) {
    const i = key.indexOf(':'); if (i < 0) continue
    const k = key.slice(i + 1)
    if (!lastOf[k] || v.at > lastOf[k].at) lastOf[k] = v
  }
  const out: Record<string, string[]> = Object.fromEntries(PEOPLE.map(p => [p.n, []]))
  const thuis = (n: string) => (aanwezig[t + '_' + n]?.s ?? (byName[n].away ? 'weg' : 'thuis')) !== 'weg'

  // poetsen: enkel naar wie aan de beurt is, als het te laat is of uiterlijk morgen moet
  for (const c of CHORES) {
    if (done[t + ':' + c.k]) continue
    const l = lastOf[c.k], st = careState(c, l ? l.at : null, nu)
    if (!st.open) continue
    if (!st.late && +st.due - nu > 2 * 864e5) continue
    const i = l ? ROT.indexOf(l.by) : -1
    const wie = i >= 0 ? ROT[(i + 1) % ROT.length] : ROT[(c.rot ?? 0) % ROT.length]
    out[wie].push(st.late ? `🧽 ${c.n} is te laat, jij bent aan de beurt` : `🧽 ${c.n}: jij bent aan de beurt`)
  }

  // planten: dorstige planten (rood) naar iedereen die vandaag thuis is
  const dorst = PLANTS.filter(p => {
    if (done[t + ':' + p.k]) return false
    const l = lastOf[p.k], st = careState(p, l ? l.at : null, nu)
    return st.open && st.hp < 34
  }).map(p => p.n)
  if (dorst.length) for (const p of PEOPLE) if (thuis(p.n)) out[p.n].push(`💧 Dorst: ${dorst.join(', ')}`)

  // vaste quests van vandaag (vuilnis) naar wie aan de beurt is
  for (const q of quests(weekIdx(today))) {
    if (iso(q.d) !== t || !q.who || done[qkey(q)]) continue
    out[q.who].push(`🗑 ${q.t}${q.tags?.length ? ' (' + q.tags.join(', ') + ')' : ''}`)
  }

  // koken: er staat een menu voor vanavond maar nog geen kok
  if (menu && !menu.kok) for (const p of PEOPLE) if (thuis(p.n)) out[p.n].push(`🍳 Nog geen kok vanavond${menu.g ? ' (' + menu.g + ')' : ''}: +30 snokkers`)

  return out
}

async function main() {
  const dry = !!process.env.DRY
  const { initializeApp, applicationDefault } = await import('firebase-admin/app')
  const { getFirestore, FieldValue } = await import('firebase-admin/firestore')
  const { getMessaging } = await import('firebase-admin/messaging')
  initializeApp({ credential: applicationDefault(), projectId: 'snoekstraat-a15ff' })
  const db = getFirestore()

  const now = new Date(), today = new Date(now); today.setHours(0, 0, 0, 0)
  const t = iso(today)
  const done: Record<string, Done> = {}
  ;(await db.collection('klaar').get()).forEach(d => { done[d.id] = d.data() as Done })
  const menu = ((await db.doc('menu/' + t).get()).data() as Menu) ?? null
  const aanwezig: Aanwezig = {}
  ;(await db.collection('aanwezig').where('d', '==', t).get()).forEach(d => { aanwezig[d.id] = d.data() as { s: string } })
  const tokens: Record<string, string[]> = {}
  ;(await db.collection('push').get()).forEach(d => { tokens[d.id] = Array.isArray(d.data().tokens) ? d.data().tokens : [] })

  const b = berichten(done, menu, aanwezig, now)
  for (const [n, lijnen] of Object.entries(b)) {
    const tk = tokens[n] ?? []
    console.log(`${n}: ${lijnen.length} regel(s), ${tk.length} toestel(len)`)
    if (!lijnen.length || !tk.length || dry) { if (dry) console.log('  ' + lijnen.join('\n  ')); continue }
    const r = await getMessaging().sendEachForMulticast({
      tokens: tk,
      data: { title: lijnen.length === 1 ? 'Snoekstraat' : `Snoekstraat · ${lijnen.length} dingen voor jou`, body: lijnen.join('\n'), url: './', tag: 'dagelijks' },
      webpush: { headers: { Urgency: 'high', TTL: String(12 * 3600) } },
    })
    // tokens van toestellen die niet meer bestaan opruimen
    const dood = r.responses.map((x, i) => (!x.success && /not-registered|invalid-registration|invalid-argument/.test(x.error?.code ?? '') ? tk[i] : null)).filter((x): x is string => !!x)
    if (dood.length) await db.doc('push/' + n).update({ tokens: FieldValue.arrayRemove(...dood) })
    console.log(`  verstuurd: ${r.successCount} ok, ${r.failureCount} mislukt${dood.length ? `, ${dood.length} opgeruimd` : ''}`)
  }
}

if (process.argv[1]?.replace(/\\/g, '/').endsWith('scripts/meldingen.ts')) main().catch(e => { console.error(e); process.exit(1) })
