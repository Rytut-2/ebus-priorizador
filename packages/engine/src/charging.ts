/**
 * ENE-07 – Recarga con potencia, eficiencia y reducción sobre el 80 %.
 *
 *   P_red      = min(P_cargador, P_max_bus)
 *   P_batería  = P_red × η_carga                       si SoC < SoC_taper
 *              = P_red × η_carga × fracción_taper      si SoC ≥ SoC_taper
 *
 * La integración es analítica por tramos (no por pasos de tiempo), así que es
 * exacta y rápida para la búsqueda de sensibilidad.
 */

export interface ChargeParams {
  chargerKW: number;
  busMaxKW: number;
  efficiency: number;
  taperStartSoc: number;
  taperPowerFraction: number;
  /** Capacidad efectiva de la batería (kWh). */
  capacityKWh: number;
  /** SoC máximo permitido. */
  socMax: number;
}

export interface ChargeResult {
  socStart: number;
  socEnd: number;
  /** Energía que entra a la batería (kWh). */
  energyToBatteryKWh: number;
  /** Energía tomada de la red (kWh). */
  energyFromGridKWh: number;
  /** Minutos efectivamente usados (≤ minutos disponibles). */
  minutesUsed: number;
}

export function effectivePowerKW(p: Pick<ChargeParams, 'chargerKW' | 'busMaxKW'>): number {
  return Math.max(0, Math.min(p.chargerKW, p.busMaxKW));
}

/** Carga durante `minutes` minutos partiendo de `socStart`, hasta `targetSoc` (por defecto socMax). */
export function chargeFor(socStart: number, minutes: number, p: ChargeParams, targetSoc = p.socMax): ChargeResult {
  const target = Math.min(targetSoc, p.socMax);
  const pBat = effectivePowerKW(p) * p.efficiency; // kW hacia batería antes del taper
  let soc = socStart;
  let t = Math.max(0, minutes) / 60; // h
  let used = 0;
  if (pBat <= 0 || p.capacityKWh <= 0 || soc >= target) {
    return { socStart, socEnd: soc, energyToBatteryKWh: 0, energyFromGridKWh: 0, minutesUsed: 0 };
  }
  // Tramo 1: hasta el SoC de reducción.
  const kink = Math.min(target, p.taperStartSoc);
  if (soc < kink) {
    const hNeeded = ((kink - soc) * p.capacityKWh) / pBat;
    const h = Math.min(t, hNeeded);
    soc += (h * pBat) / p.capacityKWh;
    t -= h;
    used += h;
  }
  // Tramo 2: potencia reducida hasta el objetivo.
  if (t > 0 && soc < target) {
    const pTaper = pBat * p.taperPowerFraction;
    if (pTaper > 0) {
      const hNeeded = ((target - soc) * p.capacityKWh) / pTaper;
      const h = Math.min(t, hNeeded);
      soc += (h * pTaper) / p.capacityKWh;
      used += h;
    }
  }
  soc = Math.min(soc, target);
  const eBat = (soc - socStart) * p.capacityKWh;
  return {
    socStart,
    socEnd: soc,
    energyToBatteryKWh: eBat,
    energyFromGridKWh: p.efficiency > 0 ? eBat / p.efficiency : 0,
    minutesUsed: used * 60,
  };
}

/** Minutos necesarios para cargar de socStart a socTarget. Infinity si no hay potencia. */
export function minutesToCharge(socStart: number, socTarget: number, p: ChargeParams): number {
  const target = Math.min(socTarget, p.socMax);
  if (socStart >= target) return 0;
  const pBat = effectivePowerKW(p) * p.efficiency;
  if (pBat <= 0) return Infinity;
  const kink = Math.min(target, p.taperStartSoc);
  let h = 0;
  let soc = socStart;
  if (soc < kink) {
    h += ((kink - soc) * p.capacityKWh) / pBat;
    soc = kink;
  }
  if (soc < target) {
    const pTaper = pBat * p.taperPowerFraction;
    if (pTaper <= 0) return Infinity;
    h += ((target - soc) * p.capacityKWh) / pTaper;
  }
  return h * 60;
}
