// Responsable : Angela
// Entrainement comparatif multi-cibles (ponderation equilibree, seuil CV 5 plis sur train seulement).

import fs from "node:fs";
import path from "node:path";
import {
  ANNEE_COUPURE, LOCALITES, NOMS_LOCALITES, SEUIL_EXCES,
  obtenirNormale, obtenirValeurMensuelle, preparerJeuSupervise, telechargerDonneesNasa, validerEntrees,
  type EntreesUtilisateur, type ExempleSupervise, type ObservationMensuelle,
} from "./donnees.ts";

export const SEUIL_RISQUE_MODERE = 0.35;
export const SEUIL_RISQUE_ELEVE = 0.65;
export const CHEMIN_MODELE_WEB = path.resolve(process.cwd(), "modeles_web", "modele.json");

export type CibleClimat = "deficit" | "exces" | "chaud";
export interface MatriceConfusion { vp: number; fp: number; vn: number; fn: number; }
export interface PointRoc { fpr: number; tpr: number; }
export interface MetriquesModele { auc: number | null; rappel: number; precision: number; seuil_decision: number; matrice: MatriceConfusion; roc: PointRoc[]; }
export interface MetriquesLocalite { auc: number | null; rappel: number; precision: number; nb_test: number; nb_deficits: number; }
export interface PointPluieLocalite { annee: number; pluie_totale_mm: number; normale_annuelle_mm: number; }
interface NoeudArbre { feuille: boolean; proba: number; colonne?: number; seuil?: number; gauche?: NoeudArbre; droite?: NoeudArbre; }
export type ModeleAjuste =
  | { type: "majoritaire"; probabilite: number }
  | { type: "logistique"; moyennes: number[]; ecarts: number[]; poids: number[]; biais: number }
  | { type: "random_forest"; arbres: NoeudArbre[] };

export interface ModeleCibleEntraine { nom_modele: string; modele: ModeleAjuste; seuil_decision: number; metriques: Record<string, MetriquesModele>; taux_positif_test: number; }
export interface PaquetModele {
  nom_modele: string; modele: ModeleAjuste; seuil_decision: number;
  metriques: Record<string, MetriquesModele>; metriques_par_localite: Record<string, MetriquesLocalite>;
  cibles: Record<CibleClimat, ModeleCibleEntraine>;
  normales: Record<string, number>; seuils_chaleur: Record<string, number>;
  historique_par_localite: Record<string, PointPluieLocalite[]>;
  annee_coupure: number; nb_train: number; nb_test: number; taux_deficit_test: number; date_entrainement: string;
}

export const niveauRisque = (p: number): "Faible" | "Modéré" | "Élevé" =>
  p >= SEUIL_RISQUE_ELEVE ? "Élevé" : p >= SEUIL_RISQUE_MODERE ? "Modéré" : "Faible";

const sigmoide = (z: number) => 1 / (1 + Math.exp(-Math.max(-35, Math.min(35, z))));
const giniPondere = (posW: number, totalW: number) => (totalW > 0 ? 2 * (posW / totalW) * (1 - posW / totalW) : 0);

