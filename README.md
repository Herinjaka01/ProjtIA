# Climat Madagascar

c'est une Application web pour estimer le risque climatique mensuel (deficit de pluie, exces de pluie, mois chaud) sur les 11 villes de Madagascar et le risque de passage cyclonique a moins de 300 km sous 120 h

## Comprehesion du Projet

1. **Quel probleme résout votre projet ?**
   Estimer le risque climatique mensuel (deficit, exces, chaleur) dans 11 villes de Madagascar et le risque de passage cyclonique à moins de 300 km sous 120 h soit 5jrs.
2. **D'où viennent-ils nos données ?**
   De deux API publiques reelles : NASA POWER (1990–2024) pour le climat et NOAA IBTrACS v04r01 (depuis 1980) pour les cyclones.
3. **Pourquoi l'entraînement se termine en 2014 ?**
   Pour simuler le futur : on entraîne sur le passe et on évalue sur des années jamais vues.
4. **Comment on gere les valeurs manquantes ?**
   On ignore les `-999` et le mois `13` cote NASA POWER, et on teste `WMO_WIND`, `USA_WIND`, `REU_WIND` cote IBTrACS en ignorant les points sans vent.
5. **Y a t il une base de donnees ?**
   Non  il n'y a pas de BD mais les modeles entrainee et metrique sont enregistrés dans `modeles_web/modele.json` et `modeles_web/cyclone.json`.
6. **Ou s'execute la prediction ?**
    cotee serveur Node.js/Express, qui appelle `lib/modele.ts` et `lib/cyclone.ts`.
7. **Pourquoi une Random Forest est codee a la main ?**
    L'environnement web execute Node.js/TypeScript sans Python : les arbres et la régression logistique sont implémentés en TypeScript pur dans `lib/modele.ts`.
8. **Comment fonctionne `class_weight="balanced"` dans votre code ?**
    le `poidsEquilibres()` multiplie la classe positive par `n/(2*pos)` et la classe negative par `n/(2*neg)` dans le gradient logistique et le Gini des arbres.
9. **Quelles sont les ameliorations?**
    Des indices globaux (ENSO, IOD), la pression/vent atmosphérique, l'humidité du sol ou des données de stations locales (non vérifié : non testé dans ce projet).
10. **Comment testez-vous le projet ?**
    Par 10 tests unitaires Node (`npx tsx --test tests/test_serveur.ts tests/test_cyclone.ts`), `npm run lint` (`tsc --noEmit`) et `npm run build` (`vite build`).


## Fonctions de l'application

- **Prevision** : saisie de la ville, du mois, des 3 derniers cumuls de pluie (en mm), temperature (rn C) et humidite (en %), graphique de pluie annuelle, calcul du risque et comparaison a la normale mensuelle.
- **Resultats** : tableau comparatif des modeles (deficit), courbe ROC, tableau des cyclones, detail par ville replie, exces de pluie et mois chaud replies.
- **Cyclones**: saisie de la ville, du mois, de la position actuelle et 12 h avant ( en degres), du vent (km/h converti en noeuds), et estimation a droite.

## Technologies et versions

Environnement : 
- Node.js `v22.24.0`
- npm `10.9.9`.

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

- Herinjaka : `lib/donnees.ts`, `src/types.ts`, `src/components/VuePrediction.tsx`, `README.md` (donnees NASA POWER, nettoyage, normales et seuils `<= 2014`).
- Angela : `lib/modele.ts`, `src/components/VueModeles.tsx`, `src/components/GraphiquesModeles.tsx` (modeles climat, validation croisee, page Resultats et graphiques SVG).
- Francia : `server.ts`, `src/App.tsx`, `src/components/RetourUtilisateur.tsx`,(serveur API, interface, page Prevision et retours utilisateur).
- Angelie : `tests/test_serveur.ts`, `tests/test_cyclone.ts`, `.gitignore` (tests automatises et documentation).
- Fifaliana : `lib/cyclone.ts`, `src/components/VueCyclones.tsx` (donnees IBTrACS, split par cyclone, selection `2009-2014` et page Cyclones).

