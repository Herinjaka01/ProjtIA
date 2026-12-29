// Responsable : Francia
// Serveur Express servant l'API NASA POWER / IBTrACS et l'interface React.

import express from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { ANNEE_COUPURE, BORNES_ENTREES, ErreurNasaPower, LOCALITES, NOMS_LOCALITES, NOMS_MOIS } from "./lib/donnees.ts";
import { chargerModele, entrainerEtSauvegarder, predire, type ModeleCibleEntraine, type PaquetModele } from "./lib/modele.ts";
import { ErreurIbtracs, chargerModeleCyclone, entrainerCycloneEtSauvegarder, predireCyclone, type PaquetCyclone } from "./lib/cyclone.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = 3000;

let paquetActuel: PaquetModele | null = chargerModele();
let paquetCyclone: PaquetCyclone | null = chargerModeleCyclone();
let entrainementEnCours = false;
let entrainementCycloneEnCours = false;

const resumerCible = (c: ModeleCibleEntraine) => ({
  nom_modele: c.nom_modele, seuil_decision: c.seuil_decision,
  taux_positif_test: c.taux_positif_test, metriques: c.metriques,
});

function resumerEtat() {
  const base = { localites: NOMS_LOCALITES, coordonnees: LOCALITES, mois: NOMS_MOIS, bornes: BORNES_ENTREES };
  if (!paquetActuel) return { pret: false, ...base, annee_coupure: ANNEE_COUPURE };
  const p = paquetActuel;
  return {
    pret: true, ...base, annee_coupure: p.annee_coupure, nom_modele: p.nom_modele,
    seuil_decision: p.seuil_decision, date_entrainement: p.date_entrainement,
    nb_train: p.nb_train, nb_test: p.nb_test, taux_deficit_test: p.taux_deficit_test,
    metriques: p.metriques, metriques_par_localite: p.metriques_par_localite,
    cibles_metriques: { deficit: resumerCible(p.cibles.deficit), exces: resumerCible(p.cibles.exces), chaud: resumerCible(p.cibles.chaud) },
    normales: p.normales, seuils_chaleur: p.seuils_chaleur, historique_par_localite: p.historique_par_localite,
  };
}

function resumerCyclone() {
  const base = { localites: NOMS_LOCALITES, mois: NOMS_MOIS };
  if (!paquetCyclone) return { pret: false, ...base, annee_coupure: ANNEE_COUPURE };
  const { modele: _m, ...publicData } = paquetCyclone;
  return { pret: true, ...base, ...publicData };
}

async function demarrer() {
  const app = express();
  app.use(express.json({ limit: "32kb" }));

  app.get("/api/etat", (_req, res) => res.json(resumerEtat()));
  app.get("/api/cyclone/etat", (_req, res) => res.json(resumerCyclone()));

  app.post("/api/entrainer", async (_req, res) => {
    if (entrainementEnCours) { res.status(409).json({ erreur: "Un entraînement est déjà en cours. Patientez quelques instants." }); return; }
    entrainementEnCours = true;
    try {
      paquetActuel = await entrainerEtSauvegarder();
      res.json(resumerEtat());
    } catch (err) {
      res.status(502).json({ erreur: err instanceof ErreurNasaPower ? err.message : "L'entraînement n'a pas pu aboutir. Vérifiez votre connexion puis réessayez." });
    } finally { entrainementEnCours = false; }
  });

  app.post("/api/predire", (req, res) => {
    if (!paquetActuel) { res.status(409).json({ erreur: "Aucun modèle entraîné n'est encore disponible. Ouvrez l'onglet Modèles pour lancer l'entraînement NASA POWER." }); return; }
    try { res.json(predire((req.body ?? {}) as Record<string, unknown>, paquetActuel)); }
    catch (err) { res.status(400).json({ erreur: err instanceof Error ? err.message : "Vérifiez les valeurs saisies puis réessayez." }); }
  });

  app.post("/api/cyclone/entrainer", async (_req, res) => {
    if (entrainementCycloneEnCours) { res.status(409).json({ erreur: "Un entraînement cyclonique est déjà en cours. Patientez quelques instants." }); return; }
    entrainementCycloneEnCours = true;
    try {
      paquetCyclone = await entrainerCycloneEtSauvegarder();
      res.json(resumerCyclone());
    } catch (err) {
      res.status(502).json({ erreur: err instanceof ErreurIbtracs ? err.message : "L'entraînement cyclonique n'a pas pu aboutir. Vérifiez la connexion puis réessayez." });
    } finally { entrainementCycloneEnCours = false; }
  });

  app.post("/api/cyclone/predire", (req, res) => {
    if (!paquetCyclone) { res.status(409).json({ erreur: "Aucun modèle cyclonique entraîné. Lancez d'abord l'entraînement IBTrACS." }); return; }
    try { res.json(predireCyclone((req.body ?? {}) as Record<string, unknown>, paquetCyclone)); }
    catch (err) { res.status(400).json({ erreur: err instanceof Error ? err.message : "Vérifiez les valeurs saisies puis réessayez." }); }
  });

  const dossierDist = path.resolve(__dirname, "dist");
  if (process.env.NODE_ENV === "production" && fs.existsSync(dossierDist)) {
    app.use(express.static(dossierDist));
    app.get("*", (_req, res) => res.sendFile(path.join(dossierDist, "index.html")));
  } else {
    const vite = await createViteServer({ server: { middlewareMode: true }, appType: "spa" });
    app.use(vite.middlewares);
  }

  app.listen(PORT, "0.0.0.0", () => console.log(`Climat Madagascar actif sur le port ${PORT}`));
}

demarrer();
