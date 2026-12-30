// Responsable : Herinjaka
// Page Prévision : formulaire, graphique annuel, court resullt et modale de retour.

import { useCallback, useState, type FormEvent } from "react";
import { fmt, type EtatServeur, type ResultatPrediction } from "../types.ts";
import { GraphiquePluieLocalite } from "./GraphiquesModeles.tsx";
import { ChampMesure, ModalRetour, SqueletteResultat, validerNombres, type EtatModalRetour } from "./RetourUtilisateur.tsx";

const nomMoisDecale = (liste: string[], mois: number, decalage: number) => {
  const i = (((mois - 1 + decalage) % 12) + 12) % 12;
  return liste[i] ?? `Mois ${i + 1}`;
};
const libellePluie = (nom: string) => {
  const m = nom.toLowerCase();
  return /^[aeiouyàâéèêîôù]/i.test(m) ? `Pluie d'${m}` : `Pluie de ${m}`;
};

export default function VuePrediction({ etat, ouvrirModeles }: { etat: EtatServeur; ouvrirModeles: () => void }) {
  const [localite, setLocalite] = useState(etat.localites[0] ?? "Toliara");
  const [mois, setMois] = useState(1);
  const [mesures, setMesures] = useState<Record<string, string>>({
    pluie_m1: "40", pluie_m2: "35", pluie_m3: "25", temperature: "26", humidite: "65",
  });
  const [chargement, setChargement] = useState(false);
  const [erreursChamps, setErreursChamps] = useState<Record<string, string>>({});
  const [modal, setModal] = useState<EtatModalRetour>(null);
  const [resultat, setResultat] = useState<ResultatPrediction | null>(null);
  const fermerModal = useCallback(() => setModal(null), []);

  const champs = [
    { cle: "pluie_m1", label: libellePluie(nomMoisDecale(etat.mois, mois, 0)), unite: "mm", min: etat.bornes.pluie_m1?.min ?? 0, max: etat.bornes.pluie_m1?.max ?? 2000 },
    { cle: "pluie_m2", label: libellePluie(nomMoisDecale(etat.mois, mois, -1)), unite: "mm", min: etat.bornes.pluie_m2?.min ?? 0, max: etat.bornes.pluie_m2?.max ?? 2000 },
    { cle: "pluie_m3", label: libellePluie(nomMoisDecale(etat.mois, mois, -2)), unite: "mm", min: etat.bornes.pluie_m3?.min ?? 0, max: etat.bornes.pluie_m3?.max ?? 2000 },
    { cle: "temperature", label: "Température", unite: "°C", min: etat.bornes.temperature?.min ?? -5, max: etat.bornes.temperature?.max ?? 55 },
    { cle: "humidite", label: "Humidité", unite: "%", min: etat.bornes.humidite?.min ?? 0, max: etat.bornes.humidite?.max ?? 100 },
  ];
  
  function modifierMesure(cle: string, val: string) {
    setMesures((prev) => ({ ...prev, [cle]: val }));
    setResultat(null);
    setErreursChamps((prev) => { if (!(cle in prev)) return prev; const c = { ...prev }; delete c[cle]; return c; });
  }

  async function soumettre(event: FormEvent) {
    event.preventDefault();
    setResultat(null);
    const { nombres, erreurs } = validerNombres(champs, mesures);
    if (Object.keys(erreurs).length > 0) { setErreursChamps(erreurs); return; }
    setErreursChamps({});
    setChargement(true);
    try {
      const res = await fetch("/api/predire", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ localite, mois, ...nombres }),
      });
      const charge = (await res.json()) as ResultatPrediction & { erreur?: string };
      if (!res.ok) {
        setModal({ type: "erreur", message: "Calcul impossible", detail: charge.erreur ?? "La prévision n'a pas pu être calculée." });
        return;
      }
      setResultat(charge);
      setModal({ type: "succes", message: "Prévision prête" });
    } catch {
      setModal({ type: "erreur", message: "Calcul impossible", detail: "Impossible de contacter le serveur. Réessayez." });
    } finally { setChargement(false); }
  }

  const rapport = resultat?.normale_mois_actuel_mm ? (resultat.pluie_saisie_mm / resultat.normale_mois_actuel_mm) * 100 : null;

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Prevision</h1>
        {!etat.pret && (
          <button type="button" onClick={ouvrirModeles} className="min-h-10 rounded-md bg-accent px-4 py-2 text-sm font-semibold text-white hover:bg-accent-hover cursor-pointer">
            Entraîner
          </button>
        )}
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <form onSubmit={soumettre} noValidate className="space-y-4 lg:col-span-5">
          <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
              <div>
                <label htmlFor="localite" className="block text-xs font-medium text-ink-muted">Localite</label>
                <select id="localite" value={localite} onChange={(e) => { setLocalite(e.target.value); setResultat(null); }} className="mt-1.5 min-h-11 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-ink">
                  {etat.localites.map((nom) => <option key={nom} value={nom}>{nom}</option>)}
                </select>
              </div>
              <div>
                <label htmlFor="mois" className="block text-xs font-medium text-ink-muted">Mois</label>
                <select id="mois" value={moiss} onChange={(e) => { setMois(Number(e.target.value)); setResultat(null); }} className="mt-1.5 min-h-11 w-full rounded-md border border-line bg-surface px-3 py-2 text-sm font-medium text-ink">
                  {etat.mois.map((nom, i) => <option key={nom} value={i + 1}>{nom}</option>)}
                </select>
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-2">
              {champs.map((c) => (
                <ChampMesure key={c.cle} id={c.cle} label={c.label} unite={c.unite} min={c.min} max={c.max} value={mesures[c.cle] ?? ""} onChange={(v) => modifierMesure(c.cle, v)} erreur={erreursChamps[c.cle]} />
              ))}
            </div>
          </div>
          <button type="submit" disabled={chargement || !etat.pret} className="min-h-12 w-full rounded-md bg-accent px-5 py-3 text-base font-semibold text-white hover:bg-accent-hover disabled:cursor-not-allowed disabled:opacity-55 cursor-pointer">
            {chargement ? "Calcul…" : "Prédire"}
          </button>
        </form>

        <div className="space-y-4 lg:col-span-7">
          <GraphiquePluieLocalite localite={localite} points={etat.historique_par_localite?.[localite] ?? []} anneeCoupure={etat.annee_coupure} />
          <div aria-live="polite">
            {chargement && <SqueletteResultat />}
            {!chargement && !resultat && <div className="rounded-lg border border-line bg-surface p-5 text-sm text-ink-muted">Aucun résultat</div>}
            {!chargement && resultat && (
              <div className="space-y-2 rounded-lg border border-line bg-surface p-5">
                <p className="text-2xl font-bold tabular-nums text-accent">
                  Risque {resultat.risque.toLowerCase()} — {fmt(resultat.probabilite * 100, 1)} %
                </p>
                {resultat.normale_mois_actuel_mm !== null && (
                  <p className="text-sm tabular-nums text-ink">
                    {fmt(resultat.pluie_saisie_mm, 1)} mm / normale {fmt(resultat.normale_mois_actuel_mm, 1)} mm
                    {rapport !== null ? ` (${fmt(rapport, 0)} %)` : ""}
                  </p>
                )}
              </div>
            )}
          </div>
        </div>
      </div>

      <ModalRetour retour={modal} onFermer={fermerModal} />
    </section>
  );
}
  
