
import express, { type NextFunction, type Request, type Response } from "express";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { createServer as createViteServer } from "vite";
import { ANNEE_COUPURE, BORNES_ENTREES, ErreurNasaPower, LOCALITES, NOMS_LOCALITES, NOMS_MOIS } from "./lib/donnees.ts";
import { chargerModele, entrainerEtSauvegarder, predire, type ModeleCibleEntraine, type PaquetModele } from "./lib/modele.ts";
import { ErreurIbtracs, chargerModeleCyclone, entrainerCycloneEtSauvegarder, predireCyclone, type PaquetCyclone } from "./lib/cyclone.ts";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT) || 3000;

let paquetActuel: PaquetModele | null = chargerModele();
let paquetCyclone: PaquetCyclone | null = chargerModeleCyclone();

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
function routeEntrainement(options: {
  entrainer: () => Promise<object>;
  erreurSource: new (...args: any[]) => Error;
  messageOccupe: string;
  messageEchec: string;
}) {
  let enCours = false;
  return async (_req: Request, res: Response) => {
    if (enCours) { res.status(409).json({ erreur: options.messageOccupe }); return; }
    enCours = true;
    try {
      res.json(await options.entrainer());
    } catch (err) {
      console.error("Échec de l'entraînement :", err);
      res.status(502).json({ erreur: err instanceof options.erreurSource ? err.message : options.messageEchec });
    } finally { enCours = false; }
  };
}

function routePrediction<T>(
  lirePaquet: () => T | null,
  calculer: (entrees: Record<string, unknown>, paquet: T) => unknown,
  messageSansModele: string,
) {
  return (req: Request, res: Response) => {
    const paquet = lirePaquet();
    if (!paquet) { res.status(409).json({ erreur: messageSansModele }); return; }
    try { res.json(calculer((req.body ?? {}) as Record<string, unknown>, paquet)); }
    catch (err) { res.status(400).json({ erreur: err instanceof Error ? err.message : "Vérifiez les valeurs saisies puis réessayez." }); }
  };
}

async function demarrer() {
  const app = express();
  app.disable("x-powered-by");
  app.use(express.json({ limit: "32kb" }));

  app.get("/api/sante", (_req, res) => res.json({
    statut: "ok",
    modele_climat: paquetActuel !== null,
    modele_cyclone: paquetCyclone !== null,
  }));

  app.get("/api/etat", (_req, res) => res.json(resumerEtat()));
  app.get("/api/cyclone/etat", (_req, res) => res.json(resumerCyclone()));

  app.post("/api/entrainer", routeEntrainement({
    entrainer: async () => { paquetActuel = await entrainerEtSauvegarder(); return resumerEtat(); },
    erreurSource: ErreurNasaPower,
    messageOccupe: "Un entraînement est déjà en cours. Patientez quelques instants.",
    messageEchec: "L'entraînement n'a pas pu aboutir. Vérifiez votre connexion puis réessayez.",
  }));

  app.post("/api/predire", routePrediction(
    () => paquetActuel, predire,
    "Aucun modèle entraîné n'est encore disponible. Ouvrez l'onglet Modèles pour lancer l'entraînement NASA POWER.",
  ));

  app.post("/api/cyclone/entrainer", routeEntrainement({
    entrainer: async () => { paquetCyclone = await entrainerCycloneEtSauvegarder(); return resumerCyclone(); },
    erreurSource: ErreurIbtracs,
    messageOccupe: "Un entraînement cyclonique est déjà en cours. Patientez quelques instants.",
    messageEchec: "L'entraînement cyclonique n'a pas pu aboutir. Vérifiez la connexion puis réessayez.",
  }));

  app.post("/api/cyclone/predire", routePrediction(
    () => paquetCyclone, predireCyclone,
    "Aucun modèle cyclonique entraîné. Lancez d'abord l'entraînement IBTrACS.",
  ));

  app.use("/api", (_req, res) => { res.status(404).json({ erreur: "Route API introuvable." }); });

  app.use((err: Error & { status?: number }, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent || (err.status !== 400 && err.status !== 413)) { next(err); return; }
    res.status(err.status).json({ erreur: err.status === 413 ? "Les données envoyées sont trop volumineuses." : "Les données envoyées ne sont pas un JSON valide." });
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

demarrer().catch((err) => {
  console.error("Impossible de démarrer le serveur :", err);
  process.exit(1);
});
