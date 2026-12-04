/**
 * Escenario: todo lo que el usuario edita. Se guarda/carga como JSON (WEB-18);
 * las rutas viajan como GeoJSON FeatureCollection (ARQ-03).
 */
import { z } from 'zod';
import {
  DEFAULT_ENERGY_PARAMS,
  DEFAULT_WEIGHTS,
  type BusModel,
  type CityConfig,
  type EnergyParams,
  type Param,
  type RankingWeights,
  type RouteCollection,
  type RouteFeature,
  type RouteFeatureProps,
} from '@ebus/engine';
import santaMarta from '../../../data/cities/santa-marta.json';
import catalog from '../../../data/catalog/buses.json';
import demoManifest from '../../../data/scenarios/santa-marta-demo.json';
import demoRoutesRaw from '../../../data/scenarios/santa-marta-demo.routes.geojson?raw';

export interface Scenario {
  format: 'ebus-scenario';
  version: 1;
  name: string;
  city: CityConfig;
  buses: BusModel[];
  energy: EnergyParams;
  weights: RankingWeights;
  routes: RouteCollection;
}

/* ---------- Validación (zod) ---------- */
const ParamZ = z.object({
  value: z.number().finite(),
  unit: z.string(),
  source: z.string(),
  status: z.enum(['verificado', 'supuesto', 'estimacion']),
  note: z.string().optional(),
});
const BusZ = z.object({
  id: z.string(),
  name: z.string(),
  batteryKWh: ParamZ,
  baseConsumptionKWhPerKm: ParamZ,
  maxChargePowerKW: ParamZ,
  curbMassKg: ParamZ,
  passengerCapacity: ParamZ,
  custom: z.boolean().optional(),
});
const CityZ = z.object({
  id: z.string(),
  name: z.string(),
  country: z.string(),
  center: z.tuple([z.number(), z.number()]),
  zoom: z.number(),
  currency: z.string(),
  climate: z.object({ description: z.string(), acFactor: ParamZ }),
  tariffs: z.object({ electricityPerKWh: ParamZ, dieselPerLiter: ParamZ }),
  emissions: z.object({ dieselKgCO2PerTJ: ParamZ, dieselNcvMJPerKg: ParamZ, dieselDensityKgPerL: ParamZ, gridKgCO2PerKWh: ParamZ }),
  dieselBus: z.object({ litersPerKm: ParamZ }),
  operatingDaysPerYear: ParamZ,
});
const ScenarioZ = z.object({
  format: z.literal('ebus-scenario'),
  version: z.literal(1),
  name: z.string(),
  city: CityZ,
  buses: z.array(BusZ).min(1),
  energy: z.record(ParamZ),
  weights: z.object({ viability: z.number(), impact: z.number(), passengers: z.number(), km: z.number(), co2: z.number() }),
  routes: z.object({ type: z.literal('FeatureCollection'), features: z.array(z.any()) }),
});

/* ---------- Valores por defecto de una ruta nueva ---------- */
const est = (value: number, unit: string, note?: string): Param => ({ value, unit, source: 'TODO', status: 'estimacion', note });

let counter = 0;
export function newRouteId(): string {
  counter += 1;
  return `r-${Date.now().toString(36)}-${counter}`;
}

export function defaultRouteProps(name: string, busId: string, partial: Partial<RouteFeatureProps> = {}): RouteFeatureProps {
  return {
    id: newRouteId(),
    name,
    lapsPerDay: 10,
    serviceStart: '05:00',
    serviceEnd: '21:00',
    terminalDwellMin: 10,
    passengersPerDay: est(5000, 'pasajeros/día', 'Ingrese conteos reales o una estimación documentada.'),
    avgLoadFactor: est(0.6, 'fracción'),
    busId,
    charger: { location: 'depot', powerKW: est(150, 'kW') },
    ...partial,
  };
}

/** Normaliza un Feature cualquiera (LineString o MultiLineString) a RouteFeature con propiedades completas. */
export function normalizeFeature(f: any, i: number, busId: string): RouteFeature | null {
  const g = f?.geometry;
  if (!g) return null;
  let coords: [number, number][];
  if (g.type === 'LineString') coords = g.coordinates;
  else if (g.type === 'MultiLineString') coords = g.coordinates.flat();
  else return null;
  if (!Array.isArray(coords) || coords.length < 2) return null;
  const props = f.properties ?? {};
  const base = defaultRouteProps(props.name ?? `Ruta ${i + 1}`, busId);
  return {
    type: 'Feature',
    geometry: { type: 'LineString', coordinates: coords.map((c) => [Number(c[0]), Number(c[1])]) },
    properties: { ...base, ...props, id: props.id ?? base.id, charger: props.charger ?? base.charger },
  };
}

/* ---------- Escenarios predefinidos ---------- */
export function demoScenario(): Scenario {
  const routes = JSON.parse(demoRoutesRaw) as RouteCollection;
  return {
    format: 'ebus-scenario',
    version: 1,
    name: demoManifest.name,
    city: structuredClone(santaMarta) as CityConfig,
    buses: structuredClone(catalog.buses) as BusModel[],
    energy: structuredClone(DEFAULT_ENERGY_PARAMS),
    weights: { ...DEFAULT_WEIGHTS },
    routes,
  };
}

export function emptyScenario(): Scenario {
  return { ...demoScenario(), name: 'Nuevo escenario', routes: { type: 'FeatureCollection', features: [] } };
}

/* ---------- Guardar / cargar ---------- */
export function serializeScenario(s: Scenario): string {
  return JSON.stringify(s, null, 2);
}

export function routesToGeoJSON(s: Scenario): string {
  return JSON.stringify(s.routes, null, 2);
}

/**
 * Acepta (a) un escenario completo guardado por la herramienta, o
 * (b) un GeoJSON (FeatureCollection / Feature) con rutas: se agregan al escenario actual.
 */
export function parseUpload(text: string, current: Scenario): Scenario {
  const data = JSON.parse(text);
  if (data?.format === 'ebus-scenario') {
    const parsed = ScenarioZ.parse(data);
    const busId = parsed.buses[0].id;
    const features = parsed.routes.features.map((f, i) => normalizeFeature(f, i, busId)).filter(Boolean) as RouteFeature[];
    return {
      ...(parsed as unknown as Scenario),
      energy: { ...DEFAULT_ENERGY_PARAMS, ...(parsed.energy as Partial<EnergyParams>) },
      routes: { type: 'FeatureCollection', features },
    };
  }
  const feats = data?.type === 'FeatureCollection' ? data.features : data?.type === 'Feature' ? [data] : null;
  if (!feats) throw new Error('Formato no reconocido: se espera un escenario ebus-scenario o GeoJSON.');
  const busId = current.buses[0].id;
  const offset = current.routes.features.length;
  const used = new Set(current.routes.features.map((f) => f.properties.id));
  const added = (feats.map((f: any, i: number) => normalizeFeature(f, offset + i, busId)).filter(Boolean) as RouteFeature[]).map((f) => {
    // Evita ids duplicados al importar rutas que ya están en el escenario.
    const id = used.has(f.properties.id) ? newRouteId() : f.properties.id;
    used.add(id);
    return { ...f, properties: { ...f.properties, id } };
  });
  if (!added.length) throw new Error('El GeoJSON no contiene líneas (LineString/MultiLineString).');
  return { ...current, routes: { type: 'FeatureCollection', features: [...current.routes.features, ...added] } };
}

export function download(filename: string, text: string, mime = 'application/json') {
  const url = URL.createObjectURL(new Blob([text], { type: mime }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
