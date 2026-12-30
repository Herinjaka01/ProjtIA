// Responsable : Angela
// Graphiques SVG utilisés dans l'interface (pluie annuelle et courbe ROC).

import { fmt, type MetriquesModele, type PointPluieLocalite } from "../types.ts";

export function GraphiquePluieLocalite({ localite, points, anneeCoupure }: { localite: string; points: PointPluieLocalite[]; anneeCoupure: number }) {
  if (points.length === 0) {
    return (
      <div className="rounded-lg border border-line bg-surface p-5">
        <h2 className="text-sm font-semibold text-ink">{localite}</h2>
      </div>
    );
  }
  const maxPluie = Math.max(50, ...points.map((p) => Math.max(p.pluie_totale_mm, p.normale_annuelle_mm))) * 1.12;
  const pas = 536 / Math.max(1, points.length);
  const normale = points[0].normale_annuelle_mm;
  const yNormale = 186 - (normale / maxPluie) * 156;
  const idxCoupure = points.findIndex((p) => p.annee === anneeCoupure);
  const xCoupure = idxCoupure >= 0 ? 44 + (idxCoupure + 1) * pas : null;

  return (
    <div className="rounded-lg border border-line bg-surface p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-sm font-semibold text-ink">Pluie : {localite}</h2>
        <span className="text-xs tabular-nums text-ink-muted">Normale : {fmt(normale, 0)} mm/an</span>
      </div>
      <svg viewBox="0 0 600 214" role="img" aria-label={`Pluie annuelle à ${localite}`} className="mt-3 h-auto w-full">
        <line x1="42" y1="186" x2="584" y2="186" stroke="#CBD5CE" />
        <line x1="42" y1="26" x2="42" y2="186" stroke="#CBD5CE" />
        <text x="36" y="189" textAnchor="end" className="fill-[#4D5951] text-[10px] tabular-nums">0</text>
        <text x="36" y="110" textAnchor="end" className="fill-[#4D5951] text-[10px] tabular-nums">{fmt(maxPluie / 2, 0)}</text>
        <text x="36" y="32" textAnchor="end" className="fill-[#4D5951] text-[10px] tabular-nums">{fmt(maxPluie, 0)}</text>
        <text x="44" y="18" className="fill-[#4D5951] text-[10px]">mm / an</text>
        {points.map((p, idx) => {
          const x = 44 + idx * pas, h = (p.pluie_totale_mm / maxPluie) * 156;
          return (
            <g key={p.annee}>
              <rect x={x + 1} y={186 - h} width={Math.max(4, pas - 3)} height={h} rx="1.5" fill={p.annee > anneeCoupure ? "#1F5E3B" : "#B8C7BD"}>
                <title>{p.annee} : {fmt(p.pluie_totale_mm, 1)} mm</title>
              </rect>
              {idx % 5 === 0 && (
                <text x={x + pas / 2} y="204" textAnchor="middle" className="fill-[#4D5951] text-[9px] tabular-nums">{p.annee}</text>
              )}
            </g>
          );
        })}
        <line x1="42" y1={yNormale} x2="584" y2={yNormale} stroke="#17201A" strokeWidth="1.2" strokeDasharray="4 3" />
        {xCoupure !== null && <line x1={xCoupure} y1="26" x2={xCoupure} y2="188" stroke="#4D5951" strokeWidth="1" strokeDasharray="2 3" />}
      </svg>
    </div>
  );
}
