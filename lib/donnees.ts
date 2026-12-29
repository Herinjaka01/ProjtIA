// Responsable : Herinjaka
// Telechargement et preparation des donnees NASA POWER (1990-2024).

export const URL_NASA_POWER = "https://power.larc.nasa.gov/api/temporal/monthly/point";
export const ANNEE_DEBUT = 1990;
export const ANNEE_FIN = 2024;
export const ANNEE_COUPURE = 2014;
export const SEUIL_DEFICIT = 0.75;
export const SEUIL_EXCES = 1.25;
export const CENTILE_CHAUD = 0.75;
export const VALEUR_MANQUANTE_NASA = -999;

export const LOCALITES: Record<string, { lat: number; lon: number }> = {
  Toliara: { lat: -23.35, lon: 43.6667 },
  Betioky: { lat: -23.7207, lon: 44.3807 },
  Ampanihy: { lat: -24.6937, lon: 44.7458 },
  Ejeda: { lat: -24.35, lon: 44.5167 },
  Ambovombe: { lat: -25.1784, lon: 46.0872 },
  Tsihombe: { lat: -25.3, lon: 45.4833 },
  Antananarivo: { lat: -18.9137, lon: 47.5361 },
  Fianarantsoa: { lat: -21.4527, lon: 47.0857 },
  Toamasina: { lat: -18.1492, lon: 49.4023 },
  Mahajanga: { lat: -15.7167, lon: 46.3167 },
  Antsiranana: { lat: -12.2787, lon: 49.2917 },
};

export const NOMS_LOCALITES = Object.keys(LOCALITES);
export const NOMS_MOIS = [
  "Janvier", "Fevrier", "Mars", "Avril", "Mai", "Juin",
  "Juillet", "Aout", "Septembre", "Octobre", "Novembre", "Decembre",
];

export const BORNES_ENTREES = {
  pluie_m1: { min: 0, max: 2000, libelle: "pluie du mois precedent (mm)" },
  pluie_m2: { min: 0, max: 2000, libelle: "pluie d'il y a 2 mois (mm)" },
  pluie_m3: { min: 0, max: 2000, libelle: "pluie d'il y a 3 mois (mm)" },
  temperature: { min: -5, max: 55, libelle: "temperature (C)" },
  humidite: { min: 0, max: 100, libelle: "humidite relative (%)" },
} as const;

export interface EntreesUtilisateur {
  localite: string;
  mois: number;
  pluie_m1: number;
  pluie_m2: number;
  pluie_m3: number;
  temperature: number;
  humidite: number;
}

export interface ObservationMensuelle {
  localite: string;
  annee: number;
  mois: number;
  pluie_mm: number;
  temperature: number;
  humidite: number;
}

export interface ExempleSupervise extends EntreesUtilisateur {
  latitude: number;
  longitude: number;
  annee: number;
  annee_cible: number;
  mois_cible: number;
  normale_cible_mm: number;
  seuil_chaleur_cible: number;
  deficit: 0 | 1;
  exces: 0 | 1;
  chaud: 0 | 1;
}

export interface ChargeJsonNasa {
  properties?: { parameter?: Record<string, Record<string, number> | undefined> };
}

export class ErreurNasaPower extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ErreurNasaPower";
  }
}

export function validerEntrees(brut: Record<string, unknown>): EntreesUtilisateur {
  const { localite, mois } = brut;
  if (typeof localite !== "string" || !(localite in LOCALITES)) {
    throw new Error(`Localite invalide. Choisissez parmi : ${NOMS_LOCALITES.join(", ")}.`);
  }
  if (typeof mois !== "number" || !Number.isInteger(mois) || mois < 1 || mois > 12) {
    throw new Error("Mois invalide. Indiquez un entier entre 1 et 12.");
  }
  const num: Record<string, number> = {};
  for (const [cle, b] of Object.entries(BORNES_ENTREES)) {
    const val = brut[cle];
    if (typeof val !== "number" || !Number.isFinite(val)) {
      throw new Error(`Saisissez un nombre valide pour : ${b.libelle}.`);
    }
    if (val < b.min || val > b.max) {
      throw new Error(`Corrigez la valeur de ${b.libelle} : elle doit etre comprise entre ${b.min} et ${b.max}.`);
    }
    num[cle] = val;
  }
  return {
    localite, mois,
    pluie_m1: num.pluie_m1, pluie_m2: num.pluie_m2, pluie_m3: num.pluie_m3,
    temperature: num.temperature, humidite: num.humidite,
  };
}

