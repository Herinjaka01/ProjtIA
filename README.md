# Climat Madagascar

c'est une Application web pour estimer le risque climatique mensuel (deficit de pluie, exces de pluie, mois chaud) sur les 11 villes de Madagascar et le risque de passage cyclonique a moins de 300 km sous 120 h

## Fonctions de l'application

- **Prevision** : saisie de la ville, du mois, des 3 derniers cumuls de pluie (en mm), temperature (rn C) et humidite (en %), graphique de pluie annuelle, calcul du risque et comparaison a la normale mensuelle.
- **Resultats** : tableau comparatif des modeles (deficit), courbe ROC, tableau des cyclones, detail par ville replie, exces de pluie et mois chaud replies.
- **Cyclones**: saisie de la ville, du mois, de la position actuelle et 12 h avant ( en degres), du vent (km/h converti en noeuds), et estimation a droite.

## Technologies et versions

Environnement verifie ici : Node.js `v22.24.0`, npm `10.9.9`.

Dependances :
- react `^19.0.1` pour l'interface
- vite `^8.3.0`  pour le front
- tailwindcss pour le styles
- express pour lr serveur API
- tsx `^4.21.0` 


## Commandes exactes

Pour l'Installation :
```bash
npm install
```

Lancement (port 3000) :
```bash
npm run dev
```
Tests TypeScript et build :
```bash
npx tsx --test tests/test_serveur.ts tests/test_cyclone.ts
npm run lint
npm run build
```

En Production : `npm start` execute `node server.ts` (`package.json`).

## Sources des donnees

- **Climat** : NASA POWER mensuel, `https://power.larc.nasa.gov/api/temporal/monthly/point` (`PRECTOTCORR`, `T2M`, `RH2M`, `1990-2024`, 11 villes).
- **Cyclones** : NOAA IBTrACS v04r01 bassin SI, `https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.SI.list.v04r01.csv` (depuis `1980`, heures `00/06/12/18` UTC, `30 <= lon <= 90`).


## Equipes et Tache

- Herinjaka : `lib/donnees.ts` (donnees NASA POWER, nettoyage, normales et seuils `<= 2014`).
- Angela : `lib/modele.ts`, `src/components/VueModeles.tsx`, `src/components/GraphiquesModeles.tsx` (modeles climat, validation croisee, page Resultats et graphiques SVG).
- Francia : `server.ts`, `src/App.tsx`, `src/types.ts`, `src/components/VuePrediction.tsx`, `src/components/RetourUtilisateur.tsx` (serveur API, interface, page Prevision et retours utilisateur).
- Angelie : `tests/test_serveur.ts`, `tests/test_cyclone.ts`, `README.md`, `.gitignore` (tests automatises et documentation).
- Fifaliana : `lib/cyclone.ts`, `src/components/VueCyclones.tsx` (donnees IBTrACS, split par cyclone, selection `2009-2014` et page Cyclones).

