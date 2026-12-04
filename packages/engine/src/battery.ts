/**
 * ENE-05/06 – Ventana de batería usable, degradación y reserva.
 *
 *   capacidad_efectiva = capacidad_nominal × (1 − degradación)
 *   energía_usable     = capacidad_efectiva × (SoC_max − SoC_min)
 *   energía_disponible = energía_usable − reserva_fin_de_día
 *
 * El SoC se expresa siempre como fracción de la capacidad EFECTIVA.
 * La reserva se expresa como fracción de la capacidad nominal (más intuitivo
 * para el usuario) y se convierte.
 */

export interface BatteryInput {
  nominalKWh: number;
  socMin: number;
  socMax: number;
  degradationMargin: number;
  endOfDayReserve: number;
}

export interface BatteryWindow {
  nominalKWh: number;
  effectiveKWh: number;
  usableKWh: number;
  reserveKWh: number;
  /** Energía disponible para operar sin recargar (kWh). */
  availableKWh: number;
  socMin: number;
  socMax: number;
  /** SoC mínimo permitido al final del día (fracción de capacidad efectiva). */
  socEndMin: number;
}

export function batteryWindow(b: BatteryInput): BatteryWindow {
  if (b.socMax <= b.socMin) throw new Error('socMax debe ser mayor que socMin');
  const effectiveKWh = b.nominalKWh * (1 - b.degradationMargin);
  const usableKWh = effectiveKWh * (b.socMax - b.socMin);
  const reserveKWh = b.nominalKWh * b.endOfDayReserve;
  const socEndMin = effectiveKWh > 0 ? b.socMin + reserveKWh / effectiveKWh : 1;
  return {
    nominalKWh: b.nominalKWh,
    effectiveKWh,
    usableKWh,
    reserveKWh,
    availableKWh: Math.max(0, usableKWh - reserveKWh),
    socMin: b.socMin,
    socMax: b.socMax,
    socEndMin,
  };
}
