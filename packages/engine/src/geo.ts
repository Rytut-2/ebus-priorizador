/**
 * Utilidades geográficas puras (sin dependencias): longitud de una línea y
 * conversión de un Feature GeoJSON de ruta a RouteOps. ARQ-03 / WEB-04.
 */
import type { RouteOps } from './types';

export type LngLat = [number, number] | [number, number, number];

export interface RouteFeatureProps extends Omit<RouteOps, 'lapLengthKm' | 'elevationGainM' | 'elevationLossM'> {
  snapped?: boolean;
  elevation?: { source: string; gainM: number; lossM: number; profile?: [number, number][] };
}

export interface RouteFeature {
  type: 'Feature';
  properties: RouteFeatureProps;
  geometry: { type: 'LineString'; coordinates: LngLat[] };
}

export interface RouteCollection {
  type: 'FeatureCollection';
  features: RouteFeature[];
}

const R_EARTH_KM = 6371.0088;

export function haversineKm(a: LngLat, b: LngLat): number {
  const toRad = (d: number) => (d * Math.PI) / 180;
  const dLat = toRad(b[1] - a[1]);
  const dLon = toRad(b[0] - a[0]);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a[1])) * Math.cos(toRad(b[1])) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH_KM * Math.asin(Math.sqrt(h));
}

export function lineLengthKm(coords: LngLat[]): number {
  let d = 0;
  for (let i = 1; i < coords.length; i++) d += haversineKm(coords[i - 1], coords[i]);
  return d;
}

export function featureToRouteOps(f: RouteFeature): RouteOps {
  const { snapped, elevation, ...ops } = f.properties;
  void snapped;
  return {
    ...ops,
    lapLengthKm: lineLengthKm(f.geometry.coordinates),
    elevationGainM: elevation?.gainM ?? 0,
    elevationLossM: elevation?.lossM ?? 0,
  };
}
