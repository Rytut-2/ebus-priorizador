/**
 * ENE-09 – Caso calculado a mano (exigido por ARQ-02).
 *
 *   Ruta: 25 km por vuelta × 8 vueltas = 200 km/día
 *   Consumo: 1,2 kWh/km × 1,20 (A/C +20 %) = 1,44 kWh/km
 *   Energía requerida: 200 km × 1,44 kWh/km = 288 kWh
 *   Batería: 350 kWh × 80 % usable (10–90 %) = 280 kWh
 *   288 kWh > 280 kWh  ⇒  NECESITA RECARGA (déficit 8 kWh)
 *
 *   Sin recarga en el día, tras 7 vueltas: SoC = 0,90 − 7×36/350 = 0,18
 *   La vuelta 8 consume 36/350 = 0,1029 ⇒ SoC = 0,077 < 0,10 ⇒ falla en la vuelta 8.
 */
import { describe, expect, it } from 'vitest';
import { simulateRoute, sensitivity } from '../src';
import { bus, handEnergy, p, route } from './fixtures';

describe('ENE-09: caso calculado a mano', () => {
  const sim = simulateRoute(route(), bus(), handEnergy());

  it('calcula km/día, consumo y energía como a mano', () => {
    expect(sim.kmPerDay).toBe(200);
    expect(sim.consumption.total).toBeCloseTo(1.44, 10);
    expect(sim.energyRequiredKWh).toBeCloseTo(288, 6);
    expect(sim.energyAvailableKWh).toBeCloseTo(280, 6);
    expect(sim.marginKWh).toBeCloseTo(-8, 6);
  });

  it('concluye que NECESITA RECARGA', () => {
    expect(sim.needsRecharge).toBe(true);
  });

  it('con cargador solo en patio no es viable y falla en la vuelta 8', () => {
    expect(sim.status).toBe('not_viable');
    expect(sim.failure).toBe('energy');
    expect(sim.failedAtLap).toBe(8);
    const lap7 = sim.trace.find((t) => t.lap === 7 && t.kind === 'lap_end')!;
    expect(lap7.soc).toBeCloseTo(0.18, 10);
  });

  it('con cargador de 150 kW en terminal se vuelve viable con recarga', () => {
    const s = simulateRoute(route({ charger: { location: 'terminal', powerKW: p(150) } }), bus(), handEnergy());
    expect(s.status).toBe('ok_with_charge');
    expect(s.charges.length).toBeGreaterThan(0);
    const charged = s.charges.reduce((a, c) => a + c.energyKWh, 0);
    expect(charged).toBeCloseTo(8, 6); // exactamente el déficit
    expect(s.finalSoc).toBeCloseTo(0.1, 6);
  });

  it('sensibilidad: batería mínima ≈ 288/0,8 = 360 kWh y máximo 7 vueltas', () => {
    const s = sensitivity(route(), bus(), handEnergy());
    expect(s.alreadyViable).toBe(false);
    expect(s.battery.feasible).toBe(true);
    if (s.battery.feasible) {
      expect(s.battery.minKWh).toBeGreaterThanOrEqual(360);
      expect(s.battery.minKWh).toBeLessThanOrEqual(365);
    }
    expect(s.laps).toEqual({ feasible: true, maxLaps: 7 });
    expect(s.charger.feasible).toBe(true);
    if (s.charger.feasible) expect(s.charger.moveToTerminal).toBe(true);
  });
});
