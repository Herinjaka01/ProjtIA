// Responsable : Angela
// Entrainement comparatif multi-cibles.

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
