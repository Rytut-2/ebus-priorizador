import type { EnergyParams, Param, RankingWeights } from './types';

const est = (value: number, unit: string, note?: string): Param => ({
  value,
  unit,
  source: 'TODO',
  status: 'estimacion',
  note,
});

const conv = (value: number, unit: string, source: string): Param => ({
  value,
  unit,
  source,
  status: 'supuesto',
});

/**
 * Parámetros energéticos por defecto. Cada uno tiene valor, unidad y fuente.
 * Los marcados 'estimacion' son valores de ejemplo que deben reemplazarse con
 * datos medidos del operador o del fabricante.
 */
export const DEFAULT_ENERGY_PARAMS: EnergyParams = {
  acFactor: est(1.2, '×', 'Clima cálido y húmedo (Caribe). El caso ENE-09 usa +20 %. Reemplazar con telemetría local.'),
  occupancySensitivity: est(0.15, 'fracción a 100 % de ocupación', 'Aumento de consumo con el bus lleno.'),
  passengerMassKg: est(70, 'kg/pasajero'),
  drivetrainEfficiency: est(0.85, 'fracción', 'Eficiencia batería→rueda en subida.'),
  regenEfficiency: est(0.5, 'fracción', 'Energía potencial recuperada en bajada.'),
  socMin: conv(0.1, 'fracción SoC', 'Requisito ENE-05: ventana usable por defecto 10–90 %'),
  socMax: conv(0.9, 'fracción SoC', 'Requisito ENE-05: ventana usable por defecto 10–90 %'),
  degradationMargin: est(0.1, 'fracción de capacidad', 'Pérdida de capacidad esperada a mitad de vida útil.'),
  endOfDayReserve: est(0.05, 'fracción de capacidad nominal', 'Reserva sobre el SoC mínimo al terminar la jornada.'),
  chargeEfficiency: est(0.92, 'fracción', 'Pérdidas cargador + batería.'),
  taperStartSoc: conv(0.8, 'fracción SoC', 'Requisito ENE-07: carga más lenta sobre el 80 %'),
  taperPowerFraction: est(0.5, 'fracción de potencia', 'Potencia relativa por encima del 80 % SoC.'),
  plugOverheadMin: est(2, 'min', 'Tiempo para conectar/desconectar en terminal.'),
};

/** Pesos por defecto de la fórmula de ranking (editables en la interfaz). */
export const DEFAULT_WEIGHTS: RankingWeights = {
  viability: 0.5,
  impact: 0.5,
  passengers: 0.4,
  km: 0.3,
  co2: 0.3,
};

/** Convierte parámetros documentados a números planos para el cálculo. */
export function values<T extends { [K in keyof T]: Param }>(p: T): { [K in keyof T]: number } {
  const out = {} as { [K in keyof T]: number };
  for (const k of Object.keys(p) as (keyof T)[]) out[k] = p[k].value;
  return out;
}
