/**
 * Servicios abiertos opcionales. Si fallan, la herramienta sigue funcionando
 * (sin ajuste a calles / con ruta plana) y se informa al usuario.
 *  - WEB-03: OSRM (servidor público por defecto, configurable con VITE_OSRM_URL).
 *  - WEB-05: Open-Meteo Elevation API (Copernicus DEM GLO-90), configurable con VITE_ELEVATION_URL.
 */
import along from '@turf/along';
import length from '@turf/length';
import type { LngLat } from '@ebus/engine';

const OSRM_URL = (import.meta.env.VITE_OSRM_URL as string | undefined) ?? 'https://router.project-osrm.org';
const ELEV_URL = (import.meta.env.VITE_ELEVATION_URL as string | undefined) ?? 'https://api.open-meteo.com/v1/elevation';
const TIMEOUT_MS = 12000;

async function getJson(url: string): Promise<any> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(url, { signal: ctrl.signal });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return await res.json();
  } finally {
    clearTimeout(timer);
  }
}

/** Reduce a ≤ n puntos conservando extremos (OSRM público acepta pocos waypoints). */
function subsample(coords: LngLat[], n: number): LngLat[] {
  if (coords.length <= n) return coords;
  const out: LngLat[] = [];
  for (let i = 0; i < n; i++) out.push(coords[Math.round((i * (coords.length - 1)) / (n - 1))]);
  return out;
}

/** WEB-03: ajusta el trazado a la red vial siguiendo los vértices dibujados como waypoints. */
export async function snapToStreets(coords: LngLat[]): Promise<LngLat[]> {
  const wps = subsample(coords, 25)
    .map((c) => `${c[0].toFixed(6)},${c[1].toFixed(6)}`)
    .join(';');
  const d = await getJson(`${OSRM_URL}/route/v1/driving/${wps}?overview=full&geometries=geojson`);
  if (d.code !== 'Ok' || !d.routes?.[0]) throw new Error(`OSRM: ${d.code ?? 'sin ruta'}`);
  return d.routes[0].geometry.coordinates;
}

export interface ElevationResult {
  source: string;
  gainM: number;
  lossM: number;
  profile: [number, number][];
}

/** WEB-05: perfil de elevación (100 muestras), suavizado con media móvil de 5 puntos e histéresis de 5 m. */
export async function fetchElevation(coords: LngLat[]): Promise<ElevationResult> {
  const line = { type: 'Feature' as const, properties: {}, geometry: { type: 'LineString' as const, coordinates: coords as number[][] } };
  const km = length(line, { units: 'kilometers' });
  const n = 100;
  const pts = Array.from({ length: n }, (_, i) => along(line, (km * i) / (n - 1), { units: 'kilometers' }).geometry.coordinates);
  const lat = pts.map((p) => p[1].toFixed(5)).join(',');
  const lon = pts.map((p) => p[0].toFixed(5)).join(',');
  const d = await getJson(`${ELEV_URL}?latitude=${lat}&longitude=${lon}`);
  const raw: number[] = d.elevation;
  if (!Array.isArray(raw) || raw.length !== n) throw new Error('Respuesta de elevación inválida');
  const elev = raw.map((_, i) => {
    const w = raw.slice(Math.max(0, i - 2), i + 3);
    return w.reduce((a, b) => a + b, 0) / w.length;
  });
  let gain = 0;
  let loss = 0;
  let ref = elev[0];
  for (const h of elev) {
    if (h - ref >= 5) {
      gain += h - ref;
      ref = h;
    } else if (ref - h >= 5) {
      loss += ref - h;
      ref = h;
    }
  }
  return {
    source: 'Open-Meteo Elevation API (Copernicus DEM GLO-90)',
    gainM: Math.round(gain),
    lossM: Math.round(loss),
    profile: elev.map((h, i) => [Math.round(((km * i) / (n - 1)) * 1000) / 1000, Math.round(h * 10) / 10]),
  };
}