function creerRng(graine: number): () => number {
  let etat = graine >>> 0;
  return () => {
    etat = (etat + 0x6d2b79f5) >>> 0;
    let t = Math.imul(etat ^ (etat >>> 15), 1 | etat);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function encoderEntree(e: EntreesUtilisateur): number[] {
  const { lat, lon } = LOCALITES[e.localite];
  const v = [e.pluie_m1, e.pluie_m2, e.pluie_m3, e.temperature, e.humidite, lat, lon];
  for (const loc of NOMS_LOCALITES) v.push(e.localite === loc ? 1 : 0);
  for (let m = 1; m <= 12; m++) v.push(e.mois === m ? 1 : 0);
  return v;
}

export function poidsEquilibres(y: number[]): number[] {
  const n = y.length;
  const pos = y.reduce<number>((a, b) => a + b, 0);
  const neg = n - pos;
  if (pos === 0 || neg === 0) return new Array<number>(n).fill(1);
  // Equivalent a class_weight="balanced" dans scikit-learn.
  return y.map((v) => (v === 1 ? n / (2 * pos) : n / (2 * neg)));
}

export function standardiser(X: number[][], nbNum: number) {
  const n = X.length, d = X[0].length;
  const moyennes = new Array<number>(nbNum).fill(0);
  const ecarts = new Array<number>(nbNum).fill(1);
  for (let j = 0; j < nbNum; j++) {
    let s = 0, v = 0;
    for (let i = 0; i < n; i++) s += X[i][j];
    moyennes[j] = s / n;
    for (let i = 0; i < n; i++) v += (X[i][j] - moyennes[j]) ** 2;
    const sd = Math.sqrt(v / n);
    ecarts[j] = sd > 1e-8 ? sd : 1;
  }
  const Xs = X.map((l) => Array.from({ length: d }, (_, j) => (j < nbNum ? (l[j] - moyennes[j]) / ecarts[j] : l[j])));
  return { Xs, moyennes, ecarts };
}

export function entrainerMajoritaire(y: number[]): ModeleAjuste {
  return { type: "majoritaire", probabilite: y.reduce((a, b) => a + b, 0) / y.length >= 0.5 ? 1 : 0 };
}

export function entrainerLogistique(X: number[][], y: number[], nbNum: number, equilibre = true): ModeleAjuste {
  const { Xs, moyennes, ecarts } = standardiser(X, nbNum);
  const n = Xs.length, d = Xs[0].length;
  const poidsEx = equilibre ? poidsEquilibres(y) : new Array<number>(n).fill(1);
  const sommePoids = poidsEx.reduce((a, b) => a + b, 0);
  const poids = new Array<number>(d).fill(0);
  let biais = 0;

  for (let it = 0; it < 600; it++) {
    const gradW = new Array<number>(d).fill(0);
    let gradB = 0;
    for (let i = 0; i < n; i++) {
      const xi = Xs[i];
      let z = biais;
      for (let j = 0; j < d; j++) z += poids[j] * xi[j];
      const err = (sigmoide(z) - y[i]) * poidsEx[i];
      gradB += err;
      for (let j = 0; j < d; j++) gradW[j] += err * xi[j];
    }
    const lr = 0.25 / (1 + 0.002 * it);
    biais -= (lr * gradB) / sommePoids;
    for (let j = 0; j < d; j++) poids[j] -= lr * (gradW[j] / sommePoids + (1.0 / n) * poids[j]);
  }
  return { type: "logistique", moyennes, ecarts, poids, biais };
}

function construireArbre(
  X: number[][], y: number[], poidsEx: number[], indices: number[],
  profondeur: number, profondeurMax: number, minFeuille: number, rng: () => number
): NoeudArbre {
  const n = indices.length;
  let posW = 0, totalW = 0;
  for (const idx of indices) { totalW += poidsEx[idx]; if (y[idx] === 1) posW += poidsEx[idx]; }
  const proba = totalW > 0 ? posW / totalW : 0;
  if (profondeur >= profondeurMax || n < minFeuille * 2 || posW <= 0 || posW >= totalW) return { feuille: true, proba };

  const d = X[0].length, nbCols = Math.max(1, Math.floor(Math.sqrt(d)));
  const pool = Array.from({ length: d }, (_, k) => k);
  const candidates: number[] = [];
  for (let k = 0; k < nbCols; k++) {
    const pick = k + Math.floor(rng() * (d - k));
    [pool[k], pool[pick]] = [pool[pick], pool[k]];
    candidates.push(pool[k]);
  }

  let meilleureImpurete = giniPondere(posW, totalW), meilleureCol = -1, meilleurSeuil = 0;
  for (const col of candidates) {
    const vals = indices.map((i) => X[i][col]).sort((a, b) => a - b);
    const uniques = vals.filter((v, i) => i === 0 || v !== vals[i - 1]);
    if (uniques.length <= 1) continue;
    const pas = Math.max(1, Math.floor(uniques.length / 10));
    for (let k = 0; k < uniques.length - 1; k += pas) {
      const seuil = (uniques[k] + uniques[k + 1]) / 2;
      let nG = 0, wG = 0, posWG = 0;
      for (const idx of indices) {
        if (X[idx][col] <= seuil) { nG++; wG += poidsEx[idx]; if (y[idx] === 1) posWG += poidsEx[idx]; }
      }
      if (nG < minFeuille || n - nG < minFeuille) continue;
      const impurete = (wG / totalW) * giniPondere(posWG, wG) + ((totalW - wG) / totalW) * giniPondere(posW - posWG, totalW - wG);
      if (impurete < meilleureImpurete - 1e-9) { meilleureImpurete = impurete; meilleureCol = col; meilleurSeuil = seuil; }
    }
  }
  if (meilleureCol === -1) return { feuille: true, proba };

  const gaucheIdx: number[] = [], droiteIdx: number[] = [];
  for (const idx of indices) (X[idx][meilleureCol] <= meilleurSeuil ? gaucheIdx : droiteIdx).push(idx);
  return {
    feuille: false, proba, colonne: meilleureCol, seuil: meilleurSeuil,
    gauche: construireArbre(X, y, poidsEx, gaucheIdx, profondeur + 1, profondeurMax, minFeuille, rng),
    droite: construireArbre(X, y, poidsEx, droiteIdx, profondeur + 1, profondeurMax, minFeuille, rng),
  };
}

export function entrainerRandomForest(X: number[][], y: number[], nbArbres = 80, equilibre = true): ModeleAjuste {
  const rng = creerRng(42), n = X.length;
  const poidsEx = equilibre ? poidsEquilibres(y) : new Array<number>(n).fill(1);
  // shortcut: 80 arbres en JS pur pour rester rapide sous Express.
  const arbres = Array.from({ length: nbArbres }, () =>
    construireArbre(X, y, poidsEx, Array.from({ length: n }, () => Math.floor(rng() * n)), 0, 6, 4, rng)
  );
  return { type: "random_forest", arbres };
}

export function predireProba(modele: ModeleAjuste, x: number[]): number {
  if (modele.type === "majoritaire") return modele.probabilite;
  if (modele.type === "logistique") {
    let z = modele.biais;
    for (let j = 0; j < x.length; j++) z += modele.poids[j] * (j < modele.moyennes.length ? (x[j] - modele.moyennes[j]) / modele.ecarts[j] : x[j]);
    return sigmoide(z);
  }
  let somme = 0;
  for (const arbre of modele.arbres) {
    let noeud = arbre;
    while (!noeud.feuille && noeud.colonne !== undefined && noeud.seuil !== undefined) {
      noeud = x[noeud.colonne] <= noeud.seuil ? noeud.gauche! : noeud.droite!;
    }
    somme += noeud.proba;
  }
  return somme / modele.arbres.length;
}

export function compterMatrice(y: number[], preds: number[]): MatriceConfusion {
  let vp = 0, fp = 0, vn = 0, fn = 0;
  for (let i = 0; i < y.length; i++) {
    if (preds[i] === 1) { if (y[i] === 1) vp++; else fp++; }
    else { if (y[i] === 0) vn++; else fn++; }
  }
  return { vp, fp, vn, fn };
}

export function exactitudeEquilibree(m: MatriceConfusion): number {
  const sens = m.vp + m.fn > 0 ? m.vp / (m.vp + m.fn) : 0;
  const spec = m.vn + m.fp > 0 ? m.vn / (m.vn + m.fp) : 0;
  return (sens + spec) / 2;
}

export function calculerAuc(y: number[], probas: number[]): number | null {
  const paires = y.map((label, i) => ({ label, score: probas[i] })).sort((a, b) => a.score - b.score);
  const nbPos = paires.filter((p) => p.label === 1).length, nbNeg = paires.length - nbPos;
  if (nbPos === 0 || nbNeg === 0) return null;
  let sommeRangsPos = 0, i = 0;
  while (i < paires.length) {
    let j = i;
    while (j < paires.length && paires[j].score === paires[i].score) j++;
    const rangMoyen = (i + 1 + j) / 2;
    for (let k = i; k < j; k++) if (paires[k].label === 1) sommeRangsPos += rangMoyen;
    i = j;
  }
  return (sommeRangsPos - (nbPos * (nbPos + 1)) / 2) / (nbPos * nbNeg);
}

export function calculerCourbeRoc(y: number[], probas: number[]): PointRoc[] {
  const nbPos = y.filter((v) => v === 1).length, nbNeg = y.length - nbPos;
  if (nbPos === 0 || nbNeg === 0) return [{ fpr: 0, tpr: 0 }, { fpr: 1, tpr: 1 }];
  return Array.from({ length: 26 }, (_, k) => {
    const m = compterMatrice(y, probas.map((p) => (p >= k / 25 ? 1 : 0)));
    return { fpr: m.fp / nbNeg, tpr: m.vp / nbPos };
  }).sort((a, b) => a.fpr - b.fpr || a.tpr - b.tpr);
}

export function choisirSeuilEquilibre(yVal: number[], probasVal: number[]): number {
  let meilleurSeuil = 0.5, meilleurScore = -1;
  // Seuil choisi sur validation interne de l'entrainement (jamais sur le test).
  for (let k = 25; k <= 75; k++) {
    const seuil = k / 100;
    const score = exactitudeEquilibree(compterMatrice(yVal, probasVal.map((p) => (p >= seuil ? 1 : 0))));
    if (score > meilleurScore + 1e-9) { meilleurScore = score; meilleurSeuil = seuil; }
  }
  return meilleurSeuil;
}

export function calculerMetriques(y: number[], probas: number[], seuil = 0.5): MetriquesModele {
  const matrice = compterMatrice(y, probas.map((p) => (p >= seuil ? 1 : 0)));
  return {
    auc: calculerAuc(y, probas),
    rappel: matrice.vp + matrice.fn > 0 ? matrice.vp / (matrice.vp + matrice.fn) : 0,
    precision: matrice.vp + matrice.fp > 0 ? matrice.vp / (matrice.vp + matrice.fp) : 0,
    seuil_decision: seuil, matrice, roc: calculerCourbeRoc(y, probas),
  };
}

function calculerHistoriqueParLocalite(observations: ObservationMensuelle[], normales: Record<string, number>) {
  const parLoc = new Map<string, Map<number, number>>();
  for (const obs of observations) {
    let carte = parLoc.get(obs.localite);
    if (!carte) parLoc.set(obs.localite, (carte = new Map()));
    carte.set(obs.annee, (carte.get(obs.annee) ?? 0) + obs.pluie_mm);
  }
  const resultat: Record<string, PointPluieLocalite[]> = {};
  for (const loc of NOMS_LOCALITES) {
    let normaleAnnuelle = 0;
    for (let m = 1; m <= 12; m++) normaleAnnuelle += obtenirNormale(normales, loc, m) ?? 0;
    resultat[loc] = Array.from(parLoc.get(loc)?.entries() ?? [])
      .sort((a, b) => a[0] - b[0])
      .map(([annee, pluie_totale_mm]) => ({ annee, pluie_totale_mm, normale_annuelle_mm: normaleAnnuelle }));
  }
  return resultat;
}

function entrainerCible(train: ExempleSupervise[], test: ExempleSupervise[], cible: CibleClimat): ModeleCibleEntraine {
  const xTrain = train.map(encoderEntree), yTrain = train.map((r) => r[cible]);
  const xTest = test.map(encoderEntree), yTest = test.map((r) => r[cible]);
  const anneesTrain = Array.from(new Set(train.map((r) => r.annee_cible))).sort((a, b) => a - b);
  const nbPlis = Math.min(5, anneesTrain.length);
  const aVal = nbPlis >= 3 && train.length >= 60;

  const fabriques: Array<[string, (X: number[][], y: number[]) => ModeleAjuste, boolean]> = [
    ["Classe majoritaire", (_X, y) => entrainerMajoritaire(y), false],
    ["Régression logistique", (X, y) => entrainerLogistique(X, y, 7, true), true],
    ["Random Forest", (X, y) => entrainerRandomForest(X, y, 80, true), true],
  ];

  const metriques: Record<string, MetriquesModele> = {};
  let meilleurNom = fabriques[0][0], meilleurModele = entrainerMajoritaire(yTrain), meilleurSeuil = 0.5, meilleurScore = -1;

  for (const [nom, construire, optimiserSeuil] of fabriques) {
    let seuil = 0.5;
    if (optimiserSeuil && aVal) {
      const yOof: number[] = [], pOof: number[] = [];
      for (let pli = 0; pli < nbPlis; pli++) {
        const anneesVal = new Set(anneesTrain.filter((_, idx) => idx % nbPlis === pli));
        const subTrain = train.filter((r) => !anneesVal.has(r.annee_cible));
        const subVal = train.filter((r) => anneesVal.has(r.annee_cible));
        if (subTrain.length < 10 || subVal.length === 0) continue;
        const mPli = construire(subTrain.map(encoderEntree), subTrain.map((r) => r[cible]));
        for (const r of subVal) { yOof.push(r[cible]); pOof.push(predireProba(mPli, encoderEntree(r))); }
      }
      if (yOof.length > 0) seuil = choisirSeuilEquilibre(yOof, pOof);
    }
    const modele = construire(xTrain, yTrain);
    const m = calculerMetriques(yTest, xTest.map((x) => predireProba(modele, x)), seuil);
    metriques[nom] = m;
    if ((m.auc ?? -1) > meilleurScore) {
      meilleurScore = m.auc ?? -1; meilleurNom = nom; meilleurModele = modele; meilleurSeuil = seuil;
    }
  }
  return { nom_modele: meilleurNom, modele: meilleurModele, seuil_decision: meilleurSeuil, metriques, taux_positif_test: yTest.reduce<number>((a, b) => a + b, 0) / yTest.length };
}

export function entrainerDepuisObservations(observations: ObservationMensuelle[], anneeCoupure = ANNEE_COUPURE): PaquetModele {
  const { jeu, normales, seuilsChaleur } = preparerJeuSupervise(observations, anneeCoupure);
  const train = jeu.filter((r) => r.annee_cible <= anneeCoupure);
  const test = jeu.filter((r) => r.annee_cible > anneeCoupure);
  if (train.length === 0 || test.length === 0) throw new Error("Découpage temporel invalide : entraînement ou test vide.");

  const cibles: Record<CibleClimat, ModeleCibleEntraine> = {
    deficit: entrainerCible(train, test, "deficit"),
    exces: entrainerCible(train, test, "exces"),
    chaud: entrainerCible(train, test, "chaud"),
  };

  const xTest = test.map(encoderEntree);
  const metriques_par_localite: Record<string, MetriquesLocalite> = {};
  for (const loc of NOMS_LOCALITES) {
    const idx = test.map((r, i) => (r.localite === loc ? i : -1)).filter((i) => i >= 0);
    if (idx.length === 0) continue;
    const yLoc = idx.map((i) => test[i].deficit);
    const mLoc = calculerMetriques(yLoc, idx.map((i) => predireProba(cibles.deficit.modele, xTest[i])), cibles.deficit.seuil_decision);
    metriques_par_localite[loc] = { auc: mLoc.auc, rappel: mLoc.rappel, precision: mLoc.precision, nb_test: yLoc.length, nb_deficits: yLoc.reduce<number>((a, b) => a + b, 0) };
  }

  return {
    nom_modele: cibles.deficit.nom_modele, modele: cibles.deficit.modele,
    seuil_decision: cibles.deficit.seuil_decision, metriques: cibles.deficit.metriques,
    metriques_par_localite, cibles, normales, seuils_chaleur: seuilsChaleur,
    historique_par_localite: calculerHistoriqueParLocalite(observations, normales),
    annee_coupure: anneeCoupure, nb_train: train.length, nb_test: test.length,
    taux_deficit_test: cibles.deficit.taux_positif_test, date_entrainement: new Date().toISOString(),
  };
}

export async function entrainerEtSauvegarder(chemin = CHEMIN_MODELE_WEB): Promise<PaquetModele> {
  const paquet = entrainerDepuisObservations(await telechargerDonneesNasa());
  fs.mkdirSync(path.dirname(chemin), { recursive: true });
  fs.writeFileSync(chemin, JSON.stringify(paquet), "utf8");
  return paquet;
}

export function chargerModele(chemin = CHEMIN_MODELE_WEB): PaquetModele | null {
  if (!fs.existsSync(chemin)) return null;
  try {
    const c = JSON.parse(fs.readFileSync(chemin, "utf8")) as Partial<PaquetModele>;
    return c.cibles && c.seuils_chaleur && c.metriques_par_localite && c.historique_par_localite && typeof c.seuil_decision === "number"
      ? (c as PaquetModele) : null;
  } catch { return null; }
}

export function predire(entreesBrutes: Record<string, unknown>, paquet: PaquetModele) {
  const entrees = validerEntrees(entreesBrutes);
  const vecteur = encoderEntree(entrees);
  const moisSuivant = entrees.mois === 12 ? 1 : entrees.mois + 1;
  const normaleMm = obtenirNormale(paquet.normales, entrees.localite, moisSuivant);
  const probDeficit = predireProba(paquet.cibles.deficit.modele, vecteur);
  const probExces = predireProba(paquet.cibles.exces.modele, vecteur);
  const probChaud = predireProba(paquet.cibles.chaud.modele, vecteur);
  return {
    risque: niveauRisque(probDeficit),
    probabilite: probDeficit,
    pluie_saisie_mm: entrees.pluie_m1,
    normale_mois_actuel_mm: obtenirNormale(paquet.normales, entrees.localite, entrees.mois),
    normale_mois_suivant_mm: normaleMm,
    modele_utilise: paquet.cibles.deficit.nom_modele,
    seuil_decision: paquet.cibles.deficit.seuil_decision,
    exces_pluie: { risque: niveauRisque(probExces), probabilite: probExces, seuil_mm: normaleMm !== null ? normaleMm * SEUIL_EXCES : null, modele_utilise: paquet.cibles.exces.nom_modele },
    mois_chaud: { risque: niveauRisque(probChaud), probabilite: probChaud, seuil_temp_c: obtenirValeurMensuelle(paquet.seuils_chaleur, entrees.localite, moisSuivant), modele_utilise: paquet.cibles.chaud.nom_modele },
  };
}
