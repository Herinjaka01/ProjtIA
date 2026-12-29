// Responsable : Fifaliana
// Module IBTrACS SI v04r01, validation, split strict par cyclone et prediction.

import fs from "node:fs";
import path from "node:path";
import { ANNEE_COUPURE, LOCALITES, NOMS_LOCALITES } from "./donnees.ts";
import {
  calculerMetriques, choisirSeuilEquilibre, compterMatrice, entrainerLogistique,
  entrainerRandomForest, exactitudeEquilibree, niveauRisque, predireProba,
  type MetriquesModele, type ModeleAjuste,
} from "./modele.ts";

export const URL_IBTRACS_SI =
  "https://www.ncei.noaa.gov/data/international-best-track-archive-for-climate-stewardship-ibtracs/v04r01/access/csv/ibtracs.SI.list.v04r01.csv";
export const CHEMIN_MODELE_CYCLONE_WEB = path.resolve(process.cwd(), "modeles_web", "cyclone.json");
export const ANNEE_DEBUT_CYCLONE = 1980;
export const RAYON_IMPACT_KM = 300;
export const HORIZON_HEURES = 120;
export const KMH_PAR_NOEUD = 1.852;

const COLONNES_VENT = ["WMO_WIND", "USA_WIND", "REU_WIND"] as const;
const HEURES_SYNOPTIQUES = new Set([0, 6, 12, 18]);

export interface PointCyclone { sid: string; ts: number; annee: number; mois: number; lat: number; lon: number; vent_kt: number; }
export interface ExempleCyclone {
  sid: string; annee_sid: number; ville: string; lat: number; lon: number;
  dlat_12h: number; dlon_12h: number; deplacement_km: number; vent_kt: number;
  mois: number; distance_km: number; pred_droite: 0 | 1; score_droite: number; impact: 0 | 1;
}
export interface ScoreValidation { auc: number | null; rappel: number; precision: number; }
export interface PaquetCyclone {
  nom_modele: string; modele: ModeleAjuste | null; seuil_decision: number;
  metriques: Record<string, MetriquesModele>; selection_validation: Record<string, ScoreValidation>;
  annee_coupure: number; nb_points: number; nb_vent_manquant: number;
  nb_train: number; nb_test: number; nb_cyclones_train: number; nb_cyclones_test: number;
  taux_impact_test: number; date_entrainement: string;
}

export class ErreurIbtracs extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurIbtracs";
  }
}

export function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dp = (lat2 - lat1) * rad, dl = (lon2 - lon1) * rad;
  const a = Math.sin(dp / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dl / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(a)));
}

const ecartLon = (lon: number, prec: number) => {
  const d = lon - prec;
  return d > 180 ? d - 360 : d < -180 ? d + 360 : d;
};

export function distanceMinProlongationDroiteKm(lat: number, lon: number, dlat12h: number, dlon12h: number, vLat: number, vLon: number): number {
  let dmin = haversineKm(lat, lon, vLat, vLon);
  for (let h = 6; h <= HORIZON_HEURES; h += 6) {
    const latP = Math.max(-90, Math.min(90, lat + dlat12h * (h / 12)));
    dmin = Math.min(dmin, haversineKm(latP, lon + dlon12h * (h / 12), vLat, vLon));
  }
  return dmin;
}

function calculerCinematique(lat: number, lon: number, lat12h: number, lon12h: number, vLat: number, vLon: number) {
  const dlat = lat - lat12h, dlon = ecartLon(lon, lon12h);
  return {
    dlat, dlon,
    deplacement: haversineKm(lat12h, lon12h, lat, lon),
    distance: haversineKm(lat, lon, vLat, vLon),
    droiteMin: distanceMinProlongationDroiteKm(lat, lon, dlat, dlon, vLat, vLon),
  };
}

export function validerEntreesCyclone(brut: Record<string, unknown>) {
  const { ville, mois } = brut;
  if (typeof ville !== "string" || !(ville in LOCALITES)) {
    throw new Error(`Ville invalide. Choisissez parmi : ${NOMS_LOCALITES.join(", ")}.`);
  }
  if (typeof mois !== "number" || !Number.isInteger(mois) || mois < 1 || mois > 12) {
    throw new Error("Mois invalide. Indiquez un entier entre 1 et 12.");
  }
  const bornes: ReadonlyArray<[string, string, number, number]> = [
    ["lat", "latitude actuelle", -90, 90], ["lon", "longitude actuelle", -180, 180],
    ["lat_12h", "latitude 12 h avant", -90, 90], ["lon_12h", "longitude 12 h avant", -180, 180],
    ["vent_kmh", "vent (km/h)", 0, 400],
  ];
  const v: Record<string, number> = {};
  for (const [cle, lib, mini, maxi] of bornes) {
    const val = brut[cle];
    if (typeof val !== "number" || !Number.isFinite(val) || val < mini || val > maxi) {
      throw new Error(`Corrigez la valeur de ${lib} : entre ${mini} et ${maxi}.`);
    }
    v[cle] = val;
  }
  return { ville, mois, lat: v.lat, lon: v.lon, lat_12h: v.lat_12h, lon_12h: v.lon_12h, vent_kmh: v.vent_kmh, vent_kt: v.vent_kmh / KMH_PAR_NOEUD };
}

