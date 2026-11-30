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
- `src/data.ts` – huisgenoten, beurtrol (`ROT`), quests en beloningen (`quests()`), IVAGO-ophaalkalender, winkel (`SHOP`), titels/levels (`XPL`), pixelplanten (`PLANTS`).
- `src/App.tsx` – alle schermen: login, Quests, Planten, Lijst, Snokkers (+ winkel, credits).
- `src/Avatar.tsx` – laagvolgorde van de sprites, huissnoek.
- `firestore.rules` – toegangsregels; wijzigingen moet Zeno zelf in de Firebase-console plakken (Firestore > Regels).

## Gegevensmodel (Firestore)
- `klaar/{datum:sleutel}` – `{by, pts, t, at, on?}`; snokkers = som van `pts` per persoon.
- `kast/{Naam}` – `{owned: string[], eq: {slot: itemId}}`; saldo = verdiend − som van prijzen van `owned`.
- `lijst/{id}` – `{t, by, done, at}`.
Sleutels van quests (`qkey`) niet zomaar wijzigen: dan verdwijnen al afgevinkte quests uit beeld.

## Afspraken
- Huisgenoten worden herkend via de SHA-256 van hun Google-adres (`h` in `PEOPLE`). **Zet nooit e-mailadressen leesbaar in de code**: de repository en site zijn openbaar.
- Tymen woont vaak in Brussel: wel in de app, niet in de beurtrol.
- Nieuwe winkelitems met een LPC-sprite: PNG van 576×64 in `public/sprites/` en `sprite` invullen in `SHOP`; credits aanvullen in `src/credits.json` (licentievereiste).
- Op deze laptop kunnen agents geen shell/npm draaien en enkel schrijven in `C:\GITHUB` en `C:\tess`. Dus: alleen bestanden bewerken; Zeno commit en pusht via VS Code (Bronbeheer) en GitHub bouwt. Controleer TypeScript-fouten zorgvuldig zelf, want er is geen lokale build.
- Een mislukte bouw is zichtbaar in het tabblad Actions op GitHub.
