/**
 * Prueba de humo sobre el escenario de demo (WEB-17) con los archivos reales
 * de data/: valida formato y que el motor produce un resultado completo.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  analyzeScenario,
  DEFAULT_ENERGY_PARAMS,
  featureToRouteOps,
  lineLengthKm,
  type BusModel,
  type CityConfig,
  type RouteCollection,
} from '../src';

const data = (p: string) => JSON.parse(readFileSync(new URL(`../../../data/${p}`, import.meta.url), 'utf8'));

const city: CityConfig = data('cities/santa-marta.json');
const buses: BusModel[] = data('catalog/buses.json').buses;
const routes: RouteCollection = data('scenarios/santa-marta-demo.routes.geojson');

describe('Escenario demo Santa Marta', () => {
  it('tiene 2–3 rutas GeoJSON y ≥ 2 buses', () => {
    expect(routes.type).toBe('FeatureCollection');
    expect(routes.features.length).toBeGreaterThanOrEqual(2);
    expect(routes.features.length).toBeLessThanOrEqual(3);
    expect(buses.length).toBeGreaterThanOrEqual(2);
  });

  it('todo parámetro tiene valor, unidad, fuente y estado; las estimaciones tienen fuente TODO', () => {
    const out = analyzeScenario({ city, buses, energy: DEFAULT_ENERGY_PARAMS, routes: routes.features.map(featureToRouteOps) });
    for (const a of out.assumptions) {
      expect(typeof a.param.value).toBe('number');
      expect(a.param.unit).toBeTruthy();
      expect(a.param.source).toBeTruthy();
      if (a.param.status === 'estimacion' && a.key !== 'dieselKgCO2PerLiter') expect(a.param.source).toBe('TODO');
      if (a.param.status === 'verificado') expect(a.param.source).toMatch(/https?:\/\//);
    }
  });

  it('el motor produce estados distintos para mostrar en la demo', () => {
    const out = analyzeScenario({ city, buses, energy: DEFAULT_ENERGY_PARAMS, routes: routes.features.map(featureToRouteOps) });
    expect(out.errors).toEqual([]);
    const statuses = new Set(out.routes.map((r) => r.sim.status));
    for (const r of out.routes) {
      // Salida legible para quien corre las pruebas.
      console.log(
        `${r.route.name}: ${r.sim.kmPerDay.toFixed(0)} km/día, ${r.sim.consumption.total.toFixed(2)} kWh/km, ` +
          `${r.sim.status}, rank ${r.rank.rank} → ${r.explanation.summary}`,
      );
    }
    expect(statuses.size).toBeGreaterThanOrEqual(2);
  });

  it('longitud calculada coincide con la de OSRM (±2 %)', () => {
    const r1 = routes.features.find((f) => f.properties.id === 'sm-r1')!;
    expect(lineLengthKm(r1.geometry.coordinates)).toBeGreaterThan(12.03 * 0.98);
    expect(lineLengthKm(r1.geometry.coordinates)).toBeLessThan(12.03 * 1.02);
  });
});
