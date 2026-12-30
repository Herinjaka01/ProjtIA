// Responsable : Angela
// Page Résultats : tableau modèles, courbe ROC.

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

