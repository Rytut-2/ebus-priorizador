/**
 * WEB-14/15 – Impacto ambiental y económico de reemplazar un bus diésel por uno
 * eléctrico en la misma programación (mismas vueltas, mismos km).
 *
 *   kgCO2/L diésel   = FE[kg/TJ] × PCI[MJ/kg] × 1e-6 × densidad[kg/L]
 *   CO2 diésel/año   = km/día × L/km × kgCO2/L × días/año
 *   CO2 eléctrico/año= kWh_red/día × FE_red × días/año
 *   CO2 evitado      = CO2 diésel − CO2 eléctrico
 *   costo/km diésel  = L/km × precio_L
 *   costo/km eléctr. = (kWh/km ÷ η_carga) × tarifa_kWh
 *
 * Solo se considera energía (no mantenimiento ni capital): se indica en los supuestos.
 */
import type { CityConfig } from './types';
import type { SimulationResult } from './simulate';

export interface ImpactResult {
  dieselKmReplacedPerDay: number;
  dieselLitersPerDay: number;
  dieselKgCO2PerLiter: number;
  dieselTCO2PerYear: number;
  electricTCO2PerYear: number;
  avoidedTCO2PerYear: number;
  costPerKmDiesel: number;
  costPerKmElectric: number;
  savingsPerYear: number;
  currency: string;
}

export function dieselKgCO2PerLiter(city: CityConfig): number {
  const em = city.emissions;
  return em.dieselKgCO2PerTJ.value * em.dieselNcvMJPerKg.value * 1e-6 * em.dieselDensityKgPerL.value;
}

export function computeImpact(sim: SimulationResult, city: CityConfig, chargeEfficiency: number): ImpactResult {
  const days = city.operatingDaysPerYear.value;
  const lpk = city.dieselBus.litersPerKm.value;
  const km = sim.kmPerDay;
  const kgPerL = dieselKgCO2PerLiter(city);
  const litersDay = km * lpk;
  const dieselT = (litersDay * kgPerL * days) / 1000;
  const electricT = (sim.gridEnergyKWh * city.emissions.gridKgCO2PerKWh.value * days) / 1000;
  const costD = lpk * city.tariffs.dieselPerLiter.value;
  const costE = chargeEfficiency > 0 ? (sim.consumption.total / chargeEfficiency) * city.tariffs.electricityPerKWh.value : 0;
  return {
    dieselKmReplacedPerDay: km,
    dieselLitersPerDay: litersDay,
    dieselKgCO2PerLiter: kgPerL,
    dieselTCO2PerYear: dieselT,
    electricTCO2PerYear: electricT,
    avoidedTCO2PerYear: dieselT - electricT,
    costPerKmDiesel: costD,
    costPerKmElectric: costE,
    savingsPerYear: (costD - costE) * km * days,
    currency: city.currency,
  };
}
