# Arquitectura

## Hoy: prototipo local (un comando, sin servidor)

```mermaid
flowchart LR
  subgraph Navegador
    UI["apps/web<br/>React + Leaflet/Geoman<br/>(paneles, gráficas, i18n)"]
    EC["EngineClient<br/>(adaptador)"]
    ENG["@ebus/engine<br/>motor puro TS<br/>consumo · batería · carga ·<br/>simulación · impacto · ranking ·<br/>sensibilidad · explicación"]
    UI -->|AnalysisInput JSON| EC --> ENG
    ENG -->|AnalysisOutput JSON| UI
  end
  DATA[("data/<br/>cities/*.json<br/>catalog/buses.json<br/>scenarios/*.geojson")] -->|import en build| UI
  UI -. opcional .-> OSRM["OSRM<br/>ajuste a calles"]
  UI -. opcional .-> ELEV["Open-Meteo<br/>elevación DEM"]
  UI -. teselas .-> OSM["OpenStreetMap"]
```

**Decisiones clave**

| Decisión | Por qué |
|---|---|
| Motor puro en TypeScript, sin DOM ni red (ARQ-01) | El mismo código corre en el navegador, en las pruebas y en un servidor Node futuro. No hay que reescribir la lógica. |
| Entrada y salida del motor 100 % JSON (`AnalysisInput` → `AnalysisOutput`) | Es ya el contrato de una futura API `POST /api/analyze`. |
| `EngineClient` como única puerta de la interfaz al motor | Cambiar de local a HTTP es definir `VITE_ENGINE_API_URL`; los componentes no cambian (`HttpEngineClient` ya existe). |
| `Param {value, unit, source, status}` en todos los datos | Trazabilidad de supuestos exigida por el jurado. Las mismas columnas sirven en una base de datos. |
| Rutas GeoJSON y catálogo JSON (ARQ-03) | Formatos abiertos que entienden QGIS, PostGIS y geojson.io. |
| Configuración por ciudad en archivos (ARQ-06) | Replicar en otra ciudad = agregar un JSON. |
| Servicios externos opcionales con respaldo | Si OSRM o Open-Meteo fallan, se informa y se sigue (ruta sin ajustar, pendiente 0). Las URL son configurables para usar instancias propias. |

### Flujo de cálculo del motor

```mermaid
flowchart TD
  R[RouteOps + BusModel + EnergyParams + CityConfig] --> C[consumptionPerKm<br/>ENE-01..04]
  R --> B[batteryWindow<br/>ENE-05/06]
  C --> S[simulateRoute<br/>ENE-08]
  B --> S
  CH[chargeFor / minutesToCharge<br/>ENE-07] --> S
  S --> I[computeImpact<br/>WEB-14/15]
  S --> X[explain<br/>WEB-11]
  S --> SE[sensitivity<br/>WEB-16]
  I --> RK[rankRoutes + quadrantOf<br/>WEB-12/13]
  S --> RK
```

## Ruta de escalamiento (sin reescribir)

```mermaid
flowchart LR
  subgraph Cliente
    WEB[apps/web]
  end
  subgraph Servidor["apps/api (Node · Fastify)"]
    API["/api/analyze<br/>/api/scenarios<br/>/api/cities<br/>/api/gtfs/import"]
    ENG2["@ebus/engine<br/>(el mismo paquete)"]
    JOBS["Worker de colas<br/>(BullMQ)<br/>GTFS, sensibilidad masiva"]
    API --> ENG2
    JOBS --> ENG2
  end
  DB[("PostgreSQL + PostGIS<br/>cities · bus_models · params<br/>scenarios · routes(geom) · results")]
  AUTH["Auth (OIDC)<br/>organizaciones · roles"]
  OSRMS["OSRM propio<br/>(extracto OSM del país)"]
  GTFS["Feeds GTFS<br/>del operador"]
  WEB -->|HttpEngineClient| API
  API --> DB
  JOBS --> DB
  API --> AUTH
  JOBS --> OSRMS
  GTFS --> JOBS
```

| Fase | Qué se agrega | Qué se reutiliza |
|---|---|---|
| **1. Servidor** | `apps/api` con Fastify: `POST /api/analyze` llama a `analyzeScenario()`. Los esquemas zod de `apps/web/src/scenario.ts` pasan a un paquete `@ebus/schema` compartido. | Motor intacto. La interfaz cambia solo `VITE_ENGINE_API_URL`. |
| **2. Base de datos** | PostgreSQL + PostGIS. Tablas `cities`, `bus_models`, `params` (value, unit, source, status), `scenarios`, `routes` (geometry LineString 4326), `analysis_results` (JSONB). | El JSON de escenario actual se mapea 1:1. Las rutas GeoJSON entran con `ST_GeomFromGeoJSON`. |
| **3. Importación GTFS** | Worker que lee `shapes.txt` (geometría), `trips.txt` + `stop_times.txt` (vueltas por día, horario, tiempo en terminal) y frecuencias. Los convierte en `RouteFeature` con `featureToRouteOps`. Si hay datos de validación, alimentan `passengersPerDay` con estado `verificado`. | `RouteOps` ya modela lo que GTFS entrega. La elevación usa el mismo servicio. |
| **4. Varias ciudades** | Selector de ciudad. `cities` en base de datos, OSRM y DEM propios por país. Factores de emisión de red por país y año. | `CityConfig` ya separa clima, tarifas y emisiones (ARQ-06). |
| **5. Usuarios** | OIDC (Keycloak o Auth0), organizaciones, roles (analista, revisor), escenarios privados o compartidos, historial de versiones y auditoría de quién cambió cada supuesto. | `Param.source` y `status` se vuelven auditables por fila. |
| **6. Escala de cómputo** | Sensibilidad masiva (flota completa, cientos de rutas) en workers. El motor es CPU puro y sin estado, así que escala horizontalmente. Optimización de asignación de N buses entre M rutas. | `simulateRoute` es determinista y barato (~µs por ruta). |

## Límites conocidos del prototipo

- Una vuelta se modela con consumo medio. No hay perfil de velocidad ni paradas intermedias.
- La pendiente usa ascenso y descenso acumulados por vuelta (DEM 90 m suavizado), no la distribución a lo largo del recorrido. Si la peor subida cae justo con el SoC más bajo, el modelo no la ve.
- La estrategia de carga es "cargar en cuanto haga falta". No optimiza horario tarifario ni potencia contratada.
- La búsqueda binaria de batería supone monotonía. Con baterías muy grandes, la recarga nocturna podría no alcanzar; ese caso se reporta como no viable por recarga nocturna.
- El costo por km solo incluye energía. Mantenimiento, capital (CAPEX) y costo total de propiedad (TCO) son trabajo futuro.
