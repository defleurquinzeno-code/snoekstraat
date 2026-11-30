// Huisgenoten: h = SHA-256 van het Google-adres waarmee ze inloggen
export type Person = { n: string; c: string; eyes: string; h: string; away?: boolean }
export const PEOPLE: Person[] = [
  { n: 'Zeno', c: '#ff6b4a', eyes: 'brown', h: '32d4ebdc6475e52887dabf8cc42af9cb700e714c370bd9c99acda1aa5b6c278b' },
  { n: 'Louis', c: '#3fd0b6', eyes: 'blue', h: '8ce2028a0724aff3947758a6d1bb9727f44337876a8628653bd51c8c3af235d3' },
  { n: 'Gaetan', c: '#ffb703', eyes: 'brown', h: 'b88e95fea1b30a5cc0b82818307a70902eea986b77e5209257b48103f519aefd' },
  { n: 'Tymen', c: '#b48cff', eyes: 'green', h: '28e2f49c2147970d1a404951f0a8dedadd4904c8d602950c5ba9045c77d5c586', away: true },
]
export const ROT = ['Zeno', 'Louis', 'Gaetan'] // Tymen woont vaak in Brussel: geen beurtrol
export const byName = Object.fromEntries(PEOPLE.map(p => [p.n, p])) as Record<string, Person>
// adressen staan niet leesbaar in de code: enkel hun SHA-256-vingerafdruk
export async function nameForEmail(e?: string | null) {
  if (!e) return null
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(e.toLowerCase()))
  const h = [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('')
  return PEOPLE.find(p => p.h === h)?.n ?? null
}

export const START = new Date(2026, 10, 30) // maandag 30 nov 2026 = week 0

