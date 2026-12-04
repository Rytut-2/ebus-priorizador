/** WEB-10/11/14/15/16 – Resultado por ruta con explicación en lenguaje claro. */
import { fmtHHMM, type AnalysisOutput, type RouteAnalysis, type RouteFeature } from '@ebus/engine';
import { useI18n } from '../i18n';
import { ElevationChart, SocChart } from '../charts/Charts';
import { STATUS_COLOR } from '../map/MapView';
import { fmt } from './common';

interface Props {
  analysis: AnalysisOutput | null;
  features: RouteFeature[];
  selectedId: string | null;
  onSelect: (id: string) => void;
}

export function ResultsPanel({ analysis, features, selectedId, onSelect }: Props) {
  const { t } = useI18n();
  if (!analysis || analysis.routes.length === 0) return <p className="empty">{t.noRoutes}</p>;
  const ordered = analysis.order.map((id) => analysis.routes.find((r) => r.route.id === id)!);
  return (
    <div className="results">
      {analysis.errors.map((e) => (
        <div key={e.routeId} className="error">{e.routeId}: {e.message}</div>
      ))}
      {ordered.map((a) => (
        <RouteCard
          key={a.route.id}
          a={a}
          feature={features.find((f) => f.properties.id === a.route.id)}
          selected={a.route.id === selectedId}
          onSelect={() => onSelect(a.route.id)}
        />
      ))}
    </div>
  );
}

function RouteCard({ a, feature, selected, onSelect }: { a: RouteAnalysis; feature?: RouteFeature; selected: boolean; onSelect: () => void }) {
  const { t, lang } = useI18n();
  const s = a.sim;
  const i = a.impact;
  const cur = i.currency;
  const sens = a.sensitivity;
  return (
    <article className={`card result ${selected ? 'selected' : ''}`} onClick={onSelect}>
      <header>
        <span className="rank">#{a.rank.rank}</span>
        <h3>{a.route.name}</h3>
        <span className="status" style={{ background: STATUS_COLOR[s.status] }}>{t[`status_${s.status}`]}</span>
        <span className="muted">{a.bus.name} · {a.route.charger.powerKW.value} kW {a.route.charger.location === 'terminal' ? t.terminal.split(' (')[0] : t.depot.split(' (')[0]}</span>
      </header>

      <p className="summary">{a.explanation.summary}</p>
      {a.explanation.warnings.map((w) => (
        <p key={w} className="warning">⚠ {w}</p>
      ))}

      <div className="kpis">
        <Kpi label={t.kmDay} value={fmt(s.kmPerDay, 0, lang)} />
        <Kpi label={t.energyReq} value={`${fmt(s.energyRequiredKWh, 0, lang)} kWh`} />
        <Kpi label={t.energyAvail} value={`${fmt(s.energyAvailableKWh, 0, lang)} kWh`} />
        <Kpi label={t.margin} value={`${s.marginKWh >= 0 ? '+' : ''}${fmt(s.marginKWh, 0, lang)} kWh (${fmt(s.marginPct * 100, 0, lang)} %)`} tone={s.marginKWh >= 0 ? 'good' : 'bad'} />
        <Kpi label={t.needsCharge} value={s.needsRecharge ? t.yes : t.no} tone={s.needsRecharge ? 'warn' : 'good'} />
        <Kpi label={t.dieselKm} value={fmt(i.dieselKmReplacedPerDay, 0, lang)} />
        <Kpi label={t.co2Avoided} value={`${fmt(i.avoidedTCO2PerYear, 1, lang)} t`} />
        <Kpi label={t.costKmDiesel} value={`${fmt(i.costPerKmDiesel, 0, lang)} ${cur}`} />
        <Kpi label={t.costKmElectric} value={`${fmt(i.costPerKmElectric, 0, lang)} ${cur}`} />
        <Kpi label={t.savingsYear} value={`${fmt(i.savingsPerYear / 1e6, 1, lang)} M ${cur}`} />
      </div>

      <ul className="details">
        {a.explanation.details.map((d) => (
          <li key={d}>{d}</li>
        ))}
      </ul>

      {s.charges.length > 0 && (
        <div className="charges">
          <b>{t.charges}:</b>{' '}
          {s.charges.map((c) => `${fmtHHMM(c.startMin)} (${t.afterLap} ${c.afterLap}, ${fmt(c.minutes, 0, lang)} min, +${fmt(c.energyKWh, 0, lang)} kWh)`).join(' · ')}
        </div>
      )}

      <div className="charts">
        <div>
          <h4>{t.socChart}</h4>
          <SocChart a={a} />
        </div>
        {feature?.properties.elevation?.profile && (
          <div>
            <h4>{t.elevChart}</h4>
            <ElevationChart profile={feature.properties.elevation.profile} />
          </div>
        )}
      </div>

      {!sens.alreadyViable && (
        <div className="sensitivity">
          <h4>{t.sensitivity}</h4>
          <table>
            <tbody>
              <tr>
                <td>{t.sensCharger}</td>
                <td>
                  {sens.charger.feasible
                    ? `${sens.charger.moveToTerminal ? `${t.terminal.split(' (')[0]}, ` : ''}≥ ${fmt(sens.charger.minPowerKW, 0, lang)} kW (${lang === 'es' ? 'hoy' : 'now'} ${a.route.charger.powerKW.value} kW)`
                    : `${t.sensNotPossible} (${lang === 'es' ? 'límite del bus' : 'bus limit'} ${sens.charger.limitKW} kW)`}
                </td>
              </tr>
              <tr>
                <td>{t.sensBattery}</td>
                <td>
                  {sens.battery.feasible
                    ? `≥ ${fmt(sens.battery.minKWh, 0, lang)} kWh (${lang === 'es' ? 'hoy' : 'now'} ${fmt(a.bus.batteryKWh.value, 0, lang)} kWh)`
                    : `${t.sensNotPossible} (≤ ${sens.battery.testedUpToKWh} kWh)`}
                </td>
              </tr>
              <tr>
                <td>{t.sensLaps}</td>
                <td>
                  {sens.laps.feasible ? `≤ ${sens.laps.maxLaps} (${lang === 'es' ? 'hoy' : 'now'} ${a.route.lapsPerDay})` : t.sensNotPossible}
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      )}
    </article>
  );
}

function Kpi({ label, value, tone }: { label: string; value: string; tone?: 'good' | 'bad' | 'warn' }) {
  return (
    <div className={`kpi ${tone ?? ''}`}>
      <div className="kpi-value">{value}</div>
      <div className="kpi-label">{label}</div>
    </div>
  );
}
