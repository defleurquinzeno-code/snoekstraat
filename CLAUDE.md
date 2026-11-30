# Snoekstraat – projectcontext voor Claude

Huis-app voor 4 huisgenoten in de Snoekstraat (Gent): wekelijkse quests (taken), snokkers (punten),
pixel-avatars die je aankleedt met snokkers, plantenverzorging en een gedeelde boodschappenlijst.
Taal van de app en van commits: Nederlands (Vlaams).

## Stack
- Vite + React 19 + TypeScript, Tailwind v4, componenten van 8bitcn/ui (`src/components/ui/8bit/`).
- Firebase: Google-login + Firestore (project `snoekstraat-a15ff`). Config in `src/firebase.ts` (publieke webkeys, geen geheimen).
- Hosting: **Firebase Hosting** (https://snoekstraat-a15ff.web.app) via `.github/workflows/deploy.yml` en `firebase.json`; GitHub-secret `FIREBASE_SERVICE_ACCOUNT`. **Elke push naar `main` bouwt en publiceert automatisch** (± 1–2 min). Niet terug naar GitHub Pages: inloggen op iPhone werkt enkel als de app op hetzelfde domein staat als `authDomain`.
- Avatars: LPC-sprites in `public/sprites/*.png` (strip van 9 frames van 64×64, rij "walk naar beneden"), samengesteld in `src/Avatar.tsx`.

## Waar staat wat
- `src/data.ts` – huisgenoten, beurtrol (`ROT`), vaste weekquests (`quests()`: vuilnis), IVAGO-ophaalkalender, healthbar-onderhoud (`Care`, `CHORES`, `careState()`), winkel (`SHOP`), titels/levels (`XPL`), pixelplanten (`PLANTS`, ook `Care`).
- `src/App.tsx` – alle schermen. Tabbalk: Huis (startscherm: poppenhuis + strook "Vandaag" met gidssnoek, `src/Vandaag.tsx`), Taken (Nu/Week/Planten/Kuis), Eten (Vanavond/Week/Aanwezig/Lijst, `src/Eten.tsx`; Aanwezig = weekoverzicht wie eet mee + zelf invullen, `src/Aanwezig.tsx`; zondag 20u ligt de week erna vast, aanwezig→weg daarna = strafadje via veld `vast` in `aanwezig/`), Dagboek, Ik (Huisgenoten/Kleerkast/Prijzenkast/⚙). Elk tabblad toont één submenu tegelijk (`Sub`); details openen in een lade van onderen (`src/Lade.tsx`) i.p.v. de pagina langer te maken.
- `src/Avatar.tsx` – laagvolgorde van de sprites, huissnoek.
- `src/Plan.tsx` – grondplan: types, prijzen per soort meubel, krot, 2D-tekeningen per meubel en het bovenaanzicht. `src/Iso.tsx` – hetzelfde plan als isometrisch poppenhuis (pastelpalet `C`, hoogtes per soort `H`; de 2D-tekening wordt de bovenkant van elk blok).
- `firestore.rules` – toegangsregels; worden bij elke push naar `main` automatisch gepubliceerd (stap "Firestore-regels publiceren" in `deploy.yml`, via `firebase.json`). Niet meer in de console plakken; een fout in de regels kleurt die stap rood in Actions. De regels kennen de quest-/taaksleutels, winkel-id's en slots: **nieuwe sleutels in `quests()`/`CHORES`/`PLANTS` of nieuwe items in `SHOP` ook in de regels toevoegen**, anders weigert Firestore ze. Regels schrijven/wijzigen via de Firebase-skill `firestore-rules-creation` (de subagent `firestore-rules-author` werkt niet in Claude Code).

## Pushmeldingen
- Toestel aanmelden: `src/Meldingen.tsx` (knop in Snokkers; publieke VAPID-sleutel in `VAPID`), service worker `public/sw.js` (toont het data-bericht zelf; iOS: enkel als de app op het beginscherm staat).
- Versturen: `.github/workflows/meldingen.yml` (dagelijks 16:00 UTC + met de hand) draait `scripts/meldingen.ts` met `firebase-admin` en hetzelfde serviceaccount (rollen: Cloud Datastore User, Firebase Cloud Messaging Admin). De logica (`berichten()`) gebruikt `src/data.ts`; lokaal proberen kan met `DRY=1` (vraagt wel inloggegevens).
- Tokens in `push/{Naam}.tokens` (max 5); dode tokens ruimt het script zelf op.

## Gegevensmodel (Firestore)
- `klaar/{datum:sleutel}` – `{by, pts, t, at, on?}`; snokkers = som van `pts` per persoon.
- `kast/{Naam}` – `{owned: string[], eq: {slot: itemId}}`; saldo = verdiend − som van prijzen van `owned`.
- `lijst/{id}` – `{t, by, done, at}`.
- `huis/plan` – `{json, by, at}`: het grondplan als JSON-tekst (vorm: types in `src/Plan.tsx`). **Staat bewust niet in de code** (openbare repo); bron + foto's in de genegeerde map `prive/` (`prive/plan.json`), in de app enkel te lezen: Zeno zet het zelf in Firestore (veld `json` = inhoud van plan.json; regels laten schrijven vanuit de app niet toe).
- `kast/{Naam}.meubels` – `{meubelId: betaalde prijs}`: meubels voor je eigen kamer (kamer met `van` in het plan; begint als krot). Telt mee in het saldo. Altijd het volledige kast-document schrijven (`owned`, `eq`, `meubels`).
Sleutels van quests (`qkey`) niet zomaar wijzigen: dan verdwijnen al afgevinkte quests uit beeld.
Healthbars: planten en poetstaken schrijven `klaar/{datum}:{k}` (`water-p1`, `taak-keuken`, …); de recentste bepaalt de health. Een `k` wijzigen zet de health terug op `hp0`.

## Afspraken
- Huisgenoten worden herkend via de SHA-256 van hun Google-adres (`h` in `PEOPLE`). **Zet nooit e-mailadressen leesbaar in de code**: de repository en site zijn openbaar.
- Tymen woont vaak in Brussel: wel in de app, niet in de beurtrol.
- Nieuwe winkelitems met een LPC-sprite: PNG van 576×64 in `public/sprites/` (rij 2 = naar beneden lopen uit `walk.png` van de Universal LPC-generator) en in `SHOP` invullen met `cat` (afdeling: tshirt/trui/jas/broek/schoen/acc), `slot` en eventueel `c` (kleur over een witte sprite); credits aanvullen in `src/credits.json` (licentievereiste, zie CREDITS.csv van LPC); id en nieuwe slots ook in `firestore.rules` (kast). Laagvolgorde staat in `layers()` in `src/Avatar.tsx`; de winkel zelf in `src/Winkel.tsx`.
- Agents kunnen op deze laptop `npm ci` en `npm run build` draaien (Node 24): bouw altijd lokaal voor je oplevert. Python is er niet. Pushen gebeurt met het persoonlijke GitHub-account (in de repo vastgezet), niet met het werkaccount.
- Een mislukte bouw is zichtbaar in het tabblad Actions op GitHub.
