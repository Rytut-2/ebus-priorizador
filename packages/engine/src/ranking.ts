/**
 * WEB-12/13 – Ranking y matriz facilidad vs. impacto.
 *
 * Viabilidad (facilidad), 0–1:
 *   sin recarga:   V = 0,7 + 0,3 × min(1, margen_final / 20 pts)
 *   con recarga:   V = 0,4 + 0,3 × holgura_carga
 *   no viable:     V = 0
 *   margen_final  = SoC final − SoC mínimo de fin de día (puntos %)
 *   holgura_carga = 1 − minutos de carga usados / minutos de parada disponibles para cargar
 *
 * Impacto, 0–1 (normalizado contra la mejor ruta del escenario):
 *   I = w_p × pax/pax_max + w_km × km/km_max + w_co2 × CO2/CO2_max     (w_p + w_km + w_co2 = 1)
 *
 * Puntaje:
 *   P = w_V × V + w_I × I                                                 (w_V + w_I = 1)
 *
 * Cuadrante (umbral 0,5): fácil+alto impacto = "Primero", difícil+alto = "Preparar",
 * fácil+bajo = "Complementar", difícil+bajo = "Después".
 */
import type { RankingWeights } from './types';
import type { SimulationResult } from './simulate';
import type { ImpactResult } from './impact';

export type Quadrant = 'first' | 'prepare' | 'complement' | 'later';

export const VIABILITY_BASE = { ok_no_charge: 0.7, ok_with_charge: 0.4, not_viable: 0 } as const;
export const MARGIN_BONUS = 0.3;
export const MARGIN_FULL_PTS = 20;
export const QUADRANT_THRESHOLD = 0.5;

export interface RankInput {
  routeId: string;
  sim: SimulationResult;
  impact: ImpactResult;
  passengersPerDay: number;
}

export interface RankRow {
  routeId: string;
  viability: number;
  impact: number;
  score: number;
  rank: number;
  quadrant: Quadrant;
  components: { passengersNorm: number; kmNorm: number; co2Norm: number; finalMarginPts: number };
}

/** Margen final en puntos de SoC (% de la capacidad efectiva) sobre el mínimo de fin de día. */
export function finalMarginPts(sim: SimulationResult): number {
  return (sim.finalSoc - sim.battery.socEndMin) * 100;
}

export function chargeSlack(sim: SimulationResult): number {
  if (sim.availableChargeMinutes <= 0) return 0;
  return Math.max(0, 1 - sim.totalChargeMinutes / sim.availableChargeMinutes);
}

export function viabilityScore(sim: SimulationResult): number {
  if (sim.status === 'not_viable') return 0;
  if (sim.status === 'ok_with_charge') return VIABILITY_BASE.ok_with_charge + MARGIN_BONUS * chargeSlack(sim);
  const m = Math.max(0, finalMarginPts(sim));
  return VIABILITY_BASE.ok_no_charge + MARGIN_BONUS * Math.min(1, m / MARGIN_FULL_PTS);
}

function normWeights(w: RankingWeights) {
  const vi = w.viability + w.impact || 1;
  const ik = w.passengers + w.km + w.co2 || 1;
  return {
    viability: w.viability / vi,
    impact: w.impact / vi,
    passengers: w.passengers / ik,
    km: w.km / ik,
    co2: w.co2 / ik,
  };
}

export function quadrantOf(viability: number, impact: number): Quadrant {
  const easy = viability >= QUADRANT_THRESHOLD;
  const high = impact >= QUADRANT_THRESHOLD;
  if (easy && high) return 'first';
  if (!easy && high) return 'prepare';
  if (easy && !high) return 'complement';
  return 'later';
}

export function rankRoutes(rows: RankInput[], weights: RankingWeights): RankRow[] {
  const w = normWeights(weights);
  const max = (f: (r: RankInput) => number) => Math.max(0, ...rows.map(f));
  const paxMax = max((r) => r.passengersPerDay);
  const kmMax = max((r) => r.impact.dieselKmReplacedPerDay);
  const co2Max = max((r) => r.impact.avoidedTCO2PerYear);
  const n = (v: number, m: number) => (m > 0 ? Math.max(0, v) / m : 0);

  const scored = rows.map((r) => {
    const passengersNorm = n(r.passengersPerDay, paxMax);
    const kmNorm = n(r.impact.dieselKmReplacedPerDay, kmMax);
    const co2Norm = n(r.impact.avoidedTCO2PerYear, co2Max);
    const viability = viabilityScore(r.sim);
    const impact = w.passengers * passengersNorm + w.km * kmNorm + w.co2 * co2Norm;
    return {
      routeId: r.routeId,
      viability,
      impact,
      score: w.viability * viability + w.impact * impact,
      rank: 0,
      quadrant: quadrantOf(viability, impact),
      components: { passengersNorm, kmNorm, co2Norm, finalMarginPts: finalMarginPts(r.sim) },
    };
  });
  [...scored].sort((a, b) => b.score - a.score).forEach((r, i) => (r.rank = i + 1));
  return scored;
}
