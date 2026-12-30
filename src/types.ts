// Responsable : Herinjaka
// Types partages cotee interface et formatage des décimales.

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
