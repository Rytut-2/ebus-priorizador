/**
 * ENE-01..04 – Consumo energético por km.
 *
 *   consumo [kWh/km] = base × f_AC × f_ocupación + término_pendiente
 *
 *   f_ocupación = 1 + sensibilidad × ocupación
 *   término_pendiente = (m·g·Δh⁺ / η_tracción − m·g·Δh⁻ · η_regen) / 3,6e6 / L_vuelta
 *
 * El término de pendiente no puede hacer el consumo neto menor que el consumo
 * en plano multiplicado por (1 − regen); así se evita "energía gratis" en rutas
 * con mucha bajada.
 */

export const G = 9.81; // m/s²
export const J_PER_KWH = 3.6e6;

export interface ConsumptionInput {
  baseKWhPerKm: number;
  acFactor: number;
  occupancySensitivity: number;
  /** Ocupación media 0–1. */
  loadFactor: number;
  curbMassKg: number;
  passengerCapacity: number;
  passengerMassKg: number;
  lapLengthKm: number;
  elevationGainM: number;
  elevationLossM: number;
  drivetrainEfficiency: number;
  regenEfficiency: number;
}

export interface ConsumptionBreakdown {
  /** Consumo base en plano (kWh/km). */
  base: number;
  acFactor: number;
  occupancyFactor: number;
  /** Consumo en plano con A/C y ocupación (kWh/km). */
  flat: number;
  /** Término por pendiente (kWh/km, puede ser negativo). */
  slope: number;
  /** Consumo total (kWh/km). */
  total: number;
  /** Masa de operación usada (kg). */
  operatingMassKg: number;
}

export function occupancyFactor(sensitivity: number, loadFactor: number): number {
  const lf = Math.min(1, Math.max(0, loadFactor));
  return 1 + sensitivity * lf;
}

export function operatingMass(i: Pick<ConsumptionInput, 'curbMassKg' | 'passengerCapacity' | 'passengerMassKg' | 'loadFactor'>): number {
  return i.curbMassKg + i.passengerCapacity * Math.min(1, Math.max(0, i.loadFactor)) * i.passengerMassKg;
}

/** Término por pendiente en kWh/km para una vuelta. */
export function slopeTermKWhPerKm(i: ConsumptionInput): number {
  if (i.lapLengthKm <= 0) return 0;
  const m = operatingMass(i);
  const up = (m * G * Math.max(0, i.elevationGainM)) / i.drivetrainEfficiency;
  const down = m * G * Math.max(0, i.elevationLossM) * i.regenEfficiency;
  return (up - down) / J_PER_KWH / i.lapLengthKm;
}

export function consumptionPerKm(i: ConsumptionInput): ConsumptionBreakdown {
  const occ = occupancyFactor(i.occupancySensitivity, i.loadFactor);
  const flat = i.baseKWhPerKm * i.acFactor * occ;
  const slope = slopeTermKWhPerKm(i);
  const floor = flat * (1 - i.regenEfficiency);
  return {
    base: i.baseKWhPerKm,
    acFactor: i.acFactor,
    occupancyFactor: occ,
    flat,
    slope,
    total: Math.max(floor, flat + slope),
    operatingMassKg: operatingMass(i),
  };
}
