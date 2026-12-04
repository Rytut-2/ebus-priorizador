/**
 * ENE-08 – Simulación del estado de carga (SoC) vuelta por vuelta.
 *
 * Supuestos de la simulación (se muestran en la interfaz):
 *  - El bus empieza la jornada con SoC = SoC_max (carga nocturna).
 *  - Las vueltas se reparten uniformemente en el horario de operación:
 *      ciclo = duración_servicio / vueltas;  conducción = ciclo − parada_terminal
 *  - Con cargador en terminal, en cada parada se recarga lo necesario para
 *    terminar el día con la reserva mínima (estrategia "cargar en cuanto haga
 *    falta"), limitado por el tiempo de parada menos el tiempo de conexión.
 *  - Con cargador en patio no hay recarga durante la jornada.
 *  - Durante la noche se comprueba que el cargador alcance a devolver el SoC_max.
 */
import { batteryWindow, type BatteryWindow } from './battery';
import { chargeFor, minutesToCharge, type ChargeParams } from './charging';
import { consumptionPerKm, type ConsumptionBreakdown } from './consumption';
import { values } from './defaults';
import type { BusModel, EnergyParams, RouteOps } from './types';

export type FeasibilityStatus = 'ok_no_charge' | 'ok_with_charge' | 'not_viable';
export type FailureReason = 'energy' | 'schedule' | 'overnight' | 'input';

export interface ChargeEvent {
  afterLap: number;
  /** Minuto del día en que empieza la carga. */
  startMin: number;
  minutes: number;
  energyKWh: number;
  socBefore: number;
  socAfter: number;
}

export interface SocPoint {
  /** Minuto del día. */
  t: number;
  /** SoC como fracción de la capacidad efectiva. */
  soc: number;
  lap: number;
  kind: 'start' | 'lap_end' | 'charge_end';
}

export interface SimulationResult {
  routeId: string;
  busId: string;
  status: FeasibilityStatus;
  failure?: FailureReason;
  /** Vuelta durante la cual el SoC cae bajo el mínimo (si aplica). */
  failedAtLap?: number;
  kmPerDay: number;
  consumption: ConsumptionBreakdown;
  energyPerLapKWh: number;
  /** Energía requerida en el día (en batería, kWh). */
  energyRequiredKWh: number;
  /** Energía disponible sin recargar (kWh). */
  energyAvailableKWh: number;
  /** disponible − requerida (kWh). Negativo ⇒ necesita recarga. */
  marginKWh: number;
  marginPct: number;
  needsRecharge: boolean;
  charges: ChargeEvent[];
  totalChargeMinutes: number;
  /** Minutos de parada en terminal utilizables para cargar en el día (0 si cargador en patio). */
  availableChargeMinutes: number;
  trace: SocPoint[];
  /** SoC final como fracción de capacidad efectiva. */
  finalSoc: number;
  /** SoC final como porcentaje de la capacidad nominal (para el texto). */
  finalSocNominalPct: number;
  battery: BatteryWindow;
  schedule: {
    startMin: number;
    endMin: number;
    cycleMin: number;
    driveMin: number;
    dwellMin: number;
    avgSpeedKmh: number;
  };
  overnight: { availableMin: number; neededMin: number; ok: boolean };
  /** Energía de red en el día (kWh), incluye pérdidas de carga. */
  gridEnergyKWh: number;
}

export function parseHHMM(s: string): number {
  const m = /^(\d{1,2}):(\d{2})$/.exec(s.trim());
  if (!m) throw new Error(`Hora inválida: "${s}" (use HH:MM)`);
  return Number(m[1]) * 60 + Number(m[2]);
}

