// Responsable : Herinjaka
// Types partagés côté interface et formatage français des décimales.

export const fmt = (valeur: number, decimales = 1): string => valeur.toFixed(decimales).replace(".", ",");

export interface BorneChamp { min: number; max: number; libelle: string; }
export interface MatriceConfusion { vp: number; fp: number; vn: number; fn: number; }
export interface PointRoc { fpr: number; tpr: number; }
export interface MetriquesModele { auc: number | null; rappel: number; precision: number; seuil_decision: number; matrice: MatriceConfusion; roc: PointRoc[]; }
export interface ResumeCible { nom_modele: string; seuil_decision: number; taux_positif_test: number; metriques: Record<string, MetriquesModele>; }
export interface MetriquesLocalite { auc: number | null; rappel: number; precision: number; nb_test: number; nb_deficits: number; }
export interface PointPluieLocalite { annee: number; pluie_totale_mm: number; normale_annuelle_mm: number; }

export interface EtatServeur {
  pret: boolean; localites: string[]; mois: string[]; bornes: Record<string, BorneChamp>; annee_coupure: number;
  nom_modele?: string; seuil_decision?: number; nb_train?: number; nb_test?: number; taux_deficit_test?: number;
  metriques?: Record<string, MetriquesModele>; metriques_par_localite?: Record<string, MetriquesLocalite>;
  cibles_metriques?: { deficit: ResumeCible; exces: ResumeCible; chaud: ResumeCible };
  normales?: Record<string, number>; seuils_chaleur?: Record<string, number>;
  historique_par_localite?: Record<string, PointPluieLocalite[]>;
}

export interface ResultatPrediction {
  risque: "Faible" | "Modéré" | "Élevé"; probabilite: number; pluie_saisie_mm: number;
  normale_mois_actuel_mm: number | null; normale_mois_suivant_mm: number | null;
  modele_utilise: string; seuil_decision: number;
  exces_pluie: { risque: "Faible" | "Modéré" | "Élevé"; probabilite: number; seuil_mm: number | null; modele_utilise: string };
  mois_chaud: { risque: "Faible" | "Modéré" | "Élevé"; probabilite: number; seuil_temp_c: number | null; modele_utilise: string };
}

export interface EtatCyclone {
  pret: boolean; localites: string[]; mois: string[]; annee_coupure: number;
  nom_modele?: string; seuil_decision?: number; metriques?: Record<string, MetriquesModele>;
  selection_validation?: Record<string, { auc: number | null; rappel: number; precision: number }>;
  nb_points?: number; nb_vent_manquant?: number; nb_train?: number; nb_test?: number;
  nb_cyclones_train?: number; nb_cyclones_test?: number; taux_impact_test?: number;
}

export interface ResultatCyclone {
  type_resultat: "ligne_droite" | "probabilite"; libelle: string; probabilite: number | null;
  risque: "Faible" | "Modéré" | "Élevé" | null; vent_kt: number; distance_ville_km: number;
  deplacement_km_12h: number; distance_min_droite_km: number; modele_utilise: string;
}
