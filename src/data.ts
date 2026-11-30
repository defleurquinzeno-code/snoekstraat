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

export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
export const addD = (d: Date, n: number) => { const x = new Date(d); x.setDate(x.getDate() + n); return x }
const DAYS = ['zondag', 'maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag']
export const MON = ['jan', 'feb', 'mrt', 'apr', 'mei', 'jun', 'jul', 'aug', 'sep', 'okt', 'nov', 'dec']
export const fmt = (d: Date) => `${DAYS[d.getDay()]} ${d.getDate()} ${MON[d.getMonth()]}`
export const weekIdx = (d: Date) => Math.floor(Math.round((+d - +START) / 864e5) / 7)

// Vaste quests per week. Planten en poetsen zitten niet meer hier maar in CARE (healthbars).
export type Quest = { d: Date; k: string; t: string; s: string; pts: number; who?: string; tags?: string[] }
export function quests(w: number): Quest[] {
  const mon = addD(START, w * 7), wed = addD(mon, 2), thu = addD(mon, 3)
  const o: Quest[] = []
  if (w === 0) o.push({ d: addD(mon, 1), k: 'bonsai-redden', t: 'Red de bonsai', s: 'Krastest, dan 10–15 min dompelen', pts: 20 })
  const g = IVAGO[iso(thu)]
  o.push({ d: wed, k: 'vuilnis', t: 'Vuilnis buiten', s: g ? 'IVAGO haalt donderdag op' : 'Kalender na maart: check ivago.be', tags: g ?? [], who: ROT[w % 3], pts: 15 })
  return o.sort((a, b) => +a.d - +b.d)
}
export const qkey = (q: Quest) => iso(q.d) + ':' + q.k

/* ---------- Onderhoud met healthbar (planten + kuislijst) ----------
   Elk ding heeft een interval (`every` dagen). De health zakt van 100 (net gedaan) naar 0
   na every × GRACE dagen. Doen mag pas vanaf `open` × every dagen (geen snokkers farmen).
   Afvinken bewaart `klaar/{datum}:{k}`; de laatste zo'n sleutel bepaalt de health.
   `hp0` = beginhealth zolang er nog niets bijgehouden is. `rot` = startpositie in de beurtrol. */
export type Care = { k: string; n: string; s: string; every: number; open: number; pts: number; hp0: number; rot?: number }
export const GRACE = 1.5
const DAY = 864e5
export const CHORES: Care[] = [
  { k: 'taak-badkamer', n: 'Badkamer + toilet', s: 'Lavabo, douche, wc, spiegel, vloer', every: 14, open: 0.7, pts: 25, hp0: 45, rot: 0 },
  { k: 'taak-keuken', n: 'Keuken', s: 'Aanrecht, kookplaat, spoelbak', every: 14, open: 0.7, pts: 25, hp0: 45, rot: 1 },
  { k: 'taak-vloeren', n: 'Vloeren', s: 'Stofzuigen + dweilen', every: 14, open: 0.7, pts: 25, hp0: 45, rot: 2 },
  { k: 'taak-koelkast', n: 'Koelkast', s: 'Leegmaken + uitkuisen', every: 28, open: 0.7, pts: 30, hp0: 60, rot: 1 },
  { k: 'taak-oven', n: 'Microgolf + oven', s: 'Binnenkant ontvetten', every: 28, open: 0.7, pts: 30, hp0: 60, rot: 2 },
  { k: 'taak-filters', n: 'Filters + afvoeren', s: 'Dampkap, vaatwasser, afvoeren', every: 28, open: 0.7, pts: 30, hp0: 60, rot: 0 },
]
const day0 = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return +d }
/** Health en venster van één ding. `last` = tijdstip van de laatste keer (of null). */
export function careState(c: Care, last: number | null, now: number) {
  const base = last != null ? day0(last) : +START - (1 - c.hp0 / 100) * c.every * GRACE * DAY
  const days = (now - base) / DAY
  const hp = Math.max(0, Math.min(100, Math.round(100 * (1 - days / (c.every * GRACE)))))
  const opens = base + c.open * c.every * DAY, due = base + c.every * DAY
  return { hp, open: now >= opens, late: now >= due, opens: new Date(opens), due: new Date(due) }
}
export const hpColor = (hp: number) => hp > 66 ? 'bg-green-500' : hp > 33 ? 'bg-yellow-400' : 'bg-red-500'

