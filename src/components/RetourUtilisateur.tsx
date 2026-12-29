// Responsable : Francia
// Composants partagés : champ numérique avec unité, validation, squelettes et modale de retour.

import { useEffect } from "react";

export type EtatModalRetour = { type: "succes" | "erreur"; message: string; detail?: string } | null;

export function validerNombres(
  specs: ReadonlyArray<{ cle: string; min: number; max: number }>,
  valeurs: Record<string, string>
): { nombres: Record<string, number>; erreurs: Record<string, string> } {
  const nombres: Record<string, number> = {};
  const erreurs: Record<string, string> = {};
  for (const { cle, min, max } of specs) {
    const brut = valeurs[cle]?.trim() ?? "";
    if (brut === "") { erreurs[cle] = `Indiquez une valeur entre ${min} et ${max}.`; continue; }
    const n = Number(brut.replace(",", "."));
    if (!Number.isFinite(n)) { erreurs[cle] = `Saisissez un nombre entre ${min} et ${max}.`; continue; }
    if (n < min || n > max) { erreurs[cle] = `Entrez une valeur entre ${min} et ${max}.`; continue; }
    nombres[cle] = n;
  }
  return { nombres, erreurs };
}

export function ChampMesure({
  id, label, unite, pad = "pr-12", min, max, value, onChange, erreur,
}: {
  id: string; label: string; unite: string; pad?: string; min: number; max: number;
  value: string; onChange: (val: string) => void; erreur?: string;
}) {
  const uniteId = `${id}-unite`, erreurId = `${id}-erreur`;
  return (
    <div className="w-full">
      <label htmlFor={id} className="block text-xs font-medium text-ink-muted">{label}</label>
      <div className="relative mt-1.5 w-full">
        <input
          id={id} type="number" inputMode="decimal" step="any" min={min} max={max}
          aria-invalid={erreur ? "true" : undefined}
          aria-describedby={erreur ? `${uniteId} ${erreurId}` : uniteId}
          value={value} onChange={(e) => onChange(e.target.value)}
          className={`min-h-11 w-full appearance-none rounded-md border bg-surface py-2 pl-3 ${pad} text-sm tabular-nums text-ink [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none ${erreur ? "border-danger" : "border-line"}`}
        />
        <span id={uniteId} className="pointer-events-none absolute inset-y-0 right-3 flex items-center select-none text-sm text-ink-muted">
          {unite}
        </span>
      </div>
      {erreur && <p id={erreurId} role="alert" className="mt-1 text-xs text-danger">{erreur}</p>}
    </div>
  );
}

export const Squelette = ({ className = "" }: { className?: string }) => (
  <div aria-hidden="true" className={`squelette rounded ${className}`} />
);

export function SquelettePage() {
  return (
    <div aria-busy="true" aria-live="polite" className="space-y-6">
      <span className="sr-only">Chargement…</span>
      <Squelette className="h-8 w-36" />
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="space-y-4 lg:col-span-5">
          <div className="space-y-4 rounded-lg border border-line bg-surface p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Squelette className="h-16 w-full" /><Squelette className="h-16 w-full" />
            </div>
            <div className="grid grid-cols-1 gap-3 border-t border-line pt-4 sm:grid-cols-2">
              {Array.from({ length: 5 }, (_, i) => <Squelette key={i} className="h-16 w-full" />)}
            </div>
          </div>
          <Squelette className="h-12 w-full rounded-md" />
        </div>
        <div className="space-y-4 lg:col-span-7">
          <SqueletteGraphique />
          <SqueletteResultat />
        </div>
      </div>
    </div>
  );
}

export const SqueletteTableau = ({ lignes = 3 }: { lignes?: number }) => (
  <div aria-busy="true" className="space-y-3 rounded-lg border border-line bg-surface p-4 sm:p-5">
    <Squelette className="h-4 w-28" />
    {Array.from({ length: lignes }, (_, i) => <Squelette key={i} className="h-8 w-full" />)}
  </div>
);

export const SqueletteGraphique = () => (
  <div aria-busy="true" className="rounded-lg border border-line bg-surface p-5">
    <Squelette className="h-4 w-28" />
    <Squelette className="mt-3 h-52 w-full" />
  </div>
);

export const SqueletteResultat = () => (
  <div aria-busy="true" className="space-y-2.5 rounded-lg border border-line bg-surface p-5">
    <Squelette className="h-7 w-52" />
    <Squelette className="h-4 w-44" />
  </div>
);

export function ModalRetour({ retour, onFermer }: { retour: EtatModalRetour; onFermer: () => void }) {
  useEffect(() => {
    if (!retour) return;
    if (retour.type === "succes") { const t = setTimeout(onFermer, 3000); return () => clearTimeout(t); }
    const auClavier = (e: KeyboardEvent) => { if (e.key === "Escape") onFermer(); };
    window.addEventListener("keydown", auClavier);
    return () => window.removeEventListener("keydown", auClavier);
  }, [retour, onFermer]);

  if (!retour) return null;
  const estSucces = retour.type === "succes";

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-ink/20 px-4 backdrop-blur-xs" onClick={estSucces ? undefined : onFermer}>
      <div
        role={estSucces ? "status" : "alertdialog"}
        aria-live={estSucces ? "polite" : "assertive"}
        aria-modal={estSucces ? undefined : "true"}
        aria-labelledby="modal-retour-titre"
        onClick={(e) => e.stopPropagation()}
        className="boite-retour w-full max-w-xs rounded-lg border border-line bg-surface p-6 text-center"
      >
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full border border-line">
          <svg viewBox="0 0 36 36" className="h-7 w-7" fill="none" aria-hidden="true">
            {estSucces ? (
              <path d="M9 19l6 6 12-13" stroke="#1F5E3B" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" className="trace-symbole" />
            ) : (
              <>
                <path d="M11 11l14 14" stroke="#17201A" strokeWidth="3" strokeLinecap="round" className="trace-symbole" />
                <path d="M25 11L11 25" stroke="#17201A" strokeWidth="3" strokeLinecap="round" className="trace-symbole" />
              </>
            )}
          </svg>
        </div>
        <p id="modal-retour-titre" className="mt-4 text-base font-semibold text-ink">{retour.message}</p>
        {retour.detail && <p className="mt-1.5 text-sm text-ink-muted">{retour.detail}</p>}
        {!estSucces && (
          <button type="button" onClick={onFermer} autoFocus className="mt-5 min-h-10 w-full rounded-md border border-line bg-surface px-4 py-2 text-sm font-semibold text-ink hover:bg-canvas cursor-pointer">
            Fermer
          </button>
        )}
      </div>
    </div>
  );
}
