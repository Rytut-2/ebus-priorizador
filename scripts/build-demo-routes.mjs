#!/usr/bin/env node
/**
 * Regenera la geometría y el perfil de elevación de las rutas de demo de Santa Marta.
 * Uso: node scripts/build-demo-routes.mjs
 *
 * - Geometría: OSRM público (router.project-osrm.org), datos © OpenStreetMap.
 * - Elevación: Open-Meteo Elevation API (Copernicus DEM GLO-90).
 * Escribe data/scenarios/santa-marta-demo.routes.geojson. El escenario de demo lo referencia.
 * NOTA: son trazados ILUSTRATIVOS entre puntos conocidos, no rutas oficiales del SETP.
 */
import { readFile, writeFile } from 'node:fs/promises';
import length from '@turf/length';
import along from '@turf/along';

const est = (value, unit, note) => ({ value, unit, source: 'TODO', status: 'estimacion', ...(note ? { note } : {}) });

/** Datos operativos de demo: TODOS son estimaciones ilustrativas, no datos del SETP. */
const ROUTES = [
  {
    id: 'sm-r1', name: 'R1 Centro – El Rodadero',
    waypoints: [[-74.209, 11.2426], [-74.227, 11.2075], [-74.209, 11.2426]],
    ops: { lapsPerDay: 14, serviceStart: '05:00', serviceEnd: '21:00', terminalDwellMin: 10,
      passengersPerDay: est(12000, 'pasajeros/día', 'Corredor turístico y laboral. Reemplazar con conteos o validaciones del operador.'),
      avgLoadFactor: est(0.6, 'fracción'), busId: 'yutong-e12',
      charger: { location: 'terminal', powerKW: est(150, 'kW', 'Cargador de oportunidad en terminal (ejemplo).') } },
  },
  {
    id: 'sm-r2', name: 'R2 Centro – Unimagdalena – Mamatoco',
    waypoints: [[-74.209, 11.2426], [-74.1865, 11.2235], [-74.17, 11.2365], [-74.209, 11.2426]],
    ops: { lapsPerDay: 9, serviceStart: '05:30', serviceEnd: '20:30', terminalDwellMin: 12,
      passengersPerDay: est(9000, 'pasajeros/día', 'Corredor estudiantil (Av. del Libertador). Reemplazar con datos del operador.'),
      avgLoadFactor: est(0.6, 'fracción'), busId: 'yutong-e12',
      charger: { location: 'depot', powerKW: est(150, 'kW', 'Cargador nocturno en patio (ejemplo).') } },
  },
  {
    id: 'sm-r3', name: 'R3 Centro – Taganga',
    waypoints: [[-74.209, 11.2426], [-74.1907, 11.2672], [-74.209, 11.2426]],
    ops: { lapsPerDay: 14, serviceStart: '05:00', serviceEnd: '21:00', terminalDwellMin: 8,
      passengersPerDay: est(5000, 'pasajeros/día', 'Ruta con pendiente fuerte. Reemplazar con datos del operador.'),
      avgLoadFactor: est(0.6, 'fracción'), busId: 'byd-k9m',
      charger: { location: 'depot', powerKW: est(80, 'kW', 'Cargador nocturno en patio (ejemplo).') } },
  },
];

async function osrm(waypoints) {
  const q = waypoints.map((p) => p.join(',')).join(';');
  const res = await fetch(`https://router.project-osrm.org/route/v1/driving/${q}?overview=full&geometries=geojson`);
  const d = await res.json();
  if (d.code !== 'Ok') throw new Error(`OSRM: ${d.code}`);
  return d.routes[0].geometry;
}

async function elevationProfile(line) {
  const km = length(line, { units: 'kilometers' });
  const n = 100;
  const pts = Array.from({ length: n }, (_, i) => along(line, (km * i) / (n - 1), { units: 'kilometers' }).geometry.coordinates);
  const lat = pts.map((p) => p[1].toFixed(5)).join(',');
  const lon = pts.map((p) => p[0].toFixed(5)).join(',');
  const res = await fetch(`https://api.open-meteo.com/v1/elevation?latitude=${lat}&longitude=${lon}`);
  const d = await res.json();
  const raw = d.elevation;
  // Media móvil de 5 puntos + histéresis de 5 m: el DEM de 90 m tiene ruido en
  // laderas y cortes de vía que inflaría el ascenso acumulado.
  const elev = raw.map((_, i) => {
    const w = raw.slice(Math.max(0, i - 2), i + 3);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
  let gain = 0, loss = 0, ref = elev[0];
  for (const h of elev) {
    if (h - ref >= 5) { gain += h - ref; ref = h; }
    else if (ref - h >= 5) { loss += ref - h; ref = h; }
  }
  return { km, profile: elev.map((h, i) => [Math.round(((km * i) / (n - 1)) * 1000) / 1000, Math.round(h * 10) / 10]), gain, loss };
}

const OUT = new URL('../data/scenarios/santa-marta-demo.routes.geojson', import.meta.url);
let previous = [];
try { previous = JSON.parse(await readFile(OUT, 'utf8')).features; } catch { /* primera vez */ }

const features = [];
for (const r of ROUTES) {
  let geometry;
  try {
    geometry = await osrm(r.waypoints);
  } catch (err) {
    // Si el servidor público de OSRM no responde, se reutiliza la geometría ya generada.
    geometry = previous.find((f) => f.properties.id === r.id)?.geometry;
    if (!geometry) throw err;
    console.warn(`OSRM no disponible (${err.message}); se reutiliza la geometría guardada de ${r.id}`);
  }
  const line = { type: 'Feature', geometry, properties: {} };
  const e = await elevationProfile(line);
  console.log(`${r.name}: ${e.km.toFixed(2)} km, +${e.gain.toFixed(0)} m / −${e.loss.toFixed(0)} m`);
  features.push({
    type: 'Feature',
    properties: {
      id: r.id,
      name: r.name,
      snapped: true,
      ...r.ops,
      elevation: { source: 'Open-Meteo Elevation API (Copernicus DEM GLO-90)', gainM: Math.round(e.gain), lossM: Math.round(e.loss), profile: e.profile },
    },
    geometry,
  });
}
await writeFile(OUT, JSON.stringify({ type: 'FeatureCollection', features }));
console.log('OK data/scenarios/santa-marta-demo.routes.geojson');
