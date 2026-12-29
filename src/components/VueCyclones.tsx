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

  async function predire(e: FormEvent) {
    e.preventDefault();
    setResultat(null);
    const { nombres, erreurs } = validerNombres(SPECS, valeurs);
    if (Object.keys(erreurs).length > 0) { setErreursChamps(erreurs); return; }
    setErreursChamps({});
    setCalcul(true);
    try {
      const res = await fetch("/api/cyclone/predire", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ville, mois, ...nombres }),
      });
      const data = (await res.json()) as ResultatCyclone & { erreur?: string };
      if (!res.ok) { setModal({ type: "erreur", message: "Calcul impossible", detail: data.erreur ?? "Erreur lors de la prévision cyclonique." }); return; }
      setResultat(data);
      setModal({ type: "succes", message: "Prévision prête" });
    } catch {
      setModal({ type: "erreur", message: "Calcul impossible", detail: "Impossible de contacter le serveur." });
    } finally { setCalcul(false); }
  }

  if (chargementEtat) return <><SquelettePage /><ModalRetour retour={modal} onFermer={fermerModal} /></>;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Cyclones</h1>
        {etat && !etat.pret && (
          <button type="button" onClick={lancerEntrainement} disabled={entrainement} className="min-h-11 rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer">
            {entrainement ? "Calcul…" : "Entraîner IBTrACS"}
          </button>
        )}
      </div>

      {etat && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
          <form onSubmit={predire} noValidate className="space-y-4 lg:col-span-5">
            <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label htmlFor="cyc-ville" className="block text-xs font-medium text-ink-muted">Ville</label>
                  <select id="cyc-ville" value={ville} onChange={(e) => { setVille(e.target.value); setResultat(null); }} className="mt-1.5 min-h-11 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink">
                    {etat.localites.map((loc) => <option key={loc} value={loc}>{loc}</option>)}
                  </select>
                </div>
                <div>
                  <label htmlFor="cyc-mois" className="block text-xs font-medium text-ink-muted">Mois</label>
                  <select id="cyc-mois" value={mois} onChange={(e) => { setMois(Number(e.target.value)); setResultat(null); }} className="mt-1.5 min-h-11 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm text-ink">
                    {etat.mois.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-2">
                {SPECS.map((c) => (
                  <ChampMesure key={c.id} id={c.id} label={c.label} unite={c.unite} pad={c.pad} min={c.min} max={c.max} value={valeurs[c.cle] ?? ""} onChange={(v) => modifierChamp(c.cle, v)} erreur={erreursChamps[c.cle]} />
                ))}
              </div>
            </div>
            <button type="submit" disabled={calcul || !etat.pret} className="min-h-12 w-full rounded-md bg-accent px-5 py-3 text-base font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer">
              {calcul ? "Calcul…" : "Estimer le risque"}
            </button>
          </form>

          <div aria-live="polite" className="lg:col-span-7">
            {calcul && <SqueletteResultat />}
            {!calcul && !resultat && <div className="rounded-lg border border-line bg-surface p-5 text-sm text-ink-muted">Aucun résultat</div>}
            {!calcul && resultat && (
              <div className="space-y-2 rounded-lg border border-line bg-surface p-5">
                <p className="text-2xl font-bold tabular-nums text-accent">
                  {resultat.type_resultat === "ligne_droite" || resultat.probabilite === null ? resultat.libelle : `${resultat.libelle} — ${fmt(resultat.probabilite * 100, 1)} %`}
                </p>
                <p className="text-sm tabular-nums text-ink">{fmt(resultat.vent_kt, 1)} nœuds · {fmt(resultat.distance_ville_km, 0)} km de {ville}</p>
              </div>
            )}
          </div>
        </div>
      )}

      <ModalRetour retour={modal} onFermer={fermerModal} />
    </section>
  );
}
