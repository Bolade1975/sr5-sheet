# Changelog

Versioner følger [Semantic Versioning](https://semver.org/). Datamodellens version (`CHARACTER_SCHEMA_VERSION`) står separat.

## 0.4.1 — 2026-12-19

Ingen ændring i datamodellen (stadig v4).

### Ændret

- **Current Loadout** viser som standard kun de pools, der er markeret med ★ (også generelle pools). Egne lister lavet med Customize View er uændrede.
- **Pools**: custom pools kan markeres som favorit med ★ (vises på Play og Current Loadout) og vises som én linje; tryk for at redigere. Øvrige pools vises også som enkeltlinjer.

## 0.4.0 — 2026-12-19

Datamodel v3 → v4 (automatisk migrering; eksisterende værdier ændres ikke, kun nye felter med standardværdier). **Tag en fuld backup før opdatering** — en ældre app-version kan ikke åbne data, når de er opgraderet.

### Tilføjet

- **Customize View** på fanerne Play og Current Loadout: vis/skjul og omsortér sektioner, tilføj/fjern/omsortér pools (også egne pools). Gemmes pr. karakter og pr. fane og ændrer aldrig data, beregninger eller PDF. Uden tilpasning er visningen som før.
- **Kompakte linjer** med udvidelse ved tryk: pools, våben, rustning, udstyr, enheder og køretøjer/droner. Udvidet pool viser beregningen (medregnede og ikke-medregnede modifiers) og manuel override. Sektioner kan foldes sammen.
- **Party Members** på Social-fanen (PC Name; tilføj, redigér, fjern, flyt). Navnene vises øverst på alle faner, gemmes pr. karakter og indgår i eksport og backup. Adskilt fra Contacts.
- **Tryk på portrætbilledet** for at se hele billedet uden beskæring (luk med Close, tryk udenfor eller Escape). Virker offline og ændrer ikke portrættet.

### Rettet

- Droner og køretøjer på Current Loadout var skæve: en lang limit-tekst presskede pool-navnet sammen til ét tegn pr. linje.
- Fanelinjen var ikke altid synlig ved scroll (sticky virkede ikke); rettet.

## 0.3.0 — 2026-12-03

Datamodel v2 → v3 (automatisk migrering; eksisterende værdier ændres ikke). **Tag en fuld backup før opdatering** — en ældre app-version kan ikke åbne data, når de er opgraderet.

### Tilføjet

- Fanen **Campaign notes**: poster med titel, session, dato, in-game-dato, kapitel, tekst, tags og NPC-navne; kronologisk visning og kapitelvisning, søgning og filtre. NPC-navne kobles kun til en kontakt efter dit valg.
- Kontakter: **Description** (adskilt fra Notes) og flere billeder pr. kontakt med valgt profilbillede.
- **Import contacts…** på Social-fanen: Word-dokument (.docx) eller kontaktfil, med gennemsyn før der gemmes, håndtering af mulige dubletter og **Undo last import**. Tom skabelon kan hentes.
- PDF: valgfri kontaktbeskrivelser og kampagnenoter (slået fra som standard).

### Ændret

- Billeder gemmes i en separat IndexedDB-tabel. JSON-eksport og backup indeholder billederne (filformat 2); ældre backupfiler kan stadig importeres.
- Tekstfelter med flere linjer vokser med indholdet.
- Ny afhængighed: `fflate` (udpakning af .docx).

## 0.2.0 — 2026-11-19

Datamodel v1 → v2 (automatisk migrering ved indlæsning og import; eksisterende værdier ændres ikke).

### Tilføjet

- **Carried**-markering (touchvenlig) på ranged/melee weapons, armor, gear, vehicles/drones, commlinks/cyberdecks, foci og RCC. Gemmes pr. genstand og karakter og indgår i JSON-eksport og backup. Markeringen aktiverer aldrig rustning, våben eller bonusser.
- Fanen **Current Loadout**: defense- og Full Defense-pools, Damage Resistance, initiative for relevante tilstande, Edge, condition monitors og wound modifier, limits, favorit- og generelle pools samt alle medbragte genstande med stats, pools og tilknyttede modifiers. Advarer, hvis båret rustning eller aktive våben ikke er markeret carried.
- Drone-/køretøjsoverblik pr. enhed med pools pr. styringsform og sidehenvisninger: autonomous (Pilot + Clearsight [Sensor], Pilot + Targeting [Accuracy], s. 183/270), jumped in (Vehicle skill + Reaction [Handling] og Gunnery + Logic [Accuracy] med control rig-bonus, Perception + Intuition [Sensor], s. 183/199/266/452) og remote control (Control Device, laveste af normal limit og Data Processing, s. 238). Manglende grundlag vises som "needs …" i stedet for et tal.
- **Export Current Loadout PDF** (også som PDF-type på Export-fanen): separat, lyst A4-dokument med sidetal, navn og eksportdato.
- Fanen **Karma History**: manuel log (dato, kategori, navn, before/after som tal eller tekst, Karma Spent, "New purchase"/"Earlier purchase", kommentar, kilde) med redigering, sletning med bekræftelse og sortering. Afstemning: Total Karma Earned, Total Karma Spent, Unspent Karma, Expected Unspent, Difference og Balanced/Mismatch. Loggen ændrer aldrig karakterens værdier eller karmasaldi.
- Nye valgfrie referencer: ranged weapon → "Mounted on vehicle/drone", vehicle → "Your Pilot skill", autosoft → type og våben (Targeting), modifier → "Linked item".
- Versionsnummer vises i appen; ny version tjekkes, når appen kommer i forgrunden.

### Ændret

- Migrering v1 → v2 flytter (kopierer ikke) negative Karma-poster fra Karma & ¥-historikken til Karma History som "Earlier purchase", så de ikke tælles dobbelt. Positive Karma-poster og nuyen-poster bliver i Karma & ¥.
- Karma History og afstemning kan medtages i Full Character Sheet-PDF'en via historik-valget.
- `.gitignore` udelukker nu også `*.pdf`.

### Rettet

- Faner med stort bogstav i adressen (fx `#/c/…/karmaLog`) åbnede den forkerte fane efter genindlæsning.

## 0.1.0 — 2026-11-16

- Første udgivelse: offline SR5-karakterark (PWA) med flere karakterer, moduler, skills, pools, modifiers/overrides, Play-dashboard, JSON-backup og PDF-eksport.