const cleNormale = (localite: string, mois: number) => `${localite}__${mois}`;
const joursDansMois = (annee: number, mois: number) => new Date(Date.UTC(annee, mois, 0)).getUTCDate();

function decalerDate(annee: number, mois: number, decalage: number): [number, number] {
  const total = annee * 12 + (mois - 1) + decalage;
  return [Math.floor(total / 12), (((total % 12) + 12) % 12) + 1];
}

function centile(valeurs: number[], p: number): number {
  const t = [...valeurs].sort((a, b) => a - b);
  if (t.length === 1) return t[0];
  const pos = (t.length - 1) * p;
  const bas = Math.floor(pos);
  const haut = Math.ceil(pos);
  return t[bas] + (t[haut] - t[bas]) * (pos - bas);
}

function grouperAvantCoupure(
  observations: ObservationMensuelle[],
  anneeCoupure: number,
  extraire: (o: ObservationMensuelle) => number,
  messageVide: string
): Map<string, number[]> {
  const groupes = new Map<string, number[]>();
  for (const obs of observations) {
    // Les references ne doivent jamais utiliser les annees de test.
    if (obs.annee > anneeCoupure) continue;
    const cle = cleNormale(obs.localite, obs.mois);
    const liste = groupes.get(cle) ?? [];
    liste.push(extraire(obs));
    groupes.set(cle, liste);
  }
  if (groupes.size === 0) throw new Error(messageVide);
  return groupes;
}

export function extraireSeriesMensuelles(localite: string, charge: ChargeJsonNasa): ObservationMensuelle[] {
  const params = charge?.properties?.parameter;
  const pluies = params?.PRECTOTCORR;
  const temps = params?.T2M;
  const hums = params?.RH2M;
  if (!pluies || !temps || !hums) {
    throw new ErreurNasaPower(`Reponse NASA POWER incomplete pour ${localite}. Reessayez plus tard.`);
  }

  const lignes: ObservationMensuelle[] = [];
  for (const [cleDate, pluieJour] of Object.entries(pluies)) {
    if (!/^\d{6}$/.test(cleDate)) continue;
    const annee = Number(cleDate.slice(0, 4));
    const mois = Number(cleDate.slice(4, 6));
    // NASA POWER inclut un mois 13 pour le resume annuel.
    if (annee < ANNEE_DEBUT || annee > ANNEE_FIN || mois < 1 || mois > 12) continue;

    const temperature = temps[cleDate];
    const humidite = hums[cleDate];
    if ([pluieJour, temperature, humidite].some((v) => typeof v !== "number" || !Number.isFinite(v) || v === VALEUR_MANQUANTE_NASA)) {
      continue;
    }
    // PRECTOTCORR est en mm/jour : conversion en cumul mensuel.
    lignes.push({ localite, annee, mois, pluie_mm: Math.max(0, pluieJour * joursDansMois(annee, mois)), temperature, humidite });
  }

  if (lignes.length === 0) {
    throw new ErreurNasaPower(`Aucune donnee mensuelle exploitable recue de NASA POWER pour ${localite}.`);
  }
  return lignes.sort((a, b) => a.annee - b.annee || a.mois - b.mois);
}

export async function telechargerDonneesNasa(
  options: { timeoutMs?: number; fetchFn?: typeof fetch } = {}
): Promise<ObservationMensuelle[]> {
  const timeoutMs = options.timeoutMs ?? 25000;
  const fetchFn = options.fetchFn ?? fetch;
  const resultats = await Promise.all(
    Object.entries(LOCALITES).map(async ([localite, coord]) => {
      const url = new URL(URL_NASA_POWER);
      url.search = new URLSearchParams({
        parameters: "PRECTOTCORR,T2M,RH2M", community: "AG",
        longitude: String(coord.lon), latitude: String(coord.lat),
        start: String(ANNEE_DEBUT), end: String(ANNEE_FIN), format: "JSON",
      }).toString();

      const controleur = new AbortController();
      const minuterie = setTimeout(() => controleur.abort(), timeoutMs);
      try {
        const res = await fetchFn(url.toString(), { signal: controleur.signal });
        if (!res.ok) throw new Error(`HTTP ${res.status}`);
        return extraireSeriesMensuelles(localite, (await res.json()) as ChargeJsonNasa);
      } catch {
        throw new ErreurNasaPower(`Impossible de joindre NASA POWER pour ${localite}. Verifiez la connexion internet puis relancez l'entrainement.`);
      } finally {
        clearTimeout(minuterie);
      }
    })
  );
  return resultats.flat();
}

