/**
 * WEB-01/02/04 – Mapa OpenStreetMap donde el usuario dibuja, edita o borra rutas.
 * La longitud la calcula el motor a partir de la geometría (no se teclea).
 */
import { useEffect, useRef } from 'react';
import L from 'leaflet';
import '@geoman-io/leaflet-geoman-free';
import 'leaflet/dist/leaflet.css';
import '@geoman-io/leaflet-geoman-free/dist/leaflet-geoman.css';
import type { FeasibilityStatus, LngLat, RouteCollection } from '@ebus/engine';
import { useI18n } from '../i18n';

export const STATUS_COLOR: Record<FeasibilityStatus | 'none', string> = {
  ok_no_charge: '#0e7c66',
  ok_with_charge: '#c77d00',
  not_viable: '#c0392b',
  none: '#5b6b7a',
};

interface Props {
  routes: RouteCollection;
  status: Record<string, FeasibilityStatus>;
  selectedId: string | null;
  center: [number, number];
  zoom: number;
  fitKey: string;
  onSelect: (id: string) => void;
  onCreate: (coords: LngLat[]) => void;
  onEdit: (id: string, coords: LngLat[]) => void;
  onRemove: (id: string) => void;
}

type RouteLayer = L.Polyline & { _routeId?: string; _sig?: string };

const toLatLngs = (c: LngLat[]) => c.map(([lng, lat]) => L.latLng(lat, lng));
const fromLatLngs = (ll: L.LatLng[]): LngLat[] => ll.map((p) => [p.lng, p.lat]);

export function MapView(props: Props) {
  const { t, lang } = useI18n();
  const elRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const layersRef = useRef(new Map<string, RouteLayer>());
  const cb = useRef(props);
  cb.current = props;

  // Inicialización única del mapa.
  useEffect(() => {
    if (!elRef.current || mapRef.current) return;
    const map = L.map(elRef.current, { center: props.center, zoom: props.zoom });
    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>',
    }).addTo(map);
    map.pm.addControls({
      position: 'topleft',
      drawMarker: false,
      drawCircleMarker: false,
      drawPolygon: false,
      drawRectangle: false,
      drawCircle: false,
      drawText: false,
      cutPolygon: false,
      rotateMode: false,
      dragMode: false,
      drawPolyline: true,
      editMode: true,
      removalMode: true,
    });
    map.on('pm:create', (e: any) => {
      const layer = e.layer as L.Polyline;
      const coords = fromLatLngs(layer.getLatLngs() as L.LatLng[]);
      map.removeLayer(layer); // la capa definitiva la crea el estado de React
      if (coords.length >= 2) cb.current.onCreate(coords);
    });
    map.on('pm:remove', (e: any) => {
      const id = (e.layer as RouteLayer)._routeId;
      if (id) {
        layersRef.current.delete(id);
        cb.current.onRemove(id);
      }
    });
    mapRef.current = map;
    return () => {
      map.remove();
      mapRef.current = null;
      layersRef.current.clear();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Idioma de la barra de herramientas de dibujo.
  useEffect(() => {
    mapRef.current?.pm.setLang(lang === 'es' ? 'es' : 'en');
  }, [lang]);

  // Sincroniza capas con el estado (sin recrear las que no cambiaron, para no romper la edición).
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const seen = new Set<string>();
    for (const f of props.routes.features) {
      const id = f.properties.id;
      seen.add(id);
      const sig = JSON.stringify(f.geometry.coordinates);
      const color = STATUS_COLOR[props.status[id] ?? 'none'];
      const selected = id === props.selectedId;
      let layer = layersRef.current.get(id);
      if (!layer) {
        layer = L.polyline(toLatLngs(f.geometry.coordinates)) as RouteLayer;
        layer._routeId = id;
        layer._sig = sig;
        layer.on('click', () => cb.current.onSelect(id));
        layer.on('pm:edit', () => {
          const c = fromLatLngs(layer!.getLatLngs() as L.LatLng[]);
          layer!._sig = JSON.stringify(c);
          cb.current.onEdit(id, c);
        });
        layer.addTo(map);
        layersRef.current.set(id, layer);
      } else if (layer._sig !== sig) {
        layer.setLatLngs(toLatLngs(f.geometry.coordinates));
        layer._sig = sig;
      }
      layer.setStyle({ color, weight: selected ? 7 : 4, opacity: selected ? 0.95 : 0.75 });
      layer.bindTooltip(f.properties.name, { sticky: true });
      if (selected) layer.bringToFront();
    }
    for (const [id, layer] of layersRef.current) {
      if (!seen.has(id)) {
        map.removeLayer(layer);
        layersRef.current.delete(id);
      }
    }
  }, [props.routes, props.status, props.selectedId]);

  // Encuadre al cargar un escenario nuevo.
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    const layers = [...layersRef.current.values()];
    if (layers.length) map.fitBounds(L.featureGroup(layers).getBounds(), { padding: [30, 30] });
    else map.setView(props.center, props.zoom);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [props.fitKey]);

  return (
    <div className="map-wrap">
      <div ref={elRef} className="map" aria-label="map" />
      <div className="map-legend">
        <span><i style={{ background: STATUS_COLOR.ok_no_charge }} />{t.status_ok_no_charge}</span>
        <span><i style={{ background: STATUS_COLOR.ok_with_charge }} />{t.status_ok_with_charge}</span>
        <span><i style={{ background: STATUS_COLOR.not_viable }} />{t.status_not_viable}</span>
      </div>
    </div>
  );
}
