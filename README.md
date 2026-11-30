# Snoekstraat

Huis-app voor de Snoekstraat: quests, snokkers, planten en de boodschappenlijst.
Live op https://snoekstraat-a15ff.web.app

## Zelf iets aanpassen
Bijna alles staat in **`src/data.ts`**:
- `quests()` – welke taken, wanneer, voor wie en hoeveel snokkers (`pts`)
- `SHOP` – winkelitems en prijzen (`p`)
- `PLANTS` – planten, conditie (`hp`) en waterschema (`w`)
- `IVAGO` – ophaalkalender (na maart 2027 aanvullen via ivago.be)
- `XPL` – hoeveel xp per level

Op github.com: open het bestand, klik op het potloodje, pas aan, kies **Commit changes**.
Na ± 1–2 minuten staat de nieuwe versie online op https://snoekstraat-a15ff.web.app (tabblad *Actions* toont de voortgang).

De gegevens (snokkers, afgevinkte quests, kleerkast, lijst) staan in Firebase en blijven bij een update gewoon bewaard.
Toegangsregels voor Firebase: `firestore.rules` (plakken in Firestore > Regels).

## Credits
Interface: [8bitcn/ui](https://github.com/TheOrcDev/8bitcn-ui) (MIT).
Personages: [Universal LPC Spritesheet Character Generator](https://github.com/LiberatedPixelCup/Universal-LPC-Spritesheet-Character-Generator) – CC-BY-SA / GPL / OGA-BY / CC0, zie `src/credits.json` en het CREDITS-bestand van dat project.