// Winkel: elk item is een LPC-laag (sprites/<sprite>.png) of de huissnoek. `c` = kleur die over de
// (meestal witte) sprite gelegd wordt (zie tinted() in Avatar.tsx). `cat` = afdeling in de winkel.
// Nieuwe items of slots ook toevoegen in firestore.rules (kast) en de credits in src/credits.json.
export type Cat = 'tshirt' | 'trui' | 'jas' | 'broek' | 'schoen' | 'acc'
export const CATS: [Cat, string][] = [['tshirt', 'T-shirts'], ['trui', 'Truien'], ['jas', 'Jassen'], ['broek', 'Broeken'], ['schoen', 'Schoenen'], ['acc', 'Accessoires']]
export type Item = { id: string; slot: string; n: string; p: number; d: string; sprite?: string; c?: string; cat: Cat }
export const SHOP: Item[] = [
  // t-shirts en hemden
  { id: 'marcel', cat: 'tshirt', slot: 'shirt', n: 'Marcelleke', p: 40, d: 'Het nationale kledingstuk.', sprite: 't_marcel', c: '#e9e6dc' },
  { id: 'vhals', cat: 'tshirt', slot: 'shirt', n: 'V-hals', p: 50, d: 'Diep genoeg.', sprite: 't_vhals', c: '#262628' },
  { id: 'polo', cat: 'tshirt', slot: 'shirt', n: 'Polo', p: 70, d: 'Kraagje omhoog.', sprite: 't_polo', c: '#3f8f45' },
  { id: 'streep', cat: 'tshirt', slot: 'shirt', n: 'Gestreept hemd', p: 80, d: 'Voor als er bezoek komt.', sprite: 'shirt_streep' },
  { id: 'hawai', cat: 'tshirt', slot: 'shirt', n: 'Hawaïhemd', p: 90, d: 'Altijd vakantie.', sprite: 't_hawai', c: '#e07a2b' },
  { id: 'goud', cat: 'tshirt', slot: 'shirt', n: 'Gouden shirt', p: 200, d: 'Bling.', sprite: 'shirt_goud' },
  // truien (over je t-shirt)
  { id: 'trui', cat: 'trui', slot: 'trui', n: 'Trui', p: 80, d: 'Warm en braaf.', sprite: 'tr_vhals', c: '#22305a' },
  { id: 'rugby', cat: 'trui', slot: 'trui', n: 'Rugbytrui', p: 90, d: 'Scrum aan het aanrecht.', sprite: 'tr_rugby', c: '#3f8f45' },
  { id: 'cardigan', cat: 'trui', slot: 'trui', n: 'Cardigan', p: 100, d: 'Opa-chic.', sprite: 'tr_cardigan', c: '#b59a6a' },
  { id: 'kersttrui', cat: 'trui', slot: 'trui', n: 'Kersttrui', p: 120, d: 'Ho ho hoe warm.', sprite: 'tr_kerst', c: '#8e1f1a' },
  // jassen en pakken
  { id: 'salopette', cat: 'jas', slot: 'jas', n: 'Salopette', p: 130, d: 'Klusjesman van dienst.', sprite: 'j_salopette', c: '#4a6a95' },
  { id: 'frak', cat: 'jas', slot: 'jas', n: 'Geklede jas', p: 180, d: 'Voor het galabal.', sprite: 'j_frock' },
  { id: 'leer', cat: 'jas', slot: 'jas', n: 'Leren jas', p: 200, d: 'Rebel zonder reden.', sprite: 'j_leer' },
  { id: 'trench', cat: 'jas', slot: 'jas', n: 'Trenchcoat', p: 220, d: 'Detective van de Snoekstraat.', sprite: 'j_trench' },
  { id: 'kerstman', cat: 'jas', slot: 'jas', n: 'Kerstmanpak', p: 250, d: 'Cadeautjes niet inbegrepen.', sprite: 'j_santa' },
  { id: 'cape', cat: 'jas', slot: 'back', n: 'Rode cape', p: 120, d: 'Superheld van de afwas.' },
  { id: 'harnas', cat: 'jas', slot: 'armor', n: 'Ridderharnas', p: 300, d: 'Sterker. Onverwoestbaar bij de poetsbeurt.', sprite: 'harnas' },
  // broeken
  { id: 'jogging', cat: 'broek', slot: 'legs', n: 'Joggingbroek', p: 50, d: 'Zondagsuniform.', sprite: 'b_legging', c: '#4f5154' },
  { id: 'kort', cat: 'broek', slot: 'legs', n: 'Korte broek', p: 60, d: 'Ook in januari.', sprite: 'b_short', c: '#9a8a5a' },
  { id: 'opgerold', cat: 'broek', slot: 'legs', n: 'Opgerolde jeans', p: 70, d: 'Hip tot op de enkel.', sprite: 'b_cuffed', c: '#4a6a95' },
  { id: 'net', cat: 'broek', slot: 'legs', n: 'Nette broek', p: 90, d: 'Voor het examen. Of de receptie.', sprite: 'b_formal', c: '#262628' },
  { id: 'hotpants', cat: 'broek', slot: 'legs', n: 'Hotpants', p: 90, d: 'Voor de zomer van je leven.', sprite: 'b_hot', c: '#d8679e' },
  { id: 'krijt', cat: 'broek', slot: 'legs', n: 'Krijtstreep', p: 120, d: 'Maffia-chic.', sprite: 'b_streep', c: '#22305a' },
  { id: 'pof', cat: 'broek', slot: 'legs', n: 'Pofbroek', p: 130, d: 'Aladdin woont in de Snoekstraat.', sprite: 'b_pof', c: '#c8372d' },
  // schoenen
  { id: 'sokken', cat: 'schoen', slot: 'feet', n: 'Tennissokken', p: 20, d: 'Wit, hoog, trots.', sprite: 's_sokken' },
  { id: 'pantoffels', cat: 'schoen', slot: 'feet', n: 'Pantoffels', p: 30, d: 'De belangrijkste schoenen van het huis.', sprite: 's_pantoffel', c: '#d8679e' },
  { id: 'sandalen', cat: 'schoen', slot: 'feet', n: 'Sandalen', p: 40, d: 'Met kousen. Uiteraard.', sprite: 's_sandaal', c: '#7d4b27' },
  { id: 'laarzen', cat: 'schoen', slot: 'feet', n: 'Laarzen', p: 70, d: 'Voor de regen in Gent. Dus altijd.', sprite: 's_laars', c: '#6b4a2e' },
  { id: 'sneakers', cat: 'schoen', slot: 'feet', n: 'Witte sneakers', p: 80, d: 'Nooit op het gras.', sprite: 's_sneaker', c: '#e9e6dc' },
  { id: 'cowboy', cat: 'schoen', slot: 'feet', n: 'Cowboylaarzen', p: 120, d: 'Yeehaw, Snoekstraat.', sprite: 's_cowboy', c: '#8a5a2b' },
  // accessoires: hoofd
  { id: 'zweetband', cat: 'acc', slot: 'hat', n: 'Zweetband', p: 30, d: 'Voor de zware poetsbeurten.', sprite: 'a_zweetband' },
  { id: 'pet', cat: 'acc', slot: 'hat', n: 'Pet', p: 40, d: 'Blauwe pet, recht op het hoofd.', sprite: 'pet' },
  { id: 'bandana', cat: 'acc', slot: 'hat', n: 'Bandana', p: 40, d: 'Stoer achter het fornuis.', sprite: 'a_bandana', c: '#c8372d' },
  { id: 'muts', cat: 'acc', slot: 'hat', n: 'Kerstmuts', p: 60, d: 'Seizoensgebonden. Of niet.', sprite: 'muts' },
  { id: 'hoge', cat: 'acc', slot: 'hat', n: 'Hoge hoed', p: 90, d: 'Heer van de Snoekstraat.', sprite: 'hoge' },
  { id: 'bolhoed', cat: 'acc', slot: 'hat', n: 'Bolhoed', p: 100, d: 'Stille film, luide stijl.', sprite: 'a_bolhoed' },
  { id: 'tovenaar', cat: 'acc', slot: 'hat', n: 'Tovenaarshoed', p: 160, d: 'De afwas verdwijnt. Soms.', sprite: 'a_tovenaar', c: '#7b4bb8' },
  { id: 'viking', cat: 'acc', slot: 'hat', n: 'Vikinghelm', p: 180, d: 'Voor de zwaarste vuilniszakken.', sprite: 'viking' },
  { id: 'kroon', cat: 'acc', slot: 'hat', n: 'Kroon', p: 250, d: 'De koning van het huis.', sprite: 'kroon' },
  // accessoires: gezicht, nek, middel en de rest
  { id: 'nerdbril', cat: 'acc', slot: 'face', n: 'Nerdbril', p: 40, d: 'Slim staat goed.', sprite: 'a_nerd' },
  { id: 'rondebril', cat: 'acc', slot: 'face', n: 'Ronde bril', p: 45, d: 'Leest de handleiding wél.', sprite: 'a_rond' },
  { id: 'bril', cat: 'acc', slot: 'face', n: 'Zonnebril', p: 50, d: 'Ook binnen. Zeker binnen.', sprite: 'bril' },
  { id: 'ooglap', cat: 'acc', slot: 'face', n: 'Ooglapje', p: 60, d: 'Arrr, wie heeft de afwas laten staan?', sprite: 'a_ooglap' },
  { id: 'sjaal', cat: 'acc', slot: 'nek', n: 'Sjaal', p: 50, d: 'Gentse winters.', sprite: 'a_sjaal' },
  { id: 'das', cat: 'acc', slot: 'nek', n: 'Das', p: 60, d: 'Voor het sollicitatiegesprek.', sprite: 'a_das', c: '#c8372d' },
  { id: 'strik', cat: 'acc', slot: 'nek', n: 'Strikje', p: 70, d: 'Shaken, not stirred.', sprite: 'a_strik', c: '#262628' },
  { id: 'ketting', cat: 'acc', slot: 'nek', n: 'Gouden ketting', p: 150, d: 'Bling bling.', sprite: 'a_ketting' },
  { id: 'riem', cat: 'acc', slot: 'riem', n: 'Leren riem', p: 40, d: 'Houdt alles op zijn plaats.', sprite: 'a_riem' },
  { id: 'bretels', cat: 'acc', slot: 'riem', n: 'Bretellen', p: 60, d: 'De broek blijft hangen.', sprite: 'a_bretel', c: '#c8372d' },
  { id: 'baard', cat: 'acc', slot: 'beard', n: 'Baard', p: 60, d: 'Wijsheid groeit op je kin.' },
  { id: 'zwaard', cat: 'acc', slot: 'hand', n: 'Zwaard', p: 150, d: 'Tegen stofkonijnen.', sprite: 'zwaard' },
  { id: 'snoek', cat: 'acc', slot: 'pet', n: 'Huissnoek', p: 150, d: 'Een snoek als huisdier. Logisch.' },
]
/* Uiterlijk: gratis, los van de winkel. Bewaard in `look/{Naam}`; elke waarde is een id uit de lijsten
   hieronder (ook in firestore.rules). Leeg = de standaard van die huisgenoot. Kleuren worden op de
   LPC-sprite gelegd met behoud van de schaduw (zie Avatar.tsx). */
