/** WEB-06/09, DAT-06 – Editor de datos operativos de cada ruta. */
import { useState } from 'react';
import { lineLengthKm, type BusModel, type RouteFeature, type RouteFeatureProps } from '@ebus/engine';
import { useI18n } from '../i18n';
import { NumField, ParamField, fmt } from './common';
import { STATUS_COLOR } from '../map/MapView';
import type { FeasibilityStatus } from '@ebus/engine';

interface Props {
  routes: RouteFeature[];
  buses: BusModel[];
  status: Record<string, FeasibilityStatus>;
  selectedId: string | null;
  onSelect: (id: string) => void;
  onChange: (id: string, props: Partial<RouteFeatureProps>) => void;
  onDelete: (id: string) => void;
  onSnap: (id: string) => Promise<void>;
  onElevation: (id: string) => Promise<void>;
}

export function RoutesPanel(p: Props) {
  const { t, lang } = useI18n();
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const sel = p.routes.find((r) => r.properties.id === p.selectedId);

  const run = async (key: string, fn: () => Promise<void>) => {
    setBusy(key);
    setErr(null);
    try {
      await fn();
    } catch (e) {
      setErr(`${t.errorService}: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <div>
      <p className="hint">{t.drawHint}</p>
      {p.routes.length === 0 && <p className="empty">{t.noRoutes}</p>}
      <ul className="route-list">
        {p.routes.map((r) => (
          <li key={r.properties.id} className={r.properties.id === p.selectedId ? 'active' : ''}>
            <button onClick={() => p.onSelect(r.properties.id)}>
              <i className="dot" style={{ background: STATUS_COLOR[p.status[r.properties.id] ?? 'none'] }} />
              {r.properties.name}
              <span className="muted"> · {fmt(lineLengthKm(r.geometry.coordinates), 1, lang)} km</span>
            </button>
          </li>
        ))}
      </ul>

      {sel && (
        <RouteEditor
          key={sel.properties.id}
          route={sel}
          buses={p.buses}
          busy={busy}
          err={err}
          onChange={(c) => p.onChange(sel.properties.id, c)}
          onDelete={() => p.onDelete(sel.properties.id)}
          onSnap={() => run('snap', () => p.onSnap(sel.properties.id))}
          onElevation={() => run('elev', () => p.onElevation(sel.properties.id))}
        />
      )}
    </div>
  );
}

function RouteEditor({
  route,
  buses,
  busy,
  err,
  onChange,
  onDelete,
  onSnap,
  onElevation,
}: {
  route: RouteFeature;
  buses: BusModel[];
  busy: string | null;
  err: string | null;
  onChange: (c: Partial<RouteFeatureProps>) => void;
  onDelete: () => void;
  onSnap: () => void;
  onElevation: () => void;
}) {
  const { t, lang } = useI18n();
  const pr = route.properties;
  const km = lineLengthKm(route.geometry.coordinates);
  return (
    <div className="editor">
      <div className="param">
        <label>
          <span className="param-label">{t.routeName}</span>
          <input type="text" value={pr.name} onChange={(e) => onChange({ name: e.target.value })} />
        </label>
      </div>
      <div className="readout">
        <div>
          <b>{t.lapLength}:</b> {fmt(km, 2, lang)} km <span className="muted">({t.autoCalculated}{pr.snapped ? `, ${t.snapped}` : ''})</span>
        </div>
        <div>
          <b>{t.elevation}:</b>{' '}
          {pr.elevation ? (
            <>
              +{pr.elevation.gainM} m / −{pr.elevation.lossM} m <span className="muted">({pr.elevation.source})</span>
            </>
          ) : (
            <span className="muted">{t.noElevation}</span>
          )}
        </div>
        <div className="row-buttons">
          <button onClick={onSnap} disabled={!!busy}>{busy === 'snap' ? '…' : t.snap}</button>
          <button onClick={onElevation} disabled={!!busy}>{busy === 'elev' ? '…' : t.fetchElevation}</button>
        </div>
        {err && <div className="error">{err}</div>}
      </div>

      <h4>WEB-06</h4>
      <NumField label={t.lapsPerDay} value={pr.lapsPerDay} min={1} onChange={(v) => onChange({ lapsPerDay: Math.max(1, Math.round(v)) })} />
      <div className="param">
        <label>
          <span className="param-label">{t.serviceStart}</span>
          <input type="time" value={pr.serviceStart} onChange={(e) => onChange({ serviceStart: e.target.value })} />
        </label>
      </div>
      <div className="param">
        <label>
          <span className="param-label">{t.serviceEnd}</span>
          <input type="time" value={pr.serviceEnd} onChange={(e) => onChange({ serviceEnd: e.target.value })} />
        </label>
      </div>
      <NumField label={t.dwell} unit="min" value={pr.terminalDwellMin} min={0} onChange={(v) => onChange({ terminalDwellMin: Math.max(0, v) })} />

      <h4>DAT-06</h4>
      <ParamField label={t.passengers} param={pr.passengersPerDay} step={100} onChange={(v) => onChange({ passengersPerDay: v })} />
      <ParamField label={t.loadFactor} param={pr.avgLoadFactor} scale={100} displayUnit="%" step={5} onChange={(v) => onChange({ avgLoadFactor: v })} />

      <h4>WEB-07 / WEB-09</h4>
      <div className="param">
        <label>
          <span className="param-label">{t.bus}</span>
          <select value={pr.busId} onChange={(e) => onChange({ busId: e.target.value })}>
            {buses.map((b) => (
              <option key={b.id} value={b.id}>{b.name}</option>
            ))}
          </select>
        </label>
      </div>
      <ParamField label={t.chargerPower} param={pr.charger.powerKW} step={10} onChange={(v) => onChange({ charger: { ...pr.charger, powerKW: v } })} />
      <div className="param">
        <label>
          <span className="param-label">{t.chargerLocation}</span>
          <select value={pr.charger.location} onChange={(e) => onChange({ charger: { ...pr.charger, location: e.target.value as 'terminal' | 'depot' } })}>
            <option value="terminal">{t.terminal}</option>
            <option value="depot">{t.depot}</option>
          </select>
        </label>
      </div>
      <button className="danger" onClick={onDelete}>{t.deleteRoute}</button>
    </div>
  );
}
