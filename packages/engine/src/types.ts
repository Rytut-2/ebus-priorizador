/**
 * Tipos del motor de cálculo. El motor es puro: no conoce mapas, DOM ni red.
 * Recibe números y devuelve resultados serializables (JSON), de modo que puede
 * ejecutarse igual en el navegador, en las pruebas o en un servidor futuro.
 */

/**
 * Estado de verificación de un parámetro.
 * - verificado: tiene un enlace a una fuente pública revisada.
 * - supuesto:   convención de modelado fijada por el equipo (p. ej. ventana 10–90 %).
 * - estimacion: valor de ejemplo, se muestra como "ESTIMACIÓN – reemplazar".
 */
export type ParamStatus = 'verificado' | 'supuesto' | 'estimacion';

/**
 * Parámetro documentado: todo valor de entrada lleva unidad y fuente.
 * Si `status` es 'estimacion', la interfaz lo muestra como
 * "ESTIMACIÓN – reemplazar" y `source` debe ser "TODO" o una pista de dónde buscar.
 */
export interface Param<T = number> {
  value: T;
  unit: string;
  source: string;
  status: ParamStatus;
  note?: string;
}

export type ChargerLocation = 'terminal' | 'depot';

export interface BusModel {
  id: string;
  name: string;
  batteryKWh: Param;
  /** Consumo base en plano, sin A/C, en vacío (kWh/km). */
  baseConsumptionKWhPerKm: Param;
  /** Potencia máxima de carga que acepta el bus (kW). */
  maxChargePowerKW: Param;
  /** Masa en vacío (kg), usada para el término de pendiente. */
  curbMassKg: Param;
  /** Capacidad total de pasajeros, usada para el factor de ocupación. */
  passengerCapacity: Param;
  custom?: boolean;
}

export interface Charger {
  powerKW: Param;
  location: ChargerLocation;
}

/** Datos operativos de una ruta (una vuelta = recorrido completo ida y regreso). */
export interface RouteOps {
  id: string;
  name: string;
  /** Longitud de una vuelta (km). Calculada desde la geometría. */
  lapLengthKm: number;
  /** Ascenso acumulado por vuelta (m). 0 si no hay perfil de elevación. */
  elevationGainM: number;
  /** Descenso acumulado por vuelta (m). */
  elevationLossM: number;
  lapsPerDay: number;
  /** Inicio y fin de operación, formato "HH:MM". */
  serviceStart: string;
  serviceEnd: string;
  /** Tiempo de parada en terminal entre vueltas (min). */
  terminalDwellMin: number;
  /** Pasajeros por día en la ruta (DAT-06). */
  passengersPerDay: Param;
  /** Ocupación media del bus (0–1). */
  avgLoadFactor: Param;
  busId: string;
  charger: Charger;
}

/** Parámetros del modelo energético (ENE-01..07). */
export interface EnergyParams {
  /** Factor multiplicativo por aire acondicionado (≥1). ENE-02 */
  acFactor: Param;
  /** Aumento de consumo con el bus lleno (p. ej. 0,15 = +15 % a ocupación 100 %). ENE-03 */
  occupancySensitivity: Param;
  /** Masa media por pasajero (kg). ENE-04 */
  passengerMassKg: Param;
  /** Eficiencia de tracción batería→rueda en subida (0–1). ENE-04 */
  drivetrainEfficiency: Param;
  /** Fracción de energía potencial recuperada en bajada (0–1). ENE-04 */
  regenEfficiency: Param;
  /** Ventana de batería usable. ENE-05 */
  socMin: Param;
  socMax: Param;
  /** Margen por degradación de capacidad (0–1). ENE-06 */
  degradationMargin: Param;
  /** Reserva mínima de energía al final de la jornada, fracción de la capacidad nominal. ENE-06 */
  endOfDayReserve: Param;
  /** Eficiencia de carga red→batería (0–1). ENE-07 */
  chargeEfficiency: Param;
  /** SoC a partir del cual la carga se reduce. ENE-07 */
  taperStartSoc: Param;
  /** Fracción de potencia por encima del SoC de reducción. ENE-07 */
  taperPowerFraction: Param;
  /** Minutos perdidos en cada parada para conectar/desconectar. ENE-08 */
  plugOverheadMin: Param;
}

/** Configuración por ciudad (ARQ-06). */
export interface CityConfig {
  id: string;
  name: string;
  country: string;
  center: [number, number];
  zoom: number;
  currency: string;
  climate: { description: string; acFactor: Param };
  tariffs: {
    electricityPerKWh: Param;
    dieselPerLiter: Param;
  };
  emissions: {
    /** Factor de emisión del diésel en kg CO2/TJ (base poder calorífico neto). */
    dieselKgCO2PerTJ: Param;
    /** Poder calorífico neto del diésel (MJ/kg). */
    dieselNcvMJPerKg: Param;
    /** Densidad del diésel (kg/L). */
    dieselDensityKgPerL: Param;
    /** Factor de emisión de la red eléctrica (kg CO2/kWh). */
    gridKgCO2PerKWh: Param;
  };
  dieselBus: {
    /** Rendimiento del bus diésel de referencia (L/km). */
    litersPerKm: Param;
  };
  operatingDaysPerYear: Param;
}

/** Pesos de la fórmula de ranking (WEB-12). */
export interface RankingWeights {
  viability: number;
  impact: number;
  passengers: number;
  km: number;
  co2: number;
}