export type Look = { hair?: string; hc?: string; skin?: string; eyes?: string; pc?: string; sc?: string }
export type Opt = { id: string; n: string; c?: string; sprite?: string }
export const HAIR: Opt[] = [
  { id: 'warrig', n: 'Warrig', sprite: 'hair_Zeno' }, { id: 'scheiding', n: 'Scheiding', sprite: 'hair_Louis' },
  { id: 'krul', n: 'Krullen', sprite: 'hair_Gaetan' }, { id: 'bed', n: 'Net uit bed', sprite: 'hair_Tymen' }, { id: 'kaal', n: 'Kaal' },
]
export const HAIR_C: Opt[] = [
  { id: 'zwart', n: 'Zwart', c: '#2a2420' }, { id: 'donker', n: 'Donkerbruin', c: '#4b2e1c' }, { id: 'bruin', n: 'Bruin', c: '#7d4b27' },
  { id: 'ros', n: 'Ros', c: '#b8572c' }, { id: 'blond', n: 'Blond', c: '#d8b061' }, { id: 'grijs', n: 'Grijs', c: '#a9a9a4' },
  { id: 'blauw', n: 'Blauw', c: '#3d6fd6' }, { id: 'roze', n: 'Roze', c: '#e06aa8' }, { id: 'groen', n: 'Groen', c: '#4caf50' },
]
export const SKIN: Opt[] = [
  { id: 's1', n: 'Licht', c: '#f5d3b8' }, { id: 's2', n: 'Lichtgetint', c: '#e4b28c' }, { id: 's3', n: 'Getint', c: '#c68d62' },
  { id: 's4', n: 'Bruin', c: '#9a6340' }, { id: 's5', n: 'Donker', c: '#64402a' }, { id: 'snoek', n: 'Snoekgroen', c: '#86b85c' },
]
export const EYES: Opt[] = [{ id: 'brown', n: 'Bruin', c: '#6b3d1e' }, { id: 'blue', n: 'Blauw', c: '#3d7ad6' }, { id: 'green', n: 'Groen', c: '#3f9b4a' }]
export const CLOTH: Opt[] = [
  { id: 'rood', n: 'Rood', c: '#c8372d' }, { id: 'oranje', n: 'Oranje', c: '#e07a2b' }, { id: 'geel', n: 'Geel', c: '#e8c33a' },
  { id: 'groen', n: 'Groen', c: '#3f8f45' }, { id: 'turkoois', n: 'Turkoois', c: '#2fb3a0' }, { id: 'blauw', n: 'Blauw', c: '#3460b8' },
  { id: 'marine', n: 'Marine', c: '#22305a' }, { id: 'paars', n: 'Paars', c: '#7b4bb8' }, { id: 'roze', n: 'Roze', c: '#d8679e' },
  { id: 'wit', n: 'Wit', c: '#e9e6dc' }, { id: 'grijs', n: 'Grijs', c: '#7d7f82' }, { id: 'zwart', n: 'Zwart', c: '#262628' },
  { id: 'jeans', n: 'Jeans', c: '#4a6a95' }, { id: 'kaki', n: 'Kaki', c: '#9a8a5a' },
]
export const optC = (list: Opt[], id?: string) => list.find(o => o.id === id)?.c

