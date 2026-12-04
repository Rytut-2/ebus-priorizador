import { describe, expect, it } from 'vitest';
import {
  analyzeScenario,
  batteryWindow,
  chargeFor,
  computeImpact,
  consumptionPerKm,
  DEFAULT_WEIGHTS,
  dieselKgCO2PerLiter,
  explain,
  minutesToCharge,
  quadrantOf,
  rankRoutes,
  simulateRoute,
  viabilityScore,
} from '../src';
import { bus, city, handEnergy, p, route } from './fixtures';

const baseCons = {
  baseKWhPerKm: 1,
  acFactor: 1,
  occupancySensitivity: 0.15,
  loadFactor: 0,
  curbMassKg: 10000,
  passengerCapacity: 80,
  passengerMassKg: 70,
  lapLengthKm: 10,
  elevationGainM: 0,
  elevationLossM: 0,
  drivetrainEfficiency: 0.85,
  regenEfficiency: 0.5,
};

describe('ENE-01..04 consumo', () => {
  it('multiplica base × A/C × ocupación', () => {
    const c = consumptionPerKm({ ...baseCons, acFactor: 1.2, loadFactor: 1 });
    expect(c.total).toBeCloseTo(1 * 1.2 * 1.15, 10);
  });

  it('término de pendiente: 10 t subiendo 100 m en 10 km', () => {
    const c = consumptionPerKm({ ...baseCons, occupancySensitivity: 0, elevationGainM: 100 });
    // m g h / η / 3,6e6 / km = 10000·9,81·100/0,85/3,6e6/10
    expect(c.slope).toBeCloseTo((10000 * 9.81 * 100) / 0.85 / 3.6e6 / 10, 10);
  });

  it('ruta de ida y vuelta (sube y baja lo mismo) consume más que en plano', () => {
    const c = consumptionPerKm({ ...baseCons, elevationGainM: 100, elevationLossM: 100 });
    expect(c.slope).toBeGreaterThan(0);
  });

  it('la bajada no da consumo menor que plano × (1 − regen)', () => {
    const c = consumptionPerKm({ ...baseCons, occupancySensitivity: 0, elevationLossM: 5000 });
    expect(c.total).toBeCloseTo(0.5, 10);
  });
});

describe('ENE-05/06 batería', () => {
  it('ventana 10–90 %, 10 % degradación, 5 % reserva', () => {
    const b = batteryWindow({ nominalKWh: 400, socMin: 0.1, socMax: 0.9, degradationMargin: 0.1, endOfDayReserve: 0.05 });
    expect(b.effectiveKWh).toBeCloseTo(360);
    expect(b.usableKWh).toBeCloseTo(288);
    expect(b.reserveKWh).toBeCloseTo(20);
    expect(b.availableKWh).toBeCloseTo(268);
  });
  it('rechaza ventana inválida', () => {
    expect(() => batteryWindow({ nominalKWh: 1, socMin: 0.9, socMax: 0.1, degradationMargin: 0, endOfDayReserve: 0 })).toThrow();
  });
});

describe('ENE-07 carga', () => {
  const cp = { chargerKW: 200, busMaxKW: 100, efficiency: 0.9, taperStartSoc: 0.8, taperPowerFraction: 0.5, capacityKWh: 300, socMax: 0.9 };
  it('limita por la potencia del bus y aplica eficiencia', () => {
    const r = chargeFor(0.2, 60, cp); // 90 kW a batería, 1 h ⇒ 90 kWh ⇒ +0,3
    expect(r.socEnd).toBeCloseTo(0.5, 10);
    expect(r.energyFromGridKWh).toBeCloseTo(100, 10);
  });
  it('reduce la potencia sobre el 80 %', () => {
    // 0,7→0,8: 30 kWh a 90 kW = 20 min; 0,8→0,9: 30 kWh a 45 kW = 40 min
    expect(minutesToCharge(0.7, 0.9, cp)).toBeCloseTo(60, 8);
    const r = chargeFor(0.7, 40, cp);
    expect(r.socEnd).toBeCloseTo(0.8 + (20 / 60) * 45 / 300, 10);
  });
  it('no supera SoC_max', () => {
    expect(chargeFor(0.85, 600, cp).socEnd).toBeCloseTo(0.9, 10);
  });
});

describe('ENE-08 simulación', () => {
  it('ruta corta: cubre la jornada sin recarga', () => {
    const s = simulateRoute(route({ lapsPerDay: 4 }), bus(), handEnergy());
    expect(s.status).toBe('ok_no_charge');
    expect(s.finalSoc).toBeCloseTo(0.9 - (4 * 36) / 350, 10);
    expect(s.trace).toHaveLength(5);
  });
  it('horario imposible', () => {
    const s = simulateRoute(route({ lapsPerDay: 100, terminalDwellMin: 15 }), bus(), handEnergy());
    expect(s.status).toBe('not_viable');
    expect(s.failure).toBe('schedule');
  });
  it('recarga nocturna insuficiente', () => {
    const s = simulateRoute(
      route({ lapsPerDay: 4, serviceStart: '00:30', serviceEnd: '23:30', charger: { location: 'depot', powerKW: p(10) } }),
      bus(),
      handEnergy(),
    );
    expect(s.status).toBe('not_viable');
    expect(s.failure).toBe('overnight');
  });
  it('las cargas ocurren dentro de la parada', () => {
    const s = simulateRoute(route({ charger: { location: 'terminal', powerKW: p(50) } }), bus(), handEnergy());
    for (const c of s.charges) expect(c.minutes).toBeLessThanOrEqual(10 - 2 + 1e-9);
  });
});