export function fmtHHMM(min: number): string {
  const m = ((Math.round(min) % 1440) + 1440) % 1440;
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

export function simulateRoute(route: RouteOps, bus: BusModel, energyParams: EnergyParams): SimulationResult {
  const e = values(energyParams);

  const battery = batteryWindow({
    nominalKWh: bus.batteryKWh.value,
    socMin: e.socMin,
    socMax: e.socMax,
    degradationMargin: e.degradationMargin,
    endOfDayReserve: e.endOfDayReserve,
  });

  const consumption = consumptionPerKm({
    baseKWhPerKm: bus.baseConsumptionKWhPerKm.value,
    acFactor: e.acFactor,
    occupancySensitivity: e.occupancySensitivity,
    loadFactor: route.avgLoadFactor.value,
    curbMassKg: bus.curbMassKg.value,
    passengerCapacity: bus.passengerCapacity.value,
    passengerMassKg: e.passengerMassKg,
    lapLengthKm: route.lapLengthKm,
    elevationGainM: route.elevationGainM,
    elevationLossM: route.elevationLossM,
    drivetrainEfficiency: e.drivetrainEfficiency,
    regenEfficiency: e.regenEfficiency,
  });

  const laps = Math.max(0, Math.round(route.lapsPerDay));
  const kmPerDay = route.lapLengthKm * laps;
  const energyPerLapKWh = consumption.total * route.lapLengthKm;
  const energyRequiredKWh = energyPerLapKWh * laps;
  const marginKWh = battery.availableKWh - energyRequiredKWh;
  const needsRecharge = marginKWh < 0;

  // Horario
  const startMin = parseHHMM(route.serviceStart);
  let endMin = parseHHMM(route.serviceEnd);
  if (endMin <= startMin) endMin += 1440; // servicio que cruza medianoche
  const spanMin = endMin - startMin;
  const cycleMin = laps > 0 ? spanMin / laps : 0;
  const dwellMin = Math.max(0, route.terminalDwellMin);
  const driveMin = cycleMin - dwellMin;

  const chargeParams: ChargeParams = {
    chargerKW: route.charger.powerKW.value,
    busMaxKW: bus.maxChargePowerKW.value,
    efficiency: e.chargeEfficiency,
    taperStartSoc: e.taperStartSoc,
    taperPowerFraction: e.taperPowerFraction,
    capacityKWh: battery.effectiveKWh,
    socMax: battery.socMax,
  };

  const base = {
    routeId: route.id,
    busId: bus.id,
    kmPerDay,
    consumption,
    energyPerLapKWh,
    energyRequiredKWh,
    energyAvailableKWh: battery.availableKWh,
    marginKWh,
    marginPct: energyRequiredKWh > 0 ? marginKWh / energyRequiredKWh : 0,
    needsRecharge,
    battery,
    schedule: {
      startMin,
      endMin,
      cycleMin,
      driveMin,
      dwellMin,
      avgSpeedKmh: driveMin > 0 ? route.lapLengthKm / (driveMin / 60) : 0,
    },
    gridEnergyKWh: e.chargeEfficiency > 0 ? energyRequiredKWh / e.chargeEfficiency : 0,
  };

  const trace: SocPoint[] = [{ t: startMin, soc: battery.socMax, lap: 0, kind: 'start' }];
  const charges: ChargeEvent[] = [];
  const dsoc = battery.effectiveKWh > 0 ? energyPerLapKWh / battery.effectiveKWh : Infinity;

  const finish = (
    status: FeasibilityStatus,
    soc: number,
    extra: { failure?: FailureReason; failedAtLap?: number } = {},
  ): SimulationResult => {
    const overnightAvail = 1440 - spanMin;
    const neededMin = minutesToCharge(Math.max(soc, 0), battery.socMax, chargeParams);
    const overnight = { availableMin: overnightAvail, neededMin, ok: neededMin <= overnightAvail };
    let st = status;
    let ex = extra;
    if (st !== 'not_viable' && !overnight.ok) {
      st = 'not_viable';
      ex = { failure: 'overnight' };
    }
    return {
      ...base,
      status: st,
      ...ex,
      charges,
      totalChargeMinutes: charges.reduce((a, c) => a + c.minutes, 0),
      availableChargeMinutes: route.charger.location === 'terminal' ? Math.max(0, laps - 1) * Math.max(0, dwellMin - e.plugOverheadMin) : 0,
      trace,
      finalSoc: soc,
      finalSocNominalPct: (soc * battery.effectiveKWh) / battery.nominalKWh * 100,
      overnight,
    };
  };

  if (laps === 0 || route.lapLengthKm <= 0 || battery.effectiveKWh <= 0) {
    return finish('not_viable', battery.socMax, { failure: 'input' });
  }
  if (driveMin <= 0) {
    return finish('not_viable', battery.socMax, { failure: 'schedule' });
  }

  let soc = battery.socMax;
  const canChargeOnRoute = route.charger.location === 'terminal';
  const availChargeMin = Math.max(0, dwellMin - e.plugOverheadMin);

  for (let lap = 1; lap <= laps; lap++) {
    const lapStart = startMin + (lap - 1) * cycleMin;
    const lapEnd = lapStart + driveMin;
    soc -= dsoc;
    trace.push({ t: lapEnd, soc, lap, kind: 'lap_end' });
    if (soc < battery.socMin - 1e-9) {
      return finish('not_viable', soc, { failure: 'energy', failedAtLap: lap });
    }
    if (lap < laps && canChargeOnRoute && availChargeMin > 0) {
      const needed = battery.socEndMin + (laps - lap) * dsoc;
      if (soc < needed - 1e-9) {
        const cs = chargeFor(soc, availChargeMin, chargeParams, needed);
        if (cs.energyToBatteryKWh > 1e-6) {
          const startC = lapEnd + e.plugOverheadMin;
          charges.push({
            afterLap: lap,
            startMin: startC,
            minutes: cs.minutesUsed,
            energyKWh: cs.energyToBatteryKWh,
            socBefore: soc,
            socAfter: cs.socEnd,
          });
          soc = cs.socEnd;
          trace.push({ t: startC + cs.minutesUsed, soc, lap, kind: 'charge_end' });
        }
      }
    }
  }

  if (soc < battery.socEndMin - 1e-9) {
    return finish('not_viable', soc, { failure: 'energy' });
  }
  return finish(charges.length > 0 ? 'ok_with_charge' : 'ok_no_charge', soc);
}
