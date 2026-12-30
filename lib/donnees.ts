// Responsable : Herinjaka
// preparation des donnees NASA POWER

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
