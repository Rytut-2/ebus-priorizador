# Matriz de cumplimiento

Estado al 2026-12-04. Pruebas: `npm test` → 31/31 aprobadas.

| ID | Requisito | Estado | Dónde |
|---|---|---|---|
| WEB-01/02/04 | Mapa OSM; dibujar o cargar rutas; longitud automática | Cumplido | `apps/web/src/map/MapView.tsx` (Leaflet + Geoman), carga en `apps/web/src/scenario.ts` (`parseUpload`), longitud en `packages/engine/src/geo.ts` (`lineLengthKm`) |
| WEB-03 | Ajuste a calles (deseable) | Cumplido | `apps/web/src/services/geoServices.ts` (`snapToStreets`, OSRM `/route` con los vértices como waypoints, máx. 25). Depende del servidor público o de `VITE_OSRM_URL`. |
| WEB-05 | Perfil de elevación (deseable) | Cumplido | `geoServices.ts` (`fetchElevation`, Open-Meteo / Copernicus DEM), gráfica en `apps/web/src/charts/Charts.tsx` (`ElevationChart`). El motor usa ascenso y descenso acumulados. |
| WEB-06 | Vueltas, horario, parada en terminal | Cumplido | `apps/web/src/panels/RoutesPanel.tsx`; tipos en `packages/engine/src/types.ts` (`RouteOps`) |
| WEB-07/08 | Catálogo ≥ 2 modelos + bus personalizado | Cumplido | `data/catalog/buses.json` (BYD K9M, Yutong E12), `apps/web/src/panels/BusesPanel.tsx` |
| WEB-09 | Cargador: potencia y ubicación terminal/patio | Cumplido | `RoutesPanel.tsx`, `types.ts` (`Charger`), lógica en `simulate.ts` |
| DAT-06 | Pasajeros por día (dato o estimación etiquetada) | Cumplido | `RouteOps.passengersPerDay` como `Param` con estado; demo marcada `estimacion` |
| ENE-01..04 | base × A/C × ocupación + pendiente | Cumplido | `packages/engine/src/consumption.ts` |
| ENE-05/06 | Ventana 10–90 %, degradación, reserva | Cumplido | `packages/engine/src/battery.ts`, valores por defecto en `defaults.ts` |
| ENE-07 | Potencia, eficiencia, carga lenta > 80 % | Cumplido | `packages/engine/src/charging.ts` (integración analítica por tramos) |
| ENE-08 | SoC vuelta a vuelta con recargas en terminal | Cumplido | `packages/engine/src/simulate.ts`, gráfica `SocChart` |
| ENE-09 | Caso a mano 25 km × 8, 1,2 kWh/km, +20 %, 350 kWh × 80 % ⇒ recarga | Cumplido | `packages/engine/test/hand-case.test.ts` (288 kWh > 280 kWh ⇒ `needsRecharge = true`) |
| Parámetros | Valor por defecto, unidad y fuente | Cumplido | `Param` en `types.ts`; `defaults.ts`; `data/**/*.json`; validado en `test/demo.test.ts` |
| WEB-10/11 | km/día, energía requerida vs. disponible, margen, recarga y cuándo, texto | Cumplido | `apps/web/src/panels/ResultsPanel.tsx`, `packages/engine/src/explain.ts` |
| WEB-14/15 | km diésel/día, CO₂/año, costo/km | Cumplido | `packages/engine/src/impact.ts`. Los precios siguen como "ESTIMACIÓN – reemplazar". |
| WEB-12 | Ranking con fórmula visible | Cumplido | `packages/engine/src/ranking.ts`, `apps/web/src/panels/RankingPanel.tsx` |
| WEB-13 | Matriz 2×2 facilidad vs. impacto | Cumplido | `Charts.tsx` (`MatrixChart`), `ranking.ts` (`quadrantOf`) |
| WEB-16 | Sensibilidad: cambio mínimo que vuelve viable | Cumplido | `packages/engine/src/sensitivity.ts` (cargador, batería, vueltas) |
| WEB-17 | Demo Santa Marta (3 rutas, 2 buses) en un clic | Cumplido | Botón "Abrir demo" o `/?demo`; `data/scenarios/santa-marta-demo.*`, `scripts/build-demo-routes.mjs` |
| WEB-18 | Guardar/cargar JSON/GeoJSON (deseable) | Cumplido | `scenario.ts` (`serializeScenario`, `routesToGeoJSON`, `parseUpload` con validación zod) |
| WEB-19 | Español e inglés (deseable) | Cumplido | `apps/web/src/i18n/index.ts`, `explain.ts`. Las notas y fuentes de los datos están solo en español. |
| ARQ-01 | Motor puro separado de la interfaz | Cumplido | `packages/engine` (sin dependencias); puerta única `apps/web/src/engineClient.ts` |
| ARQ-02 | Pruebas unitarias del motor | Cumplido | `packages/engine/test/*.test.ts` (31 pruebas) |
| ARQ-03 | Rutas GeoJSON, catálogo JSON | Cumplido | `data/scenarios/*.routes.geojson`, `data/catalog/buses.json` |
| ARQ-04/05 | README con un comando + licencia open source | Cumplido | `README.md` (`npm start`), `LICENSE` (Apache-2.0), `NOTICE` |
| ARQ-06 | Configuración por ciudad | Cumplido | `data/cities/santa-marta.json` (`CityConfig`) |
| ARQ-07 | ARCHITECTURE.md con diagrama y escalamiento | Cumplido | `ARCHITECTURE.md` |
| Datos | No inventar cifras; mostrar supuestos | Cumplido | Estados `verificado / supuesto / estimacion`; panel **Supuestos** (`AssumptionsPanel.tsx`) |