function decoderLigneCsv(ligne: string): string[] {
  const champs: string[] = [];
  let courant = "", guillemets = false;
  for (const ch of ligne) {
    if (ch === '"') guillemets = !guillemets;
    else if (ch === "," && !guillemets) { champs.push(courant); courant = ""; }
    else courant += ch;
  }
  champs.push(courant);
  return champs;
}

export function parserCsvIbtracs(texte: string): { points: PointCyclone[]; ventManquant: number } {
  const lignes = texte.split(/\r?\n/);
  if (lignes.length < 3) throw new ErreurIbtracs("CSV IBTrACS vide ou incomplet.");
  const entetes = decoderLigneCsv(lignes[0]).map((h) => h.trim());
  const index = new Map(entetes.map((h, i) => [h, i]));
  const iSid = index.get("SID"), iTime = index.get("ISO_TIME"), iLat = index.get("LAT"), iLon = index.get("LON");
  const iVents = COLONNES_VENT.map((c) => index.get(c)).filter((v): v is number => v !== undefined);
  if (iSid === undefined || iTime === undefined || iLat === undefined || iLon === undefined) {
    throw new ErreurIbtracs("Colonnes IBTrACS attendues absentes du fichier CSV.");
  }

  const points: PointCyclone[] = [];
  let ventManquant = 0;
  // Ligne 1 (index 1) = unites dans IBTrACS, ignoree.
  for (let k = 2; k < lignes.length; k++) {
    if (!lignes[k]) continue;
    const cols = decoderLigneCsv(lignes[k]);
    if (cols.length < entetes.length) continue;
    const m = /^(\d{4})-(\d{2})-(\d{2}) (\d{2}):(\d{2}):(\d{2})$/.exec(cols[iTime].trim());
    if (!m) continue;
    const annee = +m[1], mois = +m[2], jour = +m[3], heure = +m[4], minute = +m[5];
    if (annee < ANNEE_DEBUT_CYCLONE || !HEURES_SYNOPTIQUES.has(heure) || minute !== 0) continue;

    const lat = Number(cols[iLat].trim()), lon = Number(cols[iLon].trim());
    if (!Number.isFinite(lat) || !Number.isFinite(lon) || lon < 30 || lon > 90 || lat < -90 || lat > 90) continue;

    let vent: number | null = null;
    for (const iV of iVents) {
      const txt = cols[iV].trim();
      const val = txt ? Number(txt) : NaN;
      if (Number.isFinite(val) && val >= 0 && val <= 250) { vent = val; break; }
    }
    if (vent === null) { ventManquant++; continue; }

    points.push({ sid: cols[iSid].trim(), ts: Math.floor(Date.UTC(annee, mois - 1, jour, heure) / 1000), annee, mois, lat, lon, vent_kt: vent });
  }
  if (points.length === 0) throw new ErreurIbtracs("Aucun point cyclonique exploitable trouve apres filtrage.");
  return { points, ventManquant };
}