// IVAGO ophaalkalender Snoekstraat (zone Z4B), donderdag = ophaling
export const IVAGO: Record<string, string[]> = {
  '2026-12-03': ['GFT', 'PMD', 'REST'], '2026-12-10': ['PAPIER', 'GLAS', 'PMD', 'REST'], '2026-12-17': ['GFT', 'PMD', 'REST'],
  '2026-12-24': ['PMD', 'REST'], '2026-12-31': ['GFT', 'PMD', 'REST'], '2027-01-07': ['PMD', 'REST'],
  '2027-01-14': ['GFT', 'PMD', 'REST', 'KERSTBOMEN'], '2027-01-21': ['PAPIER', 'GLAS', 'PMD', 'REST'], '2027-01-28': ['GFT', 'PMD', 'REST'],
  '2027-02-04': ['PMD', 'REST'], '2027-02-11': ['GFT', 'PMD', 'REST'], '2027-02-18': ['PAPIER', 'GLAS', 'PMD', 'REST'],
  '2027-02-25': ['GFT', 'PMD', 'REST'], '2027-03-04': ['PMD', 'REST'], '2027-03-11': ['GFT', 'PMD', 'REST'],
  '2027-03-18': ['PAPIER', 'GLAS', 'PMD', 'REST'], '2027-03-25': ['GFT', 'PMD', 'REST'],
}
export const WASTE: Record<string, { l: string; c: string }> = {
  REST: { l: 'Rest', c: '#555' }, PMD: { l: 'PMD', c: '#1f6fd1' }, GFT: { l: 'GFT', c: '#2f9d3a' },
  PAPIER: { l: 'Papier', c: '#b07a2a' }, GLAS: { l: 'Glas', c: '#6b8a9b' }, KERSTBOMEN: { l: 'Kerstboom', c: '#1b6b3a' },
}
const CLEAN = ['Badkamer + toilet', 'Keuken: aanrecht, kookplaat, spoelbak', 'Vloeren: stofzuigen + dweilen']
const MONTHLY = ['Koelkast leeg + uitkuisen', 'Microgolf + oven', 'Filters dampkap/vaatwasser + afvoeren']

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addD = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
export const MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
export const fmt = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`
export const weekIdx = (d: Date) => Math.floor(Math.round((+d - +START) / 864e5) / 7)

export type Quest = { d: Date; k: string; t: string; s: string; pts: number; who?: string; tags?: string[] }
export function quests(w: number): Quest[] {
  const mon = addD(START, w * 7), wed = addD(mon, 2), thu = addD(mon, 3), sat = addD(mon, 5), sun = addD(mon, 6)
  const o: Quest[] = []
  if (w === 0) o.push({ d: addD(mon, 1), k: 'bonsai-redden', t: 'Red de bonsai', s: 'Krastest, dan 10–15 min dompelen', pts: 20 })
  const g = IVAGO[iso(thu)]
  o.push({ d: wed, k: 'vuilnis', t: 'Vuilnis buiten', s: g ? 'IVAGO haalt donderdag op' : 'Kalender na maart: check ivago.be', tags: g ?? [], who: ROT[w % 3], pts: 15 })
  o.push({ d: wed, k: 'bonsai', t: 'Bonsai checken', s: 'Droog? Dompelen.', pts: 5 })
  if (w % 2 === 0) CLEAN.forEach((c, i) => o.push({ d: sat, k: 'poets' + i, t: c, s: 'Poetsbeurt', who: ROT[(i + w / 2) % 3], pts: 25 }))
  if (sat.getDate() <= 7) {
    const m = (sat.getFullYear() - 2026) * 12 + sat.getMonth() - 11
    MONTHLY.forEach((c, i) => o.push({ d: sat, k: 'maand' + i, t: c, s: 'Maandklus', who: ROT[(i + m + 1) % 3], pts: 30 }))
  }
  o.push(w % 2 === 0
    ? { d: sun, k: 'planten', t: 'Planten water: grote ronde', s: 'Lepelplant, bonsai, monstera, 2 strelitzia’s, ficus', pts: 15 }
    : { d: sun, k: 'planten', t: 'Planten water', s: 'Lepelplant + bonsai', pts: 8 })
  if (sun.getDate() <= 7) o.push({ d: sun, k: 'euphorbia', t: 'Euphorbia’s checken', s: 'Enkel water als ze kurkdroog zijn', pts: 5 })
  return o.sort((a, b) => +a.d - +b.d)
}
export const qkey = (q: Quest) => iso(q.d) + ':' + q.k

// Winkel: elk item is een LPC-laag (sprites/<sprite>.png) of de huissnoek
export type Item = { id: string; slot: string; n: string; p: number; d: string; sprite?: string }
export const SHOP: Item[] = [
  { id: 'pet', slot: 'hat', n: 'Pet', p: 40, d: 'Blauwe pet, recht op het hoofd.', sprite: 'pet' },
  { id: 'bril', slot: 'face', n: 'Zonnebril', p: 50, d: 'Ook binnen. Zeker binnen.', sprite: 'bril' },
  { id: 'muts', slot: 'hat', n: 'Kerstmuts', p: 60, d: 'Seizoensgebonden. Of niet.', sprite: 'muts' },
  { id: 'baard', slot: 'beard', n: 'Baard', p: 60, d: 'Wijsheid groeit op je kin.' },
  { id: 'streep', slot: 'shirt', n: 'Gestreept hemd', p: 80, d: 'Voor als er bezoek komt.', sprite: 'shirt_streep' },
  { id: 'hoge', slot: 'hat', n: 'Hoge hoed', p: 90, d: 'Heer van de Snoekstraat.', sprite: 'hoge' },
  { id: 'cape', slot: 'back', n: 'Rode cape', p: 120, d: 'Superheld van de afwas.' },
  { id: 'zwaard', slot: 'hand', n: 'Zwaard', p: 150, d: 'Tegen stofkonijnen.', sprite: 'zwaard' },
  { id: 'snoek', slot: 'pet', n: 'Huissnoek', p: 150, d: 'Een snoek als huisdier. Logisch.' },
  { id: 'viking', slot: 'hat', n: 'Vikinghelm', p: 180, d: 'Voor de zwaarste vuilniszakken.', sprite: 'viking' },
  { id: 'goud', slot: 'shirt', n: 'Gouden shirt', p: 200, d: 'Bling.', sprite: 'shirt_goud' },
  { id: 'kroon', slot: 'hat', n: 'Kroon', p: 250, d: 'De koning van het huis.', sprite: 'kroon' },
  { id: 'harnas', slot: 'armor', n: 'Ridderharnas', p: 300, d: 'Sterker. Onverwoestbaar bij de poetsbeurt.', sprite: 'harnas' },
]
export const TITLES = ['Kotstudent', 'Afwasser', 'Vuilniskoning', 'Poetsridder', 'Plantenfluisteraar', 'Snoekmeester', 'Legende van de Snoekstraat']
export const XPL = 60

// Pixelplanten 16x16
export const PAL: Record<string, string> = { g: '#3fae4a', G: '#1f6e34', w: '#ffffff', b: '#7a4a22', t: '#d9774a', T: '#a8512c', u: '#2f6fd1', U: '#1c4a96', k: '#6f8f86', K: '#4a6560', y: '#d9c27a', d: '#9a8a3a', o: '#f2f2f2', O: '#bcbcbc', r: '#b83a2a' }
export type Plant = { id: string; n: string; l: string; hp: number; w: string; sad?: number; m: string[] }
export const PLANTS: Plant[] = [
  { id: 'p1', n: 'Lepelplant', l: 'Spathiphyllum', hp: 95, w: 'Elke zondag.', m: ['.......ww.......', '......www.......', '.......w..G.....', '...G...g.GG.....', '..GG..Gg.Gg..G..', '..Gg.GGg.gg.GG..', '...gGgGggg.Ggg..', '...ggGgGgGgGg...', '....gGgggGgG....', '.....ggGggg.....', '...tttttttttt...', '...TTTTTTTTTT...', '....tttttttt....', '....tttttttt....', '.....tttttt.....', '....TTTTTTTT....'] },
  { id: 'p2', n: 'Paradijsvogel', l: 'Strelitzia nicolai', hp: 90, w: 'Om de 2 zondagen.', m: ['......GG........', '.....GggG...GG..', '.....GggG..GggG.', '.GG..GggG..GggG.', 'GggG.GggG..GgG..', 'GggG..GG..GgG...', '.GgG..g...g.....', '..GG..g..g..GG..', '....g.g.g..GggG.', '.....ggg...GgG..', '....tttttttt....', '....TTTTTTTT....', '.....tttttt.....', '.....tttttt.....', '.....tttttt.....', '.....TTTTTT.....'] },
  { id: 'p3', n: 'Euphorbia', l: 'Euphorbia trigona', hp: 95, w: '1e zondag v/d maand, enkel kurkdroog.', m: ['......G..G......', '.....GgG.Gg.....', '.....GgG.Gg.....', '.....GgG.GgG....', '..G..GgG.GgG....', '.GgG.GgG.GgG.G..', '.GgG.GgG.GgGGg..', '.GgGGgGG.GgGGg..', '..GgGgG..GgGg...', '..GgGgG..GgGg...', '...GgGG..GgG....', '...uuuuuuuuuu...', '...UuuuuuuuuU...', '....uuuuuuuu....', '....uuuuuuuu....', '.....UUUUUU.....'] },
  { id: 'p4', n: 'Paradijsvogel II', l: 'Strelitzia (aan stokken)', hp: 45, w: 'Om de 2 zondagen. Meer licht!', sad: 1, m: ['..GGG...y.......', '.GgggGG.y.......', 'GggG..GGy.......', 'GG.....gy.......', '.......gy.......', '...GGG.gy.......', '..GgggGgy.......', '.GgG...gy.......', '.G.....gyGG.....', '.......gyGgG....', '......bgyb......', '....kkkkkkkk....', '....KkkkkkkK....', '....kkkkkkkk....', '.....kkkkkk.....', '.....KKKKKK.....'] },
  { id: 'p5', n: 'Bonsai', l: 'Chinese iep', hp: 12, w: 'Wo + zo voelen; droog = dompelen.', sad: 2, m: ['................', '....d.d..d.d....', '...dbd.dd.dbd...', '..d.bdd.bd.b.d..', '...d.b.dbdb.d...', '.....bb.bbd.....', '......bbb.......', '.......b........', '.......b........', '.......b........', '.......bb.......', '..uuuuuuuuuuuu..', '..UuuuuuuuuuuU..', '...UUUUUUUUUU...', '................', '................'] },
  { id: 'p6', n: 'Mini-euphorbia', l: 'Euphorbia trigona', hp: 60, w: '1e zondag v/d maand. Check op spint.', sad: 1, m: ['................', '.......G........', '......GgG.......', '......GgGG......', '.....GGgGgG.....', '......GgG.......', '.....GGgGG......', '......GgGG......', '.....GGgG.......', '......GgG.......', '......GgG.......', '....rrrrrrrr....', '....oooooooo....', '....oooooooo....', '....oooooooo....', '....OOOOOOOO....'] },
  { id: 'p7', n: 'Monstera', l: 'Monstera deliciosa', hp: 90, w: 'Om de 2 zondagen.', m: ['..GGGG....GGG...', '.GgGgGG..GgGgG..', '.Gg.ggG.GGg.gG..', '.GgGg.G.Gg.GgG..', '..GGgGG..GgGG...', '....g..GG.g.....', '...G.gGggG.g....', '..GgGg.gg.GgG...', '..Gg.G.g..G.gG..', '...GG..g...GG...', '....tttttttt....', '....TTTTTTTT....', '....tttttttt....', '.....tttttt.....', '.....tttttt.....', '.....TTTTTT.....'] },
  { id: 'p8', n: 'Ficus Audrey', l: 'Ficus benghalensis', hp: 50, w: 'Om de 2 zondagen. Dichter bij het raam.', sad: 1, m: ['........G.......', '.......GgG..G...', '......GgG..GgG..', '...GG..g..GgG...', '..GgG..gbGG.....', '...GG.gb..g.....', '.....g.b...G....', '......Gb..GgG...', '.....GgG..GgG...', '......Gb...G....', '.......b........', '....KKKKKKKK....', '....KkkkkkkK....', '....KkkkkkkK....', '.....KkkkkK.....', '.....KKKKKK.....'] },
]