export const TITLES = ['Kotstudent', 'Afwasser', 'Vuilniskoning', 'Poetsridder', 'Plantenfluisteraar', 'Snoekmeester', 'Legende van de Snoekstraat']
export const XPL = 60

// Pixelplanten 16x16
export const PAL: Record<string, string> = { g: '#3fae4a', G: '#1f6e34', w: '#ffffff', b: '#7a4a22', t: '#d9774a', T: '#a8512c', u: '#2f6fd1', U: '#1c4a96', k: '#6f8f86', K: '#4a6560', y: '#d9c27a', d: '#9a8a3a', o: '#f2f2f2', O: '#bcbcbc', r: '#b83a2a' }
// Planten zijn ook Care: water geven vult de healthbar (sleutel `water-<id>`, zelfde als vroeger)
export type Plant = Care & { id: string; l: string; m: string[] }
export const PLANTS: Plant[] = [
  { id: 'p1', n: 'Lepelplant', l: 'Spathiphyllum', k: 'water-p1', s: 'Wekelijks. Voel eerst aan de grond.', every: 7, open: 0.7, pts: 3, hp0: 95, m: ['.......ww.......', '......www.......', '.......w..G.....', '...G...g.GG.....', '..GG..Gg.Gg..G..', '..Gg.GGg.gg.GG..', '...gGgGggg.Ggg..', '...ggGgGgGgGg...', '....gGgggGgG....', '.....ggGggg.....', '...tttttttttt...', '...TTTTTTTTTT...', '....tttttttt....', '....tttttttt....', '.....tttttt.....', '....TTTTTTTT....'] },
  { id: 'p2', n: 'Paradijsvogel', l: 'Strelitzia nicolai', k: 'water-p2', s: 'Om de 2 weken.', every: 14, open: 0.7, pts: 3, hp0: 90, m: ['......GG........', '.....GggG...GG..', '.....GggG..GggG.', '.GG..GggG..GggG.', 'GggG.GggG..GgG..', 'GggG..GG..GgG...', '.GgG..g...g.....', '..GG..g..g..GG..', '....g.g.g..GggG.', '.....ggg...GgG..', '....tttttttt....', '....TTTTTTTT....', '.....tttttt.....', '.....tttttt.....', '.....tttttt.....', '.....TTTTTT.....'] },
  { id: 'p3', n: 'Euphorbia', l: 'Euphorbia trigona', k: 'water-p3', s: 'Maandelijks, enkel als de grond kurkdroog is.', every: 28, open: 0.8, pts: 3, hp0: 95, m: ['......G..G......', '.....GgG.Gg.....', '.....GgG.Gg.....', '.....GgG.GgG....', '..G..GgG.GgG....', '.GgG.GgG.GgG.G..', '.GgG.GgG.GgGGg..', '.GgGGgGG.GgGGg..', '..GgGgG..GgGg...', '..GgGgG..GgGg...', '...GgGG..GgG....', '...uuuuuuuuuu...', '...UuuuuuuuuU...', '....uuuuuuuu....', '....uuuuuuuu....', '.....UUUUUU.....'] },
  { id: 'p4', n: 'Paradijsvogel II', l: 'Strelitzia (aan stokken)', k: 'water-p4', s: 'Om de 2 weken. Meer licht!', every: 14, open: 0.7, pts: 3, hp0: 45, m: ['..GGG...y.......', '.GgggGG.y.......', 'GggG..GGy.......', 'GG.....gy.......', '.......gy.......', '...GGG.gy.......', '..GgggGgy.......', '.GgG...gy.......', '.G.....gyGG.....', '.......gyGgG....', '......bgyb......', '....kkkkkkkk....', '....KkkkkkkK....', '....kkkkkkkk....', '.....kkkkkk.....', '.....KKKKKK.....'] },
  { id: 'p5', n: 'Bonsai', l: 'Chinese iep', k: 'water-p5', s: 'Om de 3–4 dagen voelen; droog = dompelen.', every: 4, open: 0.5, pts: 3, hp0: 12, m: ['................', '....d.d..d.d....', '...dbd.dd.dbd...', '..d.bdd.bd.b.d..', '...d.b.dbdb.d...', '.....bb.bbd.....', '......bbb.......', '.......b........', '.......b........', '.......b........', '.......bb.......', '..uuuuuuuuuuuu..', '..UuuuuuuuuuuU..', '...UUUUUUUUUU...', '................', '................'] },
  { id: 'p6', n: 'Mini-euphorbia', l: 'Euphorbia trigona', k: 'water-p6', s: 'Maandelijks. Check op spint.', every: 28, open: 0.8, pts: 3, hp0: 60, m: ['................', '.......G........', '......GgG.......', '......GgGG......', '.....GGgGgG.....', '......GgG.......', '.....GGgGG......', '......GgGG......', '.....GGgG.......', '......GgG.......', '......GgG.......', '....rrrrrrrr....', '....oooooooo....', '....oooooooo....', '....oooooooo....', '....OOOOOOOO....'] },
  { id: 'p7', n: 'Monstera', l: 'Monstera deliciosa', k: 'water-p7', s: 'Om de 2 weken.', every: 14, open: 0.7, pts: 3, hp0: 90, m: ['..GGGG....GGG...', '.GgGgGG..GgGgG..', '.Gg.ggG.GGg.gG..', '.GgGg.G.Gg.GgG..', '..GGgGG..GgGG...', '....g..GG.g.....', '...G.gGggG.g....', '..GgGg.gg.GgG...', '..Gg.G.g..G.gG..', '...GG..g...GG...', '....tttttttt....', '....TTTTTTTT....', '....tttttttt....', '.....tttttt.....', '.....tttttt.....', '.....TTTTTT.....'] },
  { id: 'p8', n: 'Ficus Audrey', l: 'Ficus benghalensis', k: 'water-p8', s: 'Om de 2 weken. Dichter bij het raam.', every: 14, open: 0.7, pts: 3, hp0: 50, m: ['........G.......', '.......GgG..G...', '......GgG..GgG..', '...GG..g..GgG...', '..GgG..gbGG.....', '...GG.gb..g.....', '.....g.b...G....', '......Gb..GgG...', '.....GgG..GgG...', '......Gb...G....', '.......b........', '....KKKKKKKK....', '....KkkkkkkK....', '....KkkkkkkK....', '.....KkkkkK.....', '.....KKKKKK.....'] },
]
