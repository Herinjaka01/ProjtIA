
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