describe('WEB-14/15 impacto', () => {
  it('factor diésel = 74 100 × 43 × 1e-6 × 0,84', () => {
    expect(dieselKgCO2PerLiter(city())).toBeCloseTo(2.676, 3);
  });
  it('CO2 evitado y costos por km', () => {
    const s = simulateRoute(route({ lapsPerDay: 4 }), bus(), handEnergy());
    const i = computeImpact(s, city(), 1);
    expect(i.dieselKmReplacedPerDay).toBe(100);
    expect(i.dieselTCO2PerYear).toBeCloseTo((100 * 0.4 * 2.67652 * 360) / 1000, 2);
    expect(i.electricTCO2PerYear).toBeCloseTo((144 * 0.2 * 360) / 1000, 6);
    expect(i.costPerKmDiesel).toBeCloseTo(1200);
    expect(i.costPerKmElectric).toBeCloseTo(1.44 * 800);
  });
});

describe('WEB-12/13 ranking', () => {
  it('cuadrantes', () => {
    expect(quadrantOf(0.8, 0.8)).toBe('first');
    expect(quadrantOf(0.2, 0.8)).toBe('prepare');
    expect(quadrantOf(0.8, 0.2)).toBe('complement');
    expect(quadrantOf(0.2, 0.2)).toBe('later');
  });
  it('no viable ⇒ viabilidad 0; sin recarga > con recarga', () => {
    const e = handEnergy();
    const nv = simulateRoute(route(), bus(), e);
    const ok = simulateRoute(route({ lapsPerDay: 4 }), bus(), e);
    const ch = simulateRoute(route({ charger: { location: 'terminal', powerKW: p(150) } }), bus(), e);
    expect(viabilityScore(nv)).toBe(0);
    expect(viabilityScore(ok)).toBeGreaterThan(viabilityScore(ch));
  });
  it('con recarga: V = 0,4 + 0,3 × holgura de carga', () => {
    const ch = simulateRoute(route({ charger: { location: 'terminal', powerKW: p(150) } }), bus(), handEnergy());
    // 7 paradas × (10 − 2) min = 56 min disponibles
    expect(ch.availableChargeMinutes).toBeCloseTo(56, 10);
    const slack = 1 - ch.totalChargeMinutes / 56;
    expect(viabilityScore(ch)).toBeCloseTo(0.4 + 0.3 * slack, 10);
    expect(viabilityScore(ch)).toBeGreaterThan(0.4);
    expect(viabilityScore(ch)).toBeLessThanOrEqual(0.7);
  });
  it('ordena por puntaje y normaliza el impacto', () => {
    const e = handEnergy();
    const mk = (id: string, laps: number, pax: number) => {
      const s = simulateRoute(route({ id, lapsPerDay: laps }), bus(), e);
      return { routeId: id, sim: s, impact: computeImpact(s, city(), 1), passengersPerDay: pax };
    };
    const rows = rankRoutes([mk('a', 4, 1000), mk('b', 6, 8000)], DEFAULT_WEIGHTS);
    const b = rows.find((r) => r.routeId === 'b')!;
    expect(b.impact).toBeCloseTo(1, 10);
    expect(b.rank).toBe(1);
  });
});

describe('análisis completo y explicación', () => {
  it('analiza un escenario y lista supuestos', () => {
    const out = analyzeScenario({
      city: city(),
      buses: [bus()],
      energy: handEnergy(),
      routes: [route(), route({ id: 'r2', name: 'Corta', lapsPerDay: 4 })],
    });
    expect(out.routes).toHaveLength(2);
    expect(out.order[0]).toBe('r2');
    expect(out.assumptions.length).toBeGreaterThan(15);
    expect(out.assumptions.every((a) => a.param.unit !== undefined && a.param.source)).toBe(true);
  });
  it('texto en español e inglés', () => {
    const s = simulateRoute(route({ lapsPerDay: 4 }), bus(), handEnergy());
    expect(explain(s, 'es').summary).toMatch(/Cubre la jornada con una sola carga y termina con \d+ %/);
    expect(explain(s, 'en').summary).toMatch(/Covers the full day/);
  });
  it('bus inexistente se reporta como error', () => {
    const out = analyzeScenario({ city: city(), buses: [bus()], energy: handEnergy(), routes: [route({ busId: 'x' })] });
    expect(out.errors).toHaveLength(1);
  });
});
