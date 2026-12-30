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

const STYLE_FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-accent";

function lireOnglet(): Onglet {
  const ancre = window.location.hash.slice(1);
  return ONGLETS.find((item) => item.id === ancre)?.id ?? "prediction";
}

function ouvrirOnglet(id: Onglet) {
  window.location.hash = id;
}

export default function App() {
  const [onglet, setOnglet] = useState<Onglet>(lireOnglet);
  const [etat, setEtat] = useState<EtatServeur | null>(null);
  const [erreur, setErreur] = useState<string | null>(null);
  const [essai, setEssai] = useState(0);

  useEffect(() => {
    const suivreAdresse = () => setOnglet(lireOnglet());
    window.addEventListener("hashchange", suivreAdresse);
    return () => window.removeEventListener("hashchange", suivreAdresse);
  }, []);

  useEffect(() => {
    const controleur = new AbortController();
    setErreur(null);
    fetch("/api/etat", { signal: controleur.signal })
      .then(async (res) => {
        if (!res.ok) throw new Error("Erreur de chargement");
        return (await res.json()) as EtatServeur;
      })
      .then(setEtat)
      .catch(() => {
        if (!controleur.signal.aborted) setErreur("Impossible de charger l'état du service.");
      });
    return () => controleur.abort();
  }, [essai]);

  const attendEtat = onglet !== "cyclones";

  return (
    <div className="min-h-screen bg-canvas text-ink">
      <header className="border-b border-line bg-surface">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <a
            href="#prediction"
            className={`shrink-0 whitespace-nowrap text-base font-bold tracking-tight text-ink sm:text-lg ${STYLE_FOCUS}`}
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
                  onClick={() => ouvrirOnglet(item.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 pb-1 text-sm font-semibold cursor-pointer ${STYLE_FOCUS} ${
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
        {attendEtat && erreur && (
          <div
            role="alert"
            className="rounded-lg border border-danger-line bg-danger-bg p-4 text-sm text-danger"
          >
            <p>{erreur}</p>
            <button
              type="button"
              onClick={() => setEssai((n) => n + 1)}
              className={`mt-2 font-semibold underline cursor-pointer ${STYLE_FOCUS}`}
            >
              Réessayer
            </button>
          </div>
        )}

        {attendEtat && !erreur && !etat && <SquelettePage />}

        {etat && onglet === "prediction" && (
          <VuePrediction etat={etat} ouvrirModeles={() => ouvrirOnglet("modeles")} />
        )}
        {etat && onglet === "modeles" && (
          <VueModeles etat={etat} onEtatMisAJour={setEtat} />
        )}
        {onglet === "cyclones" && <VueCyclones />}
      </main>
    </div>
  );
}
