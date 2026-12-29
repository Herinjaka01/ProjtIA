// Responsable : Angela
// Page Résultats : tableau modèles, courbe ROC, cyclones sans défilement et détails repliés.

import { useCallback, useEffect, useState } from "react";
import { fmt, type EtatCyclone, type EtatServeur, type MetriquesModele, type ResumeCible } from "../types.ts";
import { GraphiqueRoc } from "./GraphiquesModeles.tsx";
import { ModalRetour, SqueletteGraphique, SqueletteTableau, type EtatModalRetour } from "./RetourUtilisateur.tsx";

const score = (v: number | null) => (v === null ? "n/a" : fmt(v, 3));

function TableScores({
  metriques, retenu, labelCol, suffixe, montrerSeuil, titre,
}: {
  metriques: Record<string, MetriquesModele>; retenu?: string; labelCol: string;
  suffixe: string; montrerSeuil?: boolean; titre?: string;
}) {
  return (
    <div>
      {titre && <h3 className="mb-2 text-sm font-semibold text-ink">{titre}</h3>}
      <table className="w-full border-collapse text-left text-xs sm:text-sm">
        <thead>
          <tr className="border-b border-line text-xs text-ink-muted">
            <th className="py-2 pr-2 font-semibold">{labelCol}</th>
            <th className="px-1.5 py-2 text-right font-semibold">AUC</th>
            {montrerSeuil && <th className="px-1.5 py-2 text-right font-semibold">Seuil</th>}
            <th className="px-1.5 py-2 text-right font-semibold">Rappel</th>
            <th className="px-1.5 py-2 text-right font-semibold">Préc.</th>
            <th className={`py-2 pl-2 text-right font-semibold ${montrerSeuil ? "whitespace-nowrap" : ""}`}>
              {montrerSeuil ? "VP/FP/FN/VN" : "VP / FP / FN / VN"}
            </th>
          </tr>
        </thead>
        <tbody>
          {Object.entries(metriques).map(([nom, m]) => (
            <tr key={nom} className="border-b border-line last:border-b-0">
              <td className="py-2.5 pr-2 font-medium text-ink">{nom}{nom === retenu ? ` (${suffixe})` : ""}</td>
              <td className="px-1.5 py-2.5 text-right tabular-nums text-ink">{score(m.auc)}</td>
              {montrerSeuil && <td className="px-1.5 py-2.5 text-right tabular-nums text-ink-muted">{fmt(m.seuil_decision, 2)}</td>}
              <td className="px-1.5 py-2.5 text-right tabular-nums text-ink">{score(m.rappel)}</td>
              <td className="px-1.5 py-2.5 text-right tabular-nums text-ink">{score(m.precision)}</td>
              <td className={`py-2.5 pl-2 text-right tabular-nums text-ink-muted ${montrerSeuil ? "whitespace-nowrap" : ""}`}>
                {m.matrice.vp}/{m.matrice.fp}/{m.matrice.fn}/{m.matrice.vn}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export default function VueModeles({ etat, onEtatMisAJour }: { etat: EtatServeur; onEtatMisAJour: (e: EtatServeur) => void }) {
  const [chargement, setChargement] = useState(false);
  const [chargementCyclone, setChargementCyclone] = useState(true);
  const [modal, setModal] = useState<EtatModalRetour>(null);
  const [cyclone, setCyclone] = useState<EtatCyclone | null>(null);
  const fermerModal = useCallback(() => setModal(null), []);

  useEffect(() => {
    let actif = true;
    fetch("/api/cyclone/etat")
      .then(async (res) => (res.ok ? ((await res.json()) as EtatCyclone) : null))
      .then((data) => { if (actif && data) setCyclone(data); })
      .catch(() => {})
      .finally(() => { if (actif) setChargementCyclone(false); });
    return () => { actif = false; };
  }, []);

  async function lancerEntrainement() {
    setChargement(true);
    try {
      const res = await fetch("/api/entrainer", { method: "POST" });
      const charge = (await res.json()) as EtatServeur & { erreur?: string };
      if (!res.ok) { setModal({ type: "erreur", message: "Calcul impossible", detail: charge.erreur ?? "Échec de l'entraînement NASA POWER." }); return; }
      onEtatMisAJour(charge);
      setModal({ type: "succes", message: "Prévision prête" });
    } catch {
      setModal({ type: "erreur", message: "Calcul impossible", detail: "Impossible de joindre le serveur." });
    } finally { setChargement(false); }
  }

  const cibleDeficit: ResumeCible | null =
    etat.cibles_metriques?.deficit ??
    (etat.metriques && etat.nom_modele ? { nom_modele: etat.nom_modele, seuil_decision: etat.seuil_decision ?? 0.5, taux_positif_test: etat.taux_deficit_test ?? 0, metriques: etat.metriques } : null);

  return (
    <section className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold tracking-tight text-ink">Résultats</h1>
        {!etat.pret && (
          <button type="button" onClick={lancerEntrainement} disabled={chargement} className="min-h-11 rounded-md bg-accent px-5 py-2.5 text-sm font-semibold text-white hover:bg-accent-hover disabled:opacity-60 cursor-pointer">
            {chargement ? "Calcul…" : "Entraîner"}
          </button>
        )}
      </div>

      {chargement && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="lg:col-span-8"><SqueletteTableau lignes={3} /></div>
            <div className="lg:col-span-4"><SqueletteGraphique /></div>
          </div>
          <SqueletteTableau lignes={3} />
        </div>
      )}

      {!etat.pret && !chargement && <p className="text-sm text-ink-muted">Aucun résultat</p>}

      {!chargement && etat.pret && cibleDeficit && etat.metriques && (
        <>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
            <div className="rounded-lg border border-line bg-surface p-4 sm:p-5 lg:col-span-8">
              <TableScores metriques={cibleDeficit.metriques} retenu={cibleDeficit.nom_modele} labelCol="Modèle" suffixe="retenu" montrerSeuil />
            </div>
            <div className="lg:col-span-4"><GraphiqueRoc metriques={etat.metriques} titre="Courbe ROC" /></div>
          </div>

          {chargementCyclone && <SqueletteTableau lignes={3} />}
          {!chargementCyclone && cyclone?.pret && cyclone.metriques && (
            <div className="rounded-lg border border-line bg-surface p-4 sm:p-5">
              <h2 className="mb-3 text-sm font-semibold text-ink">Cyclones</h2>
              <TableScores metriques={cyclone.metriques} retenu={cyclone.nom_modele} labelCol="Méthode" suffixe="retenue" />
            </div>
          )}

          {etat.metriques_par_localite && (
            <details className="rounded-lg border border-line bg-surface">
              <summary className="cursor-pointer select-none px-5 py-3.5 text-sm font-semibold text-ink">Détail par ville</summary>
              <div className="border-t border-line px-4 py-3 sm:px-5">
                <table className="w-full border-collapse text-left text-xs sm:text-sm">
                  <thead>
                    <tr className="border-b border-line text-xs text-ink-muted">
                      <th className="py-2 pr-2 font-semibold">Ville</th>
                      <th className="px-1.5 py-2 text-right font-semibold">AUC</th>
                      <th className="px-1.5 py-2 text-right font-semibold">Rappel</th>
                      <th className="px-1.5 py-2 text-right font-semibold">Préc.</th>
                      <th className="py-2 pl-2 text-right font-semibold">Déficits / test</th>
                    </tr>
                  </thead>
                  <tbody>
                    {Object.entries(etat.metriques_par_localite).map(([loc, m]) => (
                      <tr key={loc} className="border-b border-line last:border-b-0">
                        <td className="py-2.5 pr-2 font-medium text-ink">{loc}</td>
                        <td className="px-1.5 py-2.5 text-right tabular-nums text-ink">{score(m.auc)}</td>
                        <td className="px-1.5 py-2.5 text-right tabular-nums text-ink">{score(m.rappel)}</td>
                        <td className="px-1.5 py-2.5 text-right tabular-nums text-ink">{score(m.precision)}</td>
                        <td className="py-2.5 pl-2 text-right tabular-nums text-ink-muted">{m.nb_deficits} / {m.nb_test}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          )}

          {etat.cibles_metriques && (
            <details className="rounded-lg border border-line bg-surface">
              <summary className="cursor-pointer select-none px-5 py-3.5 text-sm font-semibold text-ink">Excès de pluie et mois chaud</summary>
              <div className="space-y-6 border-t border-line px-4 py-4 sm:px-5">
                <TableScores titre="Excès de pluie (> 125 %)" metriques={etat.cibles_metriques.exces.metriques} retenu={etat.cibles_metriques.exces.nom_modele} labelCol="Modèle" suffixe="retenu" montrerSeuil />
                <TableScores titre="Mois chaud (> 75e centile)" metriques={etat.cibles_metriques.chaud.metriques} retenu={etat.cibles_metriques.chaud.nom_modele} labelCol="Modèle" suffixe="retenu" montrerSeuil />
              </div>
            </details>
          )}
        </>
      )}

      <ModalRetour retour={modal} onFermer={fermerModal} />
    </section>
  );
}
