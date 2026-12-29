// Responsable : Francia
// Coquille sobre sans pied de page ni icône, trois onglets alignés avec le contenu (max-w-6xl).

import { useEffect, useState } from "react";
import VuePrediction from "./components/VuePrediction.tsx";
import VueModeles from "./components/VueModeles.tsx";
import VueCyclones from "./components/VueCyclones.tsx";
import { SquelettePage } from "./components/RetourUtilisateur.tsx";
import type { EtatServeur } from "./types.ts";

type Onglet = "prediction" | "modeles" | "cyclones";

const ONGLETS: ReadonlyArray<{ id: Onglet; label: string }> = [
  { id: "prediction", label: "Prévision" },
  { id: "modeles", label: "Résultats" },
  { id: "cyclones", label: "Cyclones" },
];

export default function App() {
  const [onglet, setOnglet] = useState<Onglet>("prediction");
  const [etat, setEtat] = useState<EtatServeur | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);

  useEffect(() => {
    let actif = true;
    fetch("/api/etat")
      .then(async (res) => {
        if (!res.ok) throw new Error("Erreur de chargement");
        return (await res.json()) as EtatServeur;
      })
      .then((data) => {
        if (actif) setEtat(data);
      })
      .catch(() => {
        if (actif) setErreur("Impossible de charger l'état du service. Rechargez la page.");
      });
    return () => {
      actif = false;
    };
  }, []);

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <a
            href="#prediction"
            onClick={(e) => {
              e.preventDefault();
              setOnglet("prediction");
            }}
            className="shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-ink sm:text-lg"
          >
            Climat Madagascar
          </a>

          <nav aria-label="Navigation principale" className="flex items-center gap-5 sm:gap-7">
            {ONGLETS.map((item) => {
              const actif = onglet === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  aria-current={actif ? "page" : undefined}
                  onClick={() => setOnglet(item.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 pb-1 text-sm font-semibold cursor-pointer ${
                    actif
                      ? "border-accent text-accent"
                      : "border-transparent text-ink-muted hover:text-ink"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </nav>
        </div>
      </header>

      <main className="mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 sm:py-8">
        {erreur && (
          <div
            role="alert"
            className="rounded-lg border border-danger-line bg-danger-bg p-4 text-sm text-danger"
          >
            {erreur}
          </div>
        )}

        {!erreur && !etat && <SquelettePage />}

        {etat && onglet === "prediction" && (
          <VuePrediction etat={etat} ouvrirModeles={() => setOnglet("modeles")} />
        )}
        {etat && onglet === "modeles" && (
          <VueModeles etat={etat} onEtatMisAJour={setEtat} />
        )}
        {onglet === "cyclones" && <VueCyclones />}
      </main>
    </div>
  );
}
