/**
 * WEB-11 – Explicación en lenguaje claro (español / inglés).
 * Texto generado a partir del resultado; no depende de la interfaz.
 */
import { fmtHHMM, type SimulationResult } from './simulate';
import type { SensitivityResult } from './sensitivity';

export type Lang = 'es' | 'en';

const r0 = (x: number) => Math.round(x).toLocaleString('es-CO');
const r1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('es-CO');
const en0 = (x: number) => Math.round(x).toLocaleString('en-US');
const en1 = (x: number) => (Math.round(x * 10) / 10).toLocaleString('en-US');
const r2 = (x: number) => x.toLocaleString('es-CO', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const en2 = (x: number) => x.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

export interface Explanation {
  summary: string;
  details: string[];
  warnings: string[];
}

export function explain(sim: SimulationResult, lang: Lang, sens?: SensitivityResult, chargerKW?: number): Explanation {
  const es = lang === 'es';
  const f0 = es ? r0 : en0;
  const f1 = es ? r1 : en1;
  const f2 = es ? r2 : en2;
  const laps = sim.trace.filter((p) => p.kind === 'lap_end').length;
  const reservePct = (sim.battery.socEndMin - sim.battery.socMin) * 100;
  const fin = f0(sim.finalSoc * 100);
  const details: string[] = [];
  const warnings: string[] = [];
  let summary = '';

  const energyLine = es
    ? `Energía del día: ${f0(sim.energyRequiredKWh)} kWh (${f1(sim.kmPerDay)} km × ${f2(sim.consumption.total)} kWh/km). Disponible sin recargar: ${f0(sim.energyAvailableKWh)} kWh.`
    : `Daily energy: ${f0(sim.energyRequiredKWh)} kWh (${f1(sim.kmPerDay)} km × ${f2(sim.consumption.total)} kWh/km). Available without recharging: ${f0(sim.energyAvailableKWh)} kWh.`;

  switch (sim.status) {
    case 'ok_no_charge':
      summary = es
        ? `Cubre la jornada con una sola carga y termina con ${fin} % de batería (reserva mínima ${f0(reservePct)} % sobre el piso).`
        : `Covers the full day on one charge and ends with ${fin} % battery (minimum reserve ${f0(reservePct)} % above the floor).`;
      break;
    case 'ok_with_charge': {
      const first = sim.charges[0];
      summary = es
        ? `Necesita recarga en terminal: ${sim.charges.length} parada(s), ${f0(sim.totalChargeMinutes)} min en total; la primera a las ${fmtHHMM(first.startMin)} (tras la vuelta ${first.afterLap}). Termina con ${fin} %.`
        : `Needs terminal charging: ${sim.charges.length} stop(s), ${f0(sim.totalChargeMinutes)} min in total; first at ${fmtHHMM(first.startMin)} (after lap ${first.afterLap}). Ends with ${fin} %.`;
      break;
    }
    case 'not_viable':
      if (sim.failure === 'schedule') {
        summary = es
          ? `Horario imposible: con ${laps || '—'} vueltas y ${f0(sim.schedule.dwellMin)} min de parada no queda tiempo para conducir cada vuelta.`
          : `Impossible schedule: with this number of laps and ${f0(sim.schedule.dwellMin)} min dwell there is no driving time left per lap.`;
      } else if (sim.failure === 'overnight') {
        summary = es
          ? `No es viable: la recarga nocturna necesita ${f1(sim.overnight.neededMin / 60)} h y solo hay ${f1(sim.overnight.availableMin / 60)} h fuera de servicio.`
          : `Not viable: overnight charging needs ${f1(sim.overnight.neededMin / 60)} h but only ${f1(sim.overnight.availableMin / 60)} h are available.`;
      } else if (sim.failure === 'input') {
        summary = es ? 'Faltan datos: revise longitud, vueltas y batería.' : 'Missing data: check length, laps and battery.';
      } else {
        const where = sim.failedAtLap
          ? es
            ? `la batería llega al mínimo durante la vuelta ${sim.failedAtLap}`
            : `the battery hits the floor during lap ${sim.failedAtLap}`
          : es
            ? `no se alcanza la reserva mínima al final del día`
            : `the minimum end-of-day reserve is not met`;
        summary = sim.charges.length
          ? es
            ? `No es viable ni con recargas en terminal: ${where}.`
            : `Not viable even with terminal charging: ${where}.`
          : es
            ? `No es viable con la carga disponible: ${where}.`
            : `Not viable with the available charging: ${where}.`;
      }
  }

  details.push(energyLine);
  details.push(
    es
      ? `Consumo: ${f2(sim.consumption.base)} base × ${f2(sim.consumption.acFactor)} A/C × ${f2(sim.consumption.occupancyFactor)} ocupación ${sim.consumption.slope >= 0 ? '+' : '−'} ${f2(Math.abs(sim.consumption.slope))} pendiente = ${f2(sim.consumption.total)} kWh/km.`
      : `Consumption: ${f2(sim.consumption.base)} base × ${f2(sim.consumption.acFactor)} A/C × ${f2(sim.consumption.occupancyFactor)} load ${sim.consumption.slope >= 0 ? '+' : '−'} ${f2(Math.abs(sim.consumption.slope))} grade = ${f2(sim.consumption.total)} kWh/km.`,
  );

  if (sens && !sens.alreadyViable) {
    const opts: string[] = [];
    if (sens.charger.feasible) {
      opts.push(
        es
          ? `${sens.charger.moveToTerminal ? 'poner un cargador en terminal de' : 'subir el cargador a'} ≥ ${f0(sens.charger.minPowerKW)} kW${chargerKW !== undefined && !sens.charger.moveToTerminal ? ` (hoy ${f0(chargerKW)} kW)` : ''}`
          : `${sens.charger.moveToTerminal ? 'install a terminal charger of' : 'raise charger power to'} ≥ ${f0(sens.charger.minPowerKW)} kW${chargerKW !== undefined && !sens.charger.moveToTerminal ? ` (now ${f0(chargerKW)} kW)` : ''}`,
      );
    }
    if (sens.battery.feasible) opts.push(es ? `batería de ≥ ${f0(sens.battery.minKWh)} kWh` : `battery of ≥ ${f0(sens.battery.minKWh)} kWh`);
    if (sens.laps.feasible) opts.push(es ? `reducir a ${sens.laps.maxLaps} vueltas/día` : `reduce to ${sens.laps.maxLaps} laps/day`);
    details.push(
      opts.length
        ? (es ? 'Para volverla viable (una opción basta): ' : 'To make it viable (any one is enough): ') + opts.join(es ? '; o ' : '; or ') + '.'
        : es
          ? 'Ningún cambio individual probado la vuelve viable.'
          : 'No single tested change makes it viable.',
    );
  }

  if (sim.schedule.avgSpeedKmh > 35)
    warnings.push(
      es
        ? `Velocidad comercial implícita de ${f0(sim.schedule.avgSpeedKmh)} km/h: revise vueltas u horario.`
        : `Implied commercial speed of ${f0(sim.schedule.avgSpeedKmh)} km/h: check laps or schedule.`,
    );
  if (sim.schedule.avgSpeedKmh > 0 && sim.schedule.avgSpeedKmh < 8)
    warnings.push(
      es
        ? `Velocidad comercial implícita muy baja (${f1(sim.schedule.avgSpeedKmh)} km/h): quizá caben más vueltas.`
        : `Very low implied commercial speed (${f1(sim.schedule.avgSpeedKmh)} km/h): more laps may fit.`,
    );

  return { summary, details, warnings };
}
