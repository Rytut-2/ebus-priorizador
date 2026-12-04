# eBus Priorizador

**WFEO 2027 – Desafío "Clean Mobility and Energy Transition"**

Si una ciudad solo puede comprar unos pocos buses eléctricos, ¿en qué rutas debería ponerlos primero?
Esta herramienta web compara rutas por **viabilidad técnica** (¿la batería alcanza para la jornada? ¿hace falta recargar y cuándo?) y por **impacto** (pasajeros, km de diésel reemplazados, CO₂ evitado). Luego explica el resultado en lenguaje claro.

## Instalación y uso (un solo comando)

Requisito: Node.js ≥ 20.

```bash
npm start
```

Este comando instala las dependencias, arranca el servidor de desarrollo y abre <http://localhost:5173>. Luego:

1. Pulse **▶ Abrir demo Santa Marta**. Se cargan 3 rutas y 2 modelos de bus. También puede abrir directamente <http://localhost:5173/?demo>.
2. Revise **Resultados por ruta**, **Ranking y matriz** y la pestaña **Supuestos**.
3. Dibuje una ruta nueva con la herramienta de línea del mapa. La longitud se calcula sola y la elevación se descarga automáticamente. **Ajustar a calles** la ajusta a la red vial con OSRM.

Otros comandos:

| Comando | Qué hace |
|---|---|
| `npm test` | Pruebas unitarias del motor (incluye el caso calculado a mano ENE-09) |
| `npm run typecheck` | Verificación de tipos del motor y de la interfaz |
| `npm run build` | Compilación estática en `apps/web/dist` |
| `node scripts/build-demo-routes.mjs` | Regenera la geometría y la elevación de las rutas de demo |

Variables opcionales (archivo `apps/web/.env`):

```
VITE_OSRM_URL=https://router.project-osrm.org      # o un OSRM propio
VITE_ELEVATION_URL=https://api.open-meteo.com/v1/elevation
VITE_ENGINE_API_URL=                                # si se define, el motor se llama por HTTP (ver ARCHITECTURE.md)
```

## Estructura

```
packages/engine/   Motor de cálculo puro en TypeScript, sin interfaz (ARQ-01) + pruebas (ARQ-02)
apps/web/          Interfaz React + Leaflet/OpenStreetMap
data/cities/       Configuración por ciudad: clima, tarifas, factores de emisión (ARQ-06)
data/catalog/      Catálogo de buses en JSON (ARQ-03)
data/scenarios/    Escenario de demo: rutas en GeoJSON (ARQ-03, WEB-17)
docs/              Matriz de cumplimiento
```

## Modelo, en una página

| Paso | Fórmula |
|---|---|
| Consumo (ENE-01..04) | `kWh/km = base × f_AC × (1 + s·ocupación) + (m·g·Δh⁺/η − m·g·Δh⁻·η_regen) / 3,6e6 / L` |
| Batería (ENE-05/06) | `disponible = nominal × (1 − degradación) × (SoC_max − SoC_min) − reserva` |
| Carga (ENE-07) | `P = min(P_cargador, P_bus) × η`, con potencia × 0,5 por encima del 80 % (configurable) |
| Simulación (ENE-08) | SoC vuelta por vuelta; en cada parada en terminal se recarga lo necesario para terminar con la reserva |
| Impacto (WEB-14/15) | `CO₂ diésel = km × L/km × FE × PCI × densidad`; `CO₂ eléctrico = kWh_red × FE_red` |
| Ranking (WEB-12) | `P = w_V·V + w_I·I` (fórmula completa visible en la interfaz) |
| Sensibilidad (WEB-16) | Búsqueda binaria del cambio mínimo en potencia de cargador, batería o vueltas |

## Reglas de datos

- Cada parámetro tiene **valor, unidad, fuente y estado**:
  - `verificado`: tiene un enlace a una fuente pública.
  - `supuesto`: convención de modelado.
  - `estimacion`: se muestra como **"ESTIMACIÓN – reemplazar"**, con fuente `TODO`.
- **Valores verificados** (con enlace):
  - BYD K9M: batería de 324 kWh y carga de 80 kW (ficha HVIP); consumo de 1,99 kWh/mi (prueba Altoona).
  - Yutong E12: batería de 422,87 kWh y 61 plazas (página oficial).
  - Factor de emisión del diésel (74 100 kg CO₂/TJ) y PCI de 43,0 MJ/kg (IPCC 2006).
- **Siguen como estimación:**
  - Precio del diésel, tarifa eléctrica y factor de la red colombiana.
  - Rendimiento del bus diésel, masa de los buses, potencia de carga del Yutong.
  - Pasajeros, vueltas y cargadores de la demo.
- Las rutas de demo son **trazados ilustrativos** sobre calles reales de Santa Marta. No son rutas oficiales del SETP.

## Replicar en otra ciudad (ARQ-06)

1. Copie `data/cities/santa-marta.json` como `data/cities/<ciudad>.json` y cambie el clima (factor A/C), las tarifas, los factores de emisión y el centro del mapa.
2. Cree un manifiesto en `data/scenarios/` y un GeoJSON de rutas. También puede dibujar las rutas en la interfaz y usar **Guardar escenario**.
3. No hace falta tocar código.

## Licencia

[Apache-2.0](LICENSE). Mapa © colaboradores de OpenStreetMap (ODbL). Rutas: OSRM. Elevación: Open-Meteo / Copernicus DEM.
