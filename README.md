# Climat Madagascar

Application web d'etude pour estimer le risque climatique mensuel (deficit de pluie, exces de pluie, mois chaud) sur 11 villes de Madagascar et le risque de passage cyclonique a moins de 300 km sous 120 h. Aucune base de donnees n'est utilisee : les modeles entraines sont enregistres dans `modeles_web/`.

## Fonctions de l'application

- **Prevision** (`src/components/VuePrediction.tsx`) : saisie de la ville, du mois, des 3 derniers cumuls de pluie (mm), temperature (C) et humidite (%), graphique de pluie annuelle, calcul du risque et comparaison a la normale mensuelle.
- **Resultats** (`src/components/VueModeles.tsx`) : tableau comparatif des modeles (deficit), courbe ROC, tableau des cyclones sans defilement horizontal, detail par ville replie, exces de pluie et mois chaud replies.
- **Cyclones** (`src/components/VueCyclones.tsx`) : saisie de la ville, du mois, de la position actuelle et 12 h avant (degres), du vent (km/h converti en noeuds), et estimation a droite.
- **Retours utilisateur** (`src/components/RetourUtilisateur.tsx`) : squelettes de chargement, erreurs sous chaque champ, effacement de l'ancien resultat si une valeur change, modale centree floutee (`Prevision prete` / `Calcul impossible`), `aria-live` et `prefers-reduced-motion` (`src/index.css`).

## Technologies et versions

Environnement verifie ici : Node.js `v22.24.0`, npm `10.9.9`.

Dependances (`package.json`) :
- `react` `^19.0.1` et `react-dom` `^19.0.1` (interface)
- `vite` `^8.3.0` et `@vitejs/plugin-react` `^6.1.1` (build front)
- `tailwindcss` `^4.3.3` et `@tailwindcss/vite` `^4.3.3` (styles)
- `express` `^4.21.2` (serveur API)
- `tsx` `^4.21.0` (execution TypeScript du serveur et des tests)
- `typescript` `^7.0.2` (verification des types)
- `@types/node` `^22.14.0`, `@types/express` `^4.17.21`, `@types/react` `^19.3.0`, `@types/react-dom` `^19.3.0`
- `esbuild` `^0.28.0`, `autoprefixer` `^10.4.21`
- Presents dans `package.json` mais non utilises par le code source : `@google/genai` `^2.4.0`, `lucide-react` `^0.546.0`, `dotenv` `^17.2.3`

Note : aucune bibliotheque ML externe n'est utilisee cote web ; la regression logistique et la Random Forest sont codees dans `lib/modele.ts`.

## Arborescence

- `server.ts` : serveur Express (port `3000`) et routes `/api/etat`, `/api/entrainer`, `/api/predire`, `/api/cyclone/etat`, `/api/cyclone/entrainer`, `/api/cyclone/predire`.
- `lib/donnees.ts` : 11 villes, telechargement NASA POWER, nettoyage, normales et seuils de chaleur (`<= 2014`), validation.
- `lib/modele.ts` : classe majoritaire, regression logistique et Random Forest (80 arbres), ponderation equilibree, seuil par validation croisee 5 plis (`<= 2014`, exactitude equilibree), sauvegarde/lecture JSON.
- `lib/cyclone.ts` : telechargement et parsing IBTrACS SI, decoupage par identifiant `SID`, selection sur `2009-2014`, prolongation en ligne droite, regression logistique et Random Forest (50 arbres), prediction.
- `modeles_web/modele.json` : modele climat entraine, normales, seuils et metriques.
- `modeles_web/cyclone.json` : modele cyclone entraine et metriques.
- `src/App.tsx` : navigation `Prevision`, `Resultats`, `Cyclones`.
- `src/main.tsx` : point d'entree React.
- `src/index.css` : theme Tailwind, couleur d'accent `#1f5e3b`, animations et `prefers-reduced-motion`.
- `src/types.ts` : types partages et formatage decimal `fmt()` a virgule.
- `src/components/VuePrediction.tsx` : formulaire et resultat `Prevision`.
- `src/components/VueModeles.tsx` : tableaux et courbe ROC `Resultats`.
- `src/components/VueCyclones.tsx` : formulaire et resultat `Cyclones`.
- `src/components/GraphiquesModeles.tsx` : graphiques SVG (pluie annuelle, courbe ROC, normales, historique).
- `src/components/RetourUtilisateur.tsx` : squelettes gris et modale succes/erreur.
- `tests/test_serveur.ts` : 6 tests unitaires donnees et modele climat.
- `tests/test_cyclone.ts` : 4 tests unitaires IBTrACS et modele cyclone.
- `index.html`, `vite.config.ts`, `tsconfig.json`, `package.json`, `.env.example`, `.gitignore`, `bun.lock`, `metadata.json` : configuration web et metadonnees (`GUIDE.md` est exclu du depot via `.gitignore`).

## Commandes exactes

Installation :
```bash
npm install
```

Lancement en developpement (port `3000`) :
```bash
npm run dev
```

