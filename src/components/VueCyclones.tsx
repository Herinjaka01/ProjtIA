// Responsable : Fifaliana
// Page Cyclones : formulaire, validation, squelettes, résultat à droite et modale de retour.

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { fmt, type EtatCyclone, type ResultatCyclone } from "../types.ts";
import { ChampMesure, ModalRetour, SquelettePage, SqueletteResultat, validerNombres, type EtatModalRetour } from "./RetourUtilisateur.tsx";

const SPECS = [
  { cle: "lat", id: "cyc-lat", label: "Latitude actuelle", unite: "°", pad: "pr-9", min: -90, max: 90 },
  { cle: "lon", id: "cyc-lon", label: "Longitude actuelle", unite: "°", pad: "pr-9", min: -180, max: 180 },
  { cle: "lat_12h", id: "cyc-lat12", label: "Latitude 12 h avant", unite: "°", pad: "pr-9", min: -90, max: 90 },
  { cle: "lon_12h", id: "cyc-lon12", label: "Longitude 12 h avant", unite: "°", pad: "pr-9", min: -180, max: 180 },
  { cle: "vent_kmh", id: "cyc-vent", label: "Vent", unite: "km/h", pad: "pr-14", min: 0, max: 400 },
] as const;

export default function VueCyclones() {
  const [etat, setEtat] = useState<EtatCyclone | null>(null);
  const [chargementEtat, setChargementEtat] = useState(true);
  const [entrainement, setEntrainement] = useState(false);
  const [ville, setVille] = useState("Toliara");
  const [mois, setMois] = useState(2);
  const [valeurs, setValeurs] = useState<Record<string, string>>({ lat: "-22.5", lon: "47.0", lat_12h: "-22.0", lon_12h: "48.5", vent_kmh: "110" });
  const [calcul, setCalcul] = useState(false);
  const [erreursChamps, setErreursChamps] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<EtatModalRetour>(null);
  const [resultat, setResultat] = useState<ResultatCyclone | null>(null);
  const fermerModal = useCallback(() => setModal(null), []);

  useEffect(() => {
    let actif = true;
    fetch("/api/cyclone/etat")
      .then(async (res) => { if (!res.ok) throw new Error("erreur"); return (await res.json()) as EtatCyclone; })
      .then((data) => { if (actif) setEtat(data); })
      .catch(() => { if (actif) setModal({ type: "erreur", message: "Calcul impossible", detail: "Impossible de charger l'état du modèle cyclonique." }); })
      .finally(() => { if (actif) setChargementEtat(false); });
    return () => { actif = false; };
  }, []);

  function modifierChamp(cle: string, val: string) {
    setValeurs((prev) => ({ ...prev, [cle]: val }));
    setResultat(null);
    setErreursChamps((prev) => { if (!(cle in prev)) return prev; const c = { ...prev }; delete c[cle]; return c; });
  }

  async function lancerEntrainement() {
    setEntrainement(true);
    try {
      const res = await fetch("/api/cyclone/entrainer", { method: "POST" });
      const data = (await res.json()) as EtatCyclone & { erreur?: string };
      if (!res.ok) { setModal({ type: "erreur", message: "Calcul impossible", detail: data.erreur ?? "Échec du téléchargement IBTrACS." }); return; }
      setEtat(data);
      setModal({ type: "succes", message: "Prévision prête" });
    } catch {
      setModal({ type: "erreur", message: "Calcul impossible", detail: "Impossible de joindre le serveur." });
    } finally { setEntrainement(false); }
  }


