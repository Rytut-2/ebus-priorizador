/**
 * Punto de entrada de alto nivel: analiza un escenario completo.
 * Es la única función que la interfaz necesita llamar (vía EngineClient).
 * En una versión con servidor, este es exactamente el cuerpo de POST /api/analyze.
 */
import { DEFAULT_WEIGHTS } from './defaults';
import { explain, type Explanation, type Lang } from './explain';
import { computeImpact, dieselKgCO2PerLiter, type ImpactResult } from './impact';
import { rankRoutes, type RankRow } from './ranking';
import { sensitivity, type SensitivityResult } from './sensitivity';
import { simulateRoute, type SimulationResult } from './simulate';
import type { BusModel, CityConfig, EnergyParams, Param, RankingWeights, RouteOps } from './types';

export interface AnalysisInput {
  city: CityConfig;
  buses: BusModel[];
  energy: EnergyParams;
  routes: RouteOps[];
  weights?: RankingWeights;
  lang?: Lang;
}

export interface RouteAnalysis {
  route: RouteOps;
  bus: BusModel;
  sim: SimulationResult;
  impact: ImpactResult;
  sensitivity: SensitivityResult;
  explanation: Explanation;
  rank: RankRow;
}

export interface AssumptionRow {
  group: string;
  key: string;
  param: Param;
}

export interface AnalysisOutput {
  routes: RouteAnalysis[];
  /** Rutas ordenadas por puntaje (ids). */
  order: string[];
  weights: RankingWeights;
  assumptions: AssumptionRow[];
  errors: { routeId: string; message: string }[];
}

/** La configuración de ciudad manda sobre el factor A/C (ARQ-06). */
export function effectiveEnergy(input: Pick<AnalysisInput, 'city' | 'energy'>): EnergyParams {
  return { ...input.energy, acFactor: input.city.climate.acFactor };
}

export function analyzeScenario(input: AnalysisInput): AnalysisOutput {
  const lang = input.lang ?? 'es';
  const weights = input.weights ?? DEFAULT_WEIGHTS;
  const energy = effectiveEnergy(input);
  const errors: AnalysisOutput['errors'] = [];
  const partial: Omit<RouteAnalysis, 'rank'>[] = [];

  for (const route of input.routes) {
    const bus = input.buses.find((b) => b.id === route.busId);
    if (!bus) {
      errors.push({ routeId: route.id, message: `Bus "${route.busId}" no está en el catálogo` });
      continue;
    }
    try {
      const sim = simulateRoute(route, bus, energy);
      const impact = computeImpact(sim, input.city, energy.chargeEfficiency.value);
      const sens = sensitivity(route, bus, energy);
      const explanation = explain(sim, lang, sens, route.charger.powerKW.value);
      partial.push({ route, bus, sim, impact, sensitivity: sens, explanation });
    } catch (err) {
      errors.push({ routeId: route.id, message: (err as Error).message });
    }
  }

  const ranks = rankRoutes(
    partial.map((p) => ({
      routeId: p.route.id,
      sim: p.sim,
      impact: p.impact,
      passengersPerDay: p.route.passengersPerDay.value,
    })),
    weights,
  );
  const routes = partial.map((p) => ({ ...p, rank: ranks.find((r) => r.routeId === p.route.id)! }));
  const order = [...routes].sort((a, b) => a.rank.rank - b.rank.rank).map((r) => r.route.id);

  return { routes, order, weights, assumptions: collectAssumptions(input, energy), errors };
}

/** Lista plana de TODOS los supuestos usados, para el panel "Supuestos". */
export function collectAssumptions(input: AnalysisInput, energy = effectiveEnergy(input)): AssumptionRow[] {
  const rows: AssumptionRow[] = [];
  const add = (group: string, obj: object, prefix = '') => {
    for (const [k, v] of Object.entries(obj)) {
      if (v && typeof v === 'object' && 'value' in v && 'unit' in v) rows.push({ group, key: prefix + k, param: v as Param });
    }
  };
  add('energy', energy);
  const c = input.city;
  add('city', { acFactor: c.climate.acFactor, operatingDaysPerYear: c.operatingDaysPerYear });
  add('city', c.tariffs);
  add('city', c.emissions);
  add('city', c.dieselBus);
  rows.push({
    group: 'city',
    key: 'dieselKgCO2PerLiter',
    param: {
      value: Math.round(dieselKgCO2PerLiter(c) * 1000) / 1000,
      unit: 'kg CO2/L',
      source: 'Calculado: FE × PCI × densidad',
      status: [c.emissions.dieselKgCO2PerTJ, c.emissions.dieselNcvMJPerKg, c.emissions.dieselDensityKgPerL].every(
        (p) => p.status === 'verificado',
      )
        ? 'verificado'
        : 'estimacion',
    },
  });
  for (const b of input.buses) {
    const { id, name, custom, ...params } = b;
    void id;
    void custom;
    add(`bus:${name}`, params);
  }
  for (const r of input.routes) {
    add(`route:${r.name}`, { passengersPerDay: r.passengersPerDay, avgLoadFactor: r.avgLoadFactor, chargerPowerKW: r.charger.powerKW });
  }
  return rows;
}