Entrainement reel (optionnel, `modeles_web/*.json` sont deja fournis) :
```bash
npx tsx -e 'import { entrainerEtSauvegarder } from "./lib/modele.ts"; entrainerEtSauvegarder().then(() => console.log("OK"));'
npx tsx -e 'import { entrainerCycloneEtSauvegarder } from "./lib/cyclone.ts"; entrainerCycloneEtSauvegarder().then(() => console.log("OK"));'
```
L'entrainement est aussi declenchable via `POST /api/entrainer` et `POST /api/cyclone/entrainer` (`server.ts`) si les fichiers JSON sont absents.

Tests, verification TypeScript et build :
```bash
npx tsx --test tests/test_serveur.ts tests/test_cyclone.ts
npm run lint
npm run build
```

Production : `npm start` execute `node server.ts` (`package.json`).

## Sources des donnees

- **Climat (`lib/donnees.ts`)** : NASA POWER mensuel, `https://power.larc.nasa.gov/api/temporal/monthly/point` (`PRECTOTCORR`, `T2M`, `RH2M`, `1990-2024`, 11 villes).
- **Cyclones (`lib/cyclone.ts`)** : NOAA IBTrACS v04r01 bassin SI, `https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.SI.list.v04r01.csv` (depuis `1980`, heures `00/06/12/18` UTC, `30 <= lon <= 90`).

## Resultats enregistres (test > 2014)

Source : `modeles_web/modele.json` (`3 267` exemples train `<= 2014`, `1 320` test `> 2014`, entraine le `2026-12-29`).

Deficit de pluie (`< 75 %` de la normale, `607` reels en test) :
- Classe majoritaire : AUC `0,500`, rappel `0,000`, precision `0,000`, VP/FP/FN/VN `0/0/607/713`
- Regression logistique (seuil `0,45`) : AUC `0,643`, rappel `0,791`, precision `0,530`, VP/FP/FN/VN `480/426/127/287`
- Random Forest retenue (seuil `0,48`) : AUC `0,650`, rappel `0,699`, precision `0,544`, VP/FP/FN/VN `424/355/183/358` (`779` deficits annonces)

Autres cibles climat (Random Forest retenue) :
- Exces de pluie (`> 125 %`, seuil `0,30`) : AUC `0,529`, rappel `1,000`, precision `0,266`, VP/FP/FN/VN `351/967/0/2`
- Mois chaud (`> 75e` centile, seuil `0,37`) : AUC `0,651`, rappel `0,996`, precision `0,547`, VP/FP/FN/VN `689/570/3/58`

Cyclones (`modeles_web/cyclone.json`, `19 718` points, `1 136` vents manquants ignores, `427` cyclones train `<= 2014`, `139` test `> 2014`) :
- Selection sur `2009-2014` : Random Forest AUC `0,938` (retenue), Prolongation en ligne droite AUC `0,936`, Regression logistique AUC `0,915`.
- Test `> 2014` : Prolongation en ligne droite AUC `0,901` (rappel `0,524`, precision `0,504`, `1762/1733/1601/45823`), Random Forest (seuil `0,58`) AUC `0,890` (rappel `0,694`, precision `0,275`, `2334/6160/1029/41396`), Regression logistique (seuil `0,52`) AUC `0,882` (rappel `0,853`, precision `0,204`, `2870/11215/493/36341`).

## Limites

- Toamasina : AUC `0,493`, rappel `0,000`, precision `0,000` (non exploitable).
- Antsiranana : rappel `0,036`, precision `0,077`. Antananarivo : rappel `0,250`. Fianarantsoa : rappel `0,346`.
- Villes du Sud (Toliara, Betioky, Ampanihy, Ejeda, Ambovombe, Tsihombe) : rappels entre `0,875` et `0,945`, mais beaucoup de fausses alertes (precisions entre `0,352` et `0,707`).
- Exces de pluie (`1 318/1 320` annonces) et mois chaud (`1 259/1 320` annonces) : les seuils bas declenchent presque toujours une alerte.
- Cyclones : `lib/cyclone.ts` echantillonne l'entrainement de facon deterministe a `12 000` lignes maximum, et la prolongation en ligne droite obtient une meilleure AUC et precision que la Random Forest sur le test `> 2014`.
- Pas de base de donnees : un reentrainement sur un hebergement ephemere peut etre perdu au redemarrage.

## Equipe

- Herinjaka : `lib/donnees.ts` (donnees NASA POWER, nettoyage, normales et seuils `<= 2014`).
- Angela : `lib/modele.ts`, `src/components/VueModeles.tsx`, `src/components/GraphiquesModeles.tsx` (modeles climat, validation croisee, page Resultats et graphiques SVG).
- Francia : `server.ts`, `src/App.tsx`, `src/types.ts`, `src/components/VuePrediction.tsx`, `src/components/RetourUtilisateur.tsx` (serveur API, interface, page Prevision et retours utilisateur).
- Angelie : `tests/test_serveur.ts`, `tests/test_cyclone.ts`, `README.md`, `.gitignore` (tests automatises et documentation).
- Fifaliana : `lib/cyclone.ts`, `src/components/VueCyclones.tsx` (donnees IBTrACS, split par cyclone, selection `2009-2014` et page Cyclones).

