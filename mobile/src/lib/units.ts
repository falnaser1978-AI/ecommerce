/*
 * Units, same rules as the web app (src/lib/gym.ts): every weight is stored in kilograms.
 * The user's unit only decides which unit is typed and shown first; both are always shown.
 */
export type Unit = "kg" | "lb";

export const LB_PER_KG = 2.20462;

export function otherUnit(unit: Unit): Unit {
  return unit === "kg" ? "lb" : "kg";
}

/** A stored weight (kg) in the given unit. */
export function kgTo(unit: Unit, kg: number): number {
  return unit === "kg" ? kg : kg * LB_PER_KG;
}

/** A weight typed in `unit`, converted to kg for storing (3 decimals, enough to round-trip). */
export function toKg(unit: Unit, value: number): number {
  return unit === "kg" ? value : Math.round((value / LB_PER_KG) * 1000) / 1000;
}

function formatAmount(n: number): string {
  return n.toLocaleString(undefined, { maximumFractionDigits: Math.abs(n) < 100 ? 1 : 0 });
}

/** A stored weight (kg) in both units, the chosen one first: "225 kg · 496 lb". */
export function formatBoth(kg: number, unit: Unit): string {
  const other = otherUnit(unit);
  return `${formatAmount(kgTo(unit, kg))} ${unit} · ${formatAmount(kgTo(other, kg))} ${other}`;
}

export function isUnit(v: unknown): v is Unit {
  return v === "kg" || v === "lb";
}
