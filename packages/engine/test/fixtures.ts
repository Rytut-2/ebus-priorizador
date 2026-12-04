import { DEFAULT_ENERGY_PARAMS, type BusModel, type CityConfig, type EnergyParams, type Param, type RouteOps } from '../src';

export const p = (value: number, unit = ''): Param => ({ value, unit, source: 'test', status: 'supuesto' });

/** Parámetros "limpios" para cálculos a mano: sin degradación, sin reserva, sin ocupación, sin pendiente. */
export function handEnergy(over: Partial<Record<keyof EnergyParams, number>> = {}): EnergyParams {
  const e: EnergyParams = structuredClone(DEFAULT_ENERGY_PARAMS);
  const set: Partial<Record<keyof EnergyParams, number>> = {
    acFactor: 1.2,
    occupancySensitivity: 0,
    socMin: 0.1,
    socMax: 0.9,
    degradationMargin: 0,
    endOfDayReserve: 0,
    chargeEfficiency: 1,
    taperStartSoc: 0.8,
    taperPowerFraction: 0.5,
    plugOverheadMin: 2,
    ...over,
  };
  for (const [k, v] of Object.entries(set)) e[k as keyof EnergyParams] = p(v!);
  return e;
}

export function bus(over: Partial<{ battery: number; base: number; maxKW: number; mass: number; cap: number }> = {}): BusModel {
  return {
    id: 'b1',
    name: 'Bus prueba',
    batteryKWh: p(over.battery ?? 350, 'kWh'),
    baseConsumptionKWhPerKm: p(over.base ?? 1.2, 'kWh/km'),
    maxChargePowerKW: p(over.maxKW ?? 150, 'kW'),
    curbMassKg: p(over.mass ?? 13000, 'kg'),
    passengerCapacity: p(over.cap ?? 80, 'pax'),
  };
}

export function route(over: Partial<RouteOps> = {}): RouteOps {
  return {
    id: 'r1',
    name: 'Ruta prueba',
    lapLengthKm: 25,
    elevationGainM: 0,
    elevationLossM: 0,
    lapsPerDay: 8,
    serviceStart: '05:00',
    serviceEnd: '21:00',
    terminalDwellMin: 10,
    passengersPerDay: p(5000, 'pax/día'),
    avgLoadFactor: p(0.5),
    busId: 'b1',
    charger: { powerKW: p(150, 'kW'), location: 'depot' },
    ...over,
  };
}

export function city(): CityConfig {
  return {
    id: 'test',
    name: 'Test',
    country: 'CO',
    center: [0, 0],
    zoom: 12,
    currency: 'COP',
    climate: { description: '', acFactor: p(1.2) },
    tariffs: { electricityPerKWh: p(800), dieselPerLiter: p(3000) },
    emissions: {
      dieselKgCO2PerTJ: p(74100),
      dieselNcvMJPerKg: p(43),
      dieselDensityKgPerL: p(0.84),
      gridKgCO2PerKWh: p(0.2),
    },
    dieselBus: { litersPerKm: p(0.4) },
    operatingDaysPerYear: p(360),
  };
}