export async function telechargerIbtracs(options: { timeoutMs?: number; fetchFn?: typeof fetch } = {}) {
  const controleur = new AbortController();
  const minuterie = setTimeout(() => controleur.abort(), options.timeoutMs ?? 60000);
  try {
    const res = await (options.fetchFn ?? fetch)(URL_IBTRACS_SI, { signal: controleur.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return parserCsvIbtracs(await res.text());
  } catch (err) {
    if (err instanceof ErreurIbtracs) throw err;
    throw new ErreurIbtracs("Impossible de telecharger IBTrACS SI (NOAA). Verifiez la connexion puis reessayez.");
  } finally {
    clearTimeout(minuterie);
  }
}

export function construireJeuCyclone(points: PointCyclone[]): ExempleCyclone[] {
  const parSid = new Map<string, PointCyclone[]>();
  for (const pt of points) {
    const l = parSid.get(pt.sid) ?? [];
    l.push(pt);
    parSid.set(pt.sid, l);
  }
  const exemples: ExempleCyclone[] = [];
  for (const [sid, liste] of parSid) {
    liste.sort((a, b) => a.ts - b.ts);
    const anneeSid = Math.max(...liste.map((p) => p.annee));
    const parTs = new Map(liste.map((p) => [p.ts, p]));

    for (let i = 0; i < liste.length; i++) {
      const pt = liste[i], prev = parTs.get(pt.ts - 12 * 3600);
      if (!prev) continue;
      const futurs: PointCyclone[] = [];
      for (let j = i + 1; j < liste.length; j++) {
        const dt = liste[j].ts - pt.ts;
        if (dt > HORIZON_HEURES * 3600) break;
        if (dt > 0) futurs.push(liste[j]);
      }
      if (futurs.length === 0) continue;

      for (const ville of NOMS_LOCALITES) {
        const c = LOCALITES[ville];
        const kin = calculerCinematique(pt.lat, pt.lon, prev.lat, prev.lon, c.lat, c.lon);
        exemples.push({
          sid, annee_sid: anneeSid, ville, lat: pt.lat, lon: pt.lon,
          dlat_12h: kin.dlat, dlon_12h: kin.dlon, deplacement_km: kin.deplacement,
          vent_kt: pt.vent_kt, mois: pt.mois, distance_km: kin.distance,
          pred_droite: kin.droiteMin < RAYON_IMPACT_KM ? 1 : 0,
          score_droite: Math.max(0, Math.min(1, 1 - kin.droiteMin / 1500)),
          impact: futurs.some((f) => haversineKm(f.lat, f.lon, c.lat, c.lon) < RAYON_IMPACT_KM) ? 1 : 0,
        });
      }
    }
  }
  if (exemples.length === 0) throw new Error("Jeu cyclonique vide apres appariement 12 h / 120 h.");
  return exemples;
}

const encoderCyclone = (e: { lat: number; lon: number; dlat_12h: number; dlon_12h: number; deplacement_km: number; vent_kt: number; distance_km: number; mois: number }) =>
  [e.lat, e.lon, e.dlat_12h, e.dlon_12h, e.deplacement_km, e.vent_kt, e.distance_km, ...Array.from({ length: 12 }, (_, i) => (e.mois === i + 1 ? 1 : 0))];

function evaluerDroite(lot: ExempleCyclone[]): MetriquesModele {
  const yLot = lot.map((r) => r.impact);
  const m = calculerMetriques(yLot, lot.map((r) => r.score_droite), 0.8);
  const mat = compterMatrice(yLot, lot.map((r) => r.pred_droite));
  m.matrice = mat;
  m.rappel = mat.vp + mat.fn > 0 ? mat.vp / (mat.vp + mat.fn) : 0;
  m.precision = mat.vp + mat.fp > 0 ? mat.vp / (mat.vp + mat.fp) : 0;
  return m;
}

export function entrainerCycloneDepuisPoints(points: PointCyclone[], ventManquant = 0, anneeCoupure = ANNEE_COUPURE): PaquetCyclone {
  const jeu = construireJeuCyclone(points);
  // Decoupage par annee max du SID : aucun cyclone partage entre train et test.
  const train = jeu.filter((r) => r.annee_sid <= anneeCoupure);
  const test = jeu.filter((r) => r.annee_sid > anneeCoupure);
  if (train.length === 0 || test.length === 0) throw new Error("Decoupage temporel cyclonique invalide : train ou test vide.");

  const sidsTrain = new Set(train.map((r) => r.sid)), sidsTest = new Set(test.map((r) => r.sid));
  for (const sid of sidsTrain) if (sidsTest.has(sid)) throw new Error(`Fuite detectee : cyclone ${sid} present dans train et test.`);

  // shortcut: echantillonnage deterministe (max 12 000 lignes) pour rester rapide sous Express.
  const pas = Math.max(1, Math.floor(train.length / 12000));
  const trainSample = pas > 1 ? train.filter((_, i) => i % pas === 0) : train;
  const subTrain = trainSample.filter((r) => r.annee_sid <= 2008);
  const subVal = trainSample.filter((r) => r.annee_sid >= 2009 && r.annee_sid <= anneeCoupure);
  const aVal = subTrain.length >= 20 && subVal.length >= 20;

  const xTrain = trainSample.map(encoderCyclone), yTrain = trainSample.map((r) => r.impact);
  const xTest = test.map(encoderCyclone), yTest = test.map((r) => r.impact);

  const metriques: Record<string, MetriquesModele> = { "Prolongation en ligne droite": evaluerDroite(test) };
  const selection_validation: Record<string, ScoreValidation> = {};
  const scoresVal: Array<{ nom: string; auc: number; ba: number }> = [];
  const noter = (nom: string, m: MetriquesModele) => {
    selection_validation[nom] = { auc: m.auc, rappel: m.rappel, precision: m.precision };
    scoresVal.push({ nom, auc: m.auc ?? -1, ba: exactitudeEquilibree(m.matrice) });
  };
  if (aVal) noter("Prolongation en ligne droite", evaluerDroite(subVal));

  const fabriques: Array<[string, (X: number[][], y: number[]) => ModeleAjuste]> = [
    ["Régression logistique", (X, y) => entrainerLogistique(X, y, 7, true)],
    ["Random Forest", (X, y) => entrainerRandomForest(X, y, 50, true)],
  ];
  const modelesAjustes: Record<string, ModeleAjuste> = {};
  const seuils: Record<string, number> = {};

  for (const [nom, construire] of fabriques) {
    let seuil = 0.5;
    if (aVal) {
      const mVal = construire(subTrain.map(encoderCyclone), subTrain.map((r) => r.impact));
      const yVal = subVal.map((r) => r.impact);
      const pVal = subVal.map((r) => predireProba(mVal, encoderCyclone(r)));
      seuil = choisirSeuilEquilibre(yVal, pVal);
      noter(nom, calculerMetriques(yVal, pVal, seuil));
    }
    const modele = construire(xTrain, yTrain);
    metriques[nom] = calculerMetriques(yTest, xTest.map((x) => predireProba(modele, x)), seuil);
    modelesAjustes[nom] = modele;
    seuils[nom] = seuil;
  }

  // Choix strictement sur validation 2009-2014 (jamais sur le test).
  const meilleurNom = scoresVal.length > 0 ? scoresVal.sort((a, b) => b.auc - a.auc || b.ba - a.ba)[0].nom : "Prolongation en ligne droite";
  const estDroite = meilleurNom === "Prolongation en ligne droite";

  return {
    nom_modele: meilleurNom, modele: estDroite ? null : modelesAjustes[meilleurNom],
    seuil_decision: estDroite ? 0.8 : seuils[meilleurNom], metriques, selection_validation,
    annee_coupure: anneeCoupure, nb_points: points.length, nb_vent_manquant: ventManquant,
    nb_train: train.length, nb_test: test.length, nb_cyclones_train: sidsTrain.size, nb_cyclones_test: sidsTest.size,
    taux_impact_test: yTest.reduce<number>((a, b) => a + b, 0) / yTest.length, date_entrainement: new Date().toISOString(),
  };
}

export async function entrainerCycloneEtSauvegarder(chemin = CHEMIN_MODELE_CYCLONE_WEB): Promise<PaquetCyclone> {
  const { points, ventManquant } = await telechargerIbtracs();
  const paquet = entrainerCycloneDepuisPoints(points, ventManquant);
  fs.mkdirSync(path.dirname(chemin), { recursive: true });
  fs.writeFileSync(chemin, JSON.stringify(paquet), "utf8");
  return paquet;
}

export function chargerModeleCyclone(chemin = CHEMIN_MODELE_CYCLONE_WEB): PaquetCyclone | null {
  if (!fs.existsSync(chemin)) return null;
  try {
    const c = JSON.parse(fs.readFileSync(chemin, "utf8")) as Partial<PaquetCyclone>;
    return c.selection_validation && c.metriques && c.nom_modele ? (c as PaquetCyclone) : null;
  } catch { return null; }
}

export function predireCyclone(entreesBrutes: Record<string, unknown>, paquet: PaquetCyclone) {
  const e = validerEntreesCyclone(entreesBrutes);
  const c = LOCALITES[e.ville];
  const kin = calculerCinematique(e.lat, e.lon, e.lat_12h, e.lon_12h, c.lat, c.lon);
  const base = { vent_kt: e.vent_kt, distance_ville_km: kin.distance, deplacement_km_12h: kin.deplacement, distance_min_droite_km: kin.droiteMin };

  if (paquet.nom_modele === "Prolongation en ligne droite" || !paquet.modele) {
    return {
      type_resultat: "ligne_droite" as const,
      libelle: kin.droiteMin < RAYON_IMPACT_KM ? "Passage probable" : "Passage peu probable",
      probabilite: null, risque: null, ...base, modele_utilise: "Prolongation en ligne droite",
    };
  }
  const probabilite = predireProba(paquet.modele, encoderCyclone({ lat: e.lat, lon: e.lon, dlat_12h: kin.dlat, dlon_12h: kin.dlon, deplacement_km: kin.deplacement, vent_kt: e.vent_kt, distance_km: kin.distance, mois: e.mois }));
  const risque = niveauRisque(probabilite);
  return { type_resultat: "probabilite" as const, libelle: `Risque ${risque.toLowerCase()}`, probabilite, risque, ...base, modele_utilise: paquet.nom_modele };
}
