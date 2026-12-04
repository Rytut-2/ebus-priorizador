import { useEffect, useMemo, useRef, useState } from 'react';
import type { AnalysisOutput, FeasibilityStatus, Lang, LngLat, RouteFeatureProps } from '@ebus/engine';
import { dictionaries, LangContext } from './i18n';
import { engine, toAnalysisInput } from './engineClient';
import { defaultRouteProps, demoScenario, download, emptyScenario, parseUpload, routesToGeoJSON, serializeScenario, type Scenario } from './scenario';
import { fetchElevation, snapToStreets } from './services/geoServices';
import { MapView } from './map/MapView';
import { RoutesPanel } from './panels/RoutesPanel';
import { BusesPanel } from './panels/BusesPanel';
import { ParamsPanel } from './panels/ParamsPanel';
import { AssumptionsPanel } from './panels/AssumptionsPanel';
import { ResultsPanel } from './panels/ResultsPanel';
import { RankingPanel } from './panels/RankingPanel';

type LeftTab = 'routes' | 'buses' | 'params' | 'assumptions';
type RightTab = 'results' | 'ranking';

export default function App() {
  const [lang, setLang] = useState<Lang>(() => (new URLSearchParams(location.search).get('lang') === 'en' ? 'en' : 'es'));
  const t = dictionaries[lang];
  const [scenario, setScenario] = useState<Scenario>(() => (new URLSearchParams(location.search).has('demo') ? demoScenario() : emptyScenario()));
  const [fitKey, setFitKey] = useState('init');
  const [selectedId, setSelectedId] = useState<string | null>(() => scenario.routes.features[0]?.properties.id ?? null);
  const [leftTab, setLeftTab] = useState<LeftTab>('routes');
  const [rightTab, setRightTab] = useState<RightTab>('results');
  const [analysis, setAnalysis] = useState<AnalysisOutput | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // Recalcula con el motor cada vez que cambia el escenario o el idioma.
  useEffect(() => {
    let alive = true;
    engine
      .analyze(toAnalysisInput(scenario, lang))
      .then((a) => alive && (setAnalysis(a), setError(null)))
      .catch((e) => alive && setError(String(e?.message ?? e)));
    return () => {
      alive = false;
    };
  }, [scenario, lang]);

  const status = useMemo(() => {
    const m: Record<string, FeasibilityStatus> = {};
    analysis?.routes.forEach((r) => (m[r.route.id] = r.sim.status));
    return m;
  }, [analysis]);

  const openScenario = (s: Scenario) => {
    setScenario(s);
    setSelectedId(s.routes.features[0]?.properties.id ?? null);
    setFitKey(String(Date.now()));
  };

  const updateRoute = (id: string, patch: Partial<RouteFeatureProps>, coords?: LngLat[]) =>
    setScenario((s) => ({
      ...s,
      routes: {
        ...s.routes,
        features: s.routes.features.map((f) =>
          f.properties.id === id
            ? { ...f, properties: { ...f.properties, ...patch }, geometry: coords ? { type: 'LineString', coordinates: coords } : f.geometry }
            : f,
        ),
      },
    }));

  const getCoords = (id: string) => scenario.routes.features.find((f) => f.properties.id === id)!.geometry.coordinates;

  const addElevation = async (id: string, coords: LngLat[]) => {
    const e = await fetchElevation(coords);
    updateRoute(id, { elevation: e });
  };

  const onCreate = (coords: LngLat[]) => {
    const props = defaultRouteProps(`${t.route} ${scenario.routes.features.length + 1}`, scenario.buses[0].id);
    setScenario((s) => ({ ...s, routes: { ...s.routes, features: [...s.routes.features, { type: 'Feature', properties: props, geometry: { type: 'LineString', coordinates: coords } }] } }));
    setSelectedId(props.id);
    setLeftTab('routes');
    addElevation(props.id, coords).catch(() => {
      /* sin elevación: se asume plano y se muestra en la interfaz */
    });
  };

  const onUpload = async (file: File) => {
    try {
      const next = parseUpload(await file.text(), scenario);
      openScenario(next);
    } catch (e) {
      setError(`${t.errorLoad}: ${(e as Error).message}`);
    }
  };

  const nEst = analysis?.assumptions.filter((a) => a.param.status === 'estimacion').length ?? 0;

  return (
    <LangContext.Provider value={{ lang, t }}>
      <div className="app">
        <header className="topbar">
          <div className="brand">
            <h1>{t.appTitle}</h1>
            <span>{t.appSubtitle}</span>
          </div>
          <div className="actions">
            <button className="primary" onClick={() => openScenario(demoScenario())}>▶ {t.loadDemo}</button>
            <button onClick={() => openScenario(emptyScenario())}>{t.newScenario}</button>
            <button onClick={() => fileRef.current?.click()}>{t.load}</button>
            <input ref={fileRef} type="file" accept=".json,.geojson,application/json,application/geo+json" hidden onChange={(e) => e.target.files?.[0] && onUpload(e.target.files[0]).finally(() => (e.target.value = ''))} />
            <button onClick={() => download('escenario-ebus.json', serializeScenario(scenario))}>{t.saveJson}</button>
            <button onClick={() => download('rutas.geojson', routesToGeoJSON(scenario), 'application/geo+json')}>{t.exportGeojson}</button>
            <div className="lang">
              <button className={lang === 'es' ? 'on' : ''} onClick={() => setLang('es')}>ES</button>
              <button className={lang === 'en' ? 'on' : ''} onClick={() => setLang('en')}>EN</button>
            </div>
          </div>
        </header>
        {error && <div className="error banner" onClick={() => setError(null)}>{error} ✕</div>}

        <main className="layout">
          <aside className="left">
            <nav className="tabs">
              {(['routes', 'buses', 'params', 'assumptions'] as LeftTab[]).map((k) => (
                <button key={k} className={leftTab === k ? 'on' : ''} onClick={() => setLeftTab(k)}>
                  {t[`tab${k[0].toUpperCase()}${k.slice(1)}` as 'tabRoutes']}
                  {k === 'assumptions' && nEst > 0 && <span className="count">{nEst}</span>}
                </button>
              ))}
            </nav>
            <div className="tab-body">
              {leftTab === 'routes' && (
                <RoutesPanel
                  routes={scenario.routes.features}
                  buses={scenario.buses}
                  status={status}
                  selectedId={selectedId}
                  onSelect={setSelectedId}
                  onChange={(id, p) => updateRoute(id, p)}
                  onDelete={(id) => setScenario((s) => ({ ...s, routes: { ...s.routes, features: s.routes.features.filter((f) => f.properties.id !== id) } }))}
                  onSnap={async (id) => {
                    const c = await snapToStreets(getCoords(id));
                    updateRoute(id, { snapped: true }, c);
                    await addElevation(id, c).catch(() => undefined);
                  }}
                  onElevation={(id) => addElevation(id, getCoords(id))}
                />
              )}
              {leftTab === 'buses' && (
                <BusesPanel
                  buses={scenario.buses}
                  onChange={(buses) =>
                    setScenario((s) => ({
                      ...s,
                      buses,
                      // si se quita un bus usado por una ruta, la ruta pasa al primero del catálogo
                      routes: { ...s.routes, features: s.routes.features.map((f) => (buses.some((b) => b.id === f.properties.busId) ? f : { ...f, properties: { ...f.properties, busId: buses[0].id } })) },
                    }))
                  }
                />
              )}
              {leftTab === 'params' && (
                <ParamsPanel
                  energy={scenario.energy}
                  city={scenario.city}
                  weights={scenario.weights}
                  onEnergy={(energy) => setScenario((s) => ({ ...s, energy }))}
                  onCity={(city) => setScenario((s) => ({ ...s, city }))}
                  onWeights={(weights) => setScenario((s) => ({ ...s, weights }))}
                />
              )}
              {leftTab === 'assumptions' && <AssumptionsPanel rows={analysis?.assumptions ?? []} />}
            </div>
          </aside>

          <section className="right">
            <MapView
              routes={scenario.routes}
              status={status}
              selectedId={selectedId}
              center={scenario.city.center}
              zoom={scenario.city.zoom}
              fitKey={fitKey}
              onSelect={(id) => {
                setSelectedId(id);
                setLeftTab('routes');
              }}
              onCreate={onCreate}
              onEdit={(id, coords) => {
                updateRoute(id, { snapped: false, elevation: undefined }, coords);
                addElevation(id, coords).catch(() => undefined);
              }}
              onRemove={(id) => setScenario((s) => ({ ...s, routes: { ...s.routes, features: s.routes.features.filter((f) => f.properties.id !== id) } }))}
            />
            <nav className="tabs">
              <button className={rightTab === 'results' ? 'on' : ''} onClick={() => setRightTab('results')}>{t.tabResults}</button>
              <button className={rightTab === 'ranking' ? 'on' : ''} onClick={() => setRightTab('ranking')}>{t.tabRanking}</button>
            </nav>
            <div className="tab-body">
              {rightTab === 'results' ? (
                <ResultsPanel analysis={analysis} features={scenario.routes.features} selectedId={selectedId} onSelect={setSelectedId} />
              ) : (
                <RankingPanel analysis={analysis} />
              )}
            </div>
          </section>
        </main>
        <footer className="footer">
          {scenario.name} · {scenario.city.name} · {t.osmCredit} · Open-Meteo · OSRM · {t.licence}
        </footer>
      </div>
    </LangContext.Provider>
  );
}