export function calculerNormales(observations: ObservationMensuelle[], anneeCoupure = ANNEE_COUPURE): Record<string, number> {
  const groupes = grouperAvantCoupure(observations, anneeCoupure, (o) => o.pluie_mm, "Aucune observation disponible jusqu'a l'annee de coupure pour calculer les normales.");
  const normales: Record<string, number> = {};
  for (const [cle, vals] of groupes) normales[cle] = vals.reduce((a, b) => a + b, 0) / vals.length;
  return normales;
}

export function calculerSeuilsChaleur(observations: ObservationMensuelle[], anneeCoupure = ANNEE_COUPURE): Record<string, number> {
  const groupes = grouperAvantCoupure(observations, anneeCoupure, (o) => o.temperature, "Aucune observation disponible jusqu'a l'annee de coupure pour calculer les seuils.");
  const seuils: Record<string, number> = {};
  for (const [cle, vals] of groupes) seuils[cle] = centile(vals, CENTILE_CHAUD);
  return seuils;
}

export const obtenirValeurMensuelle = (table: Record<string, number>, localite: string, mois: number): number | null => {
  const val = table[cleNormale(localite, mois)];
  return typeof val === "number" ? val : null;
};

export const obtenirNormale = obtenirValeurMensuelle;

export function preparerJeuSupervise(observations: ObservationMensuelle[], anneeCoupure = ANNEE_COUPURE) {
  const normales = calculerNormales(observations, anneeCoupure);
  const seuilsChaleur = calculerSeuilsChaleur(observations, anneeCoupure);
  const parLocalite = new Map<string, Map<string, ObservationMensuelle>>();

  for (const obs of observations) {
    let carte = parLocalite.get(obs.localite);
    if (!carte) parLocalite.set(obs.localite, (carte = new Map()));
    carte.set(`${obs.annee}-${obs.mois}`, obs);
  }

  const jeu: ExempleSupervise[] = [];
  for (const [localite, carte] of parLocalite) {
    const coord = LOCALITES[localite];
    for (const obs of carte.values()) {
      const [a1, m1] = decalerDate(obs.annee, obs.mois, -1);
      const [a2, m2] = decalerDate(obs.annee, obs.mois, -2);
      const [aSuiv, mSuiv] = decalerDate(obs.annee, obs.mois, 1);
      const obsM2 = carte.get(`${a1}-${m1}`);
      const obsM3 = carte.get(`${a2}-${m2}`);
      const obsSuiv = carte.get(`${aSuiv}-${mSuiv}`);
      const normaleSuiv = obtenirValeurMensuelle(normales, localite, mSuiv);
      const seuilChaud = obtenirValeurMensuelle(seuilsChaleur, localite, mSuiv);
      if (!obsM2 || !obsM3 || !obsSuiv || normaleSuiv === null || seuilChaud === null) continue;

      jeu.push({
        localite, latitude: coord.lat, longitude: coord.lon,
        annee: obs.annee, mois: obs.mois, annee_cible: aSuiv, mois_cible: mSuiv,
        pluie_m1: obs.pluie_mm, pluie_m2: obsM2.pluie_mm, pluie_m3: obsM3.pluie_mm,
        temperature: obs.temperature, humidite: obs.humidite,
        normale_cible_mm: normaleSuiv, seuil_chaleur_cible: seuilChaud,
        deficit: obsSuiv.pluie_mm < SEUIL_DEFICIT * normaleSuiv ? 1 : 0,
        exces: obsSuiv.pluie_mm > SEUIL_EXCES * normaleSuiv ? 1 : 0,
        chaud: obsSuiv.temperature > seuilChaud ? 1 : 0,
      });
    }
  }

  if (jeu.length === 0) throw new Error("Jeu de donnees supervise vide apres construction des decalages temporels.");
  return { jeu, normales, seuilsChaleur };
}
