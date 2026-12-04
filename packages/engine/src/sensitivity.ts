/**
 * WEB-16 – Análisis de sensibilidad: el cambio mínimo que vuelve viable una ruta.
 *
 * Se prueban tres palancas, una a la vez, dejando lo demás igual:
 *  1. Potencia del cargador (si el cargador está en patio, se prueba moverlo a terminal).
 *     La potencia útil está limitada por la potencia máxima de carga del bus.
 *  2. Capacidad de batería (búsqueda binaria hasta 1 500 kWh).
 *  3. Vueltas por día (se reduce hasta encontrar la mayor cantidad viable).
 */
import { simulateRoute } from './simulate';
import type { BusModel, EnergyParams, RouteOps } from './types';

export interface SensitivityResult {
  routeId: string;
  alreadyViable: boolean;
  charger:
    | { feasible: true; minPowerKW: number; moveToTerminal: boolean }
    | { feasible: false; limitKW: number; moveToTerminal: boolean };
  battery: { feasible: true; minKWh: number } | { feasible: false; testedUpToKWh: number };
  laps: { feasible: true; maxLaps: number } | { feasible: false };
}

const MAX_BATTERY_KWH = 1500;

function viable(route: RouteOps, bus: BusModel, e: EnergyParams): boolean {
  return simulateRoute(route, bus, e).status !== 'not_viable';
}

function withPower(route: RouteOps, kw: number, loc = route.charger.location): RouteOps {
  return { ...route, charger: { location: loc, powerKW: { ...route.charger.powerKW, value: kw } } };
}

/** Menor x en [lo, hi] con pred(x) verdadero, suponiendo monotonía. Precisión `step`. */
function bisect(lo: number, hi: number, step: number, pred: (x: number) => boolean): number | null {
  if (!pred(hi)) return null;
  while (hi - lo > step) {
    const mid = (lo + hi) / 2;
    if (pred(mid)) hi = mid;
    else lo = mid;
  }
  return Math.ceil(hi / step) * step;
}

export function sensitivity(route: RouteOps, bus: BusModel, e: EnergyParams): SensitivityResult {
  const alreadyViable = viable(route, bus, e);

  // 1. Cargador
  const busMax = bus.maxChargePowerKW.value;
  const moveToTerminal = route.charger.location === 'depot';
  const minKW = bisect(0, busMax, 5, (kw) => viable(withPower(route, kw, 'terminal'), bus, e));
  const charger: SensitivityResult['charger'] =
    minKW === null
      ? { feasible: false, limitKW: busMax, moveToTerminal }
      : { feasible: true, minPowerKW: minKW, moveToTerminal };

  // 2. Batería (con el cargador actual)
  const cur = bus.batteryKWh.value;
  const withBattery = (kwh: number): BusModel => ({ ...bus, batteryKWh: { ...bus.batteryKWh, value: kwh } });
  const minKWh = bisect(cur, Math.max(cur, MAX_BATTERY_KWH), 5, (k) => viable(route, withBattery(k), e));
  const battery: SensitivityResult['battery'] =
    minKWh === null ? { feasible: false, testedUpToKWh: MAX_BATTERY_KWH } : { feasible: true, minKWh };

  // 3. Vueltas
  let maxLaps = 0;
  for (let n = Math.round(route.lapsPerDay); n >= 1; n--) {
    if (viable({ ...route, lapsPerDay: n }, bus, e)) {
      maxLaps = n;
      break;
    }
  }
  const laps: SensitivityResult['laps'] = maxLaps > 0 ? { feasible: true, maxLaps } : { feasible: false };

  return { routeId: route.id, alreadyViable, charger, battery, laps };
}
