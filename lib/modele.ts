// Responsable : Angela
// Entrainement comparatif multi-cibles.

import fs from "node:fs";
import path from "node:path";
import {
  ANNEE_COUPURE, LOCALITES, NOMS_LOCALITES, SEUIL_EXCES,
  obtenirNormale, obtenirValeurMensuelle, preparerJeuSupervise, telechargerDonneesNasa, validerEntrees,
  type EntreesUtilisateur, type ExempleSupervise, type ObservationMensuelle,
} from "./donnees.ts";
