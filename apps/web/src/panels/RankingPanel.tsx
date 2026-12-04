/** WEB-12/13 – Ranking con fórmula visible y matriz facilidad vs. impacto. */
import type { AnalysisOutput } from '@ebus/engine';
import { useI18n } from '../i18n';
import { MatrixChart } from '../charts/Charts';
import { STATUS_COLOR } from '../map/MapView';
import { fmt } from './common';

export function RankingPanel({ analysis }: { analysis: AnalysisOutput | null }) {
  const { t, lang } = useI18n();
  if (!analysis || analysis.routes.length === 0) return <p className="empty">{t.noRoutes}</p>;
  const rows = analysis.order.map((id) => analysis.routes.find((r) => r.route.id === id)!);
  const w = analysis.weights;
  const sv = w.viability + w.impact || 1;
  const si = w.passengers + w.km + w.co2 || 1;
  const first = rows.filter((r) => r.rank.quadrant === 'first').map((r) => r.route.name);
  const recommended = first.length ? first : rows.filter((r) => r.sim.status !== 'not_viable').slice(0, 1).map((r) => r.route.name);

  return (
    <div className="ranking">
      {recommended.length > 0 && (
        <p className="recommendation">
          <b>{t.recommendation}:</b> {t.recommendationText(recommended.join(', '))}
        </p>
      )}
      <table className="rank-table">
        <thead>
          <tr>
            <th>{t.rank}</th>
            <th>{t.route}</th>
            <th>{t.viability}</th>
            <th>{t.impact}</th>
            <th>{t.score}</th>
            <th>{t.quadrant}</th>
            <th>pax/{lang === 'es' ? 'día' : 'day'}</th>
            <th>km/{lang === 'es' ? 'día' : 'day'}</th>
            <th>t CO₂/{lang === 'es' ? 'año' : 'yr'}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.route.id}>
              <td>{r.rank.rank}</td>
              <td>
                <i className="dot" style={{ background: STATUS_COLOR[r.sim.status] }} /> {r.route.name}
              </td>
              <td className="num">{fmt(r.rank.viability, 2, lang)}</td>
              <td className="num" title={`pax ${fmt(r.rank.components.passengersNorm, 2, lang)} · km ${fmt(r.rank.components.kmNorm, 2, lang)} · CO₂ ${fmt(r.rank.components.co2Norm, 2, lang)}`}>
                {fmt(r.rank.impact, 2, lang)}
              </td>
              <td className="num"><b>{fmt(r.rank.score, 2, lang)}</b></td>
              <td>{t[`q_${r.rank.quadrant}`]}</td>
              <td className="num">{fmt(r.route.passengersPerDay.value, 0, lang)}{r.route.passengersPerDay.status === 'estimacion' ? '*' : ''}</td>
              <td className="num">{fmt(r.impact.dieselKmReplacedPerDay, 0, lang)}</td>
              <td className="num">{fmt(r.impact.avoidedTCO2PerYear, 1, lang)}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted">* {t.status_estimacion}</p>

      <div className="formula">
        <b>{t.formula}</b>
        <pre>{t.formulaText}</pre>
        <div className="small">
          w_V = {fmt(w.viability / sv, 2, lang)} · w_I = {fmt(w.impact / sv, 2, lang)} · w_pax = {fmt(w.passengers / si, 2, lang)} · w_km = {fmt(w.km / si, 2, lang)} · w_CO₂ = {fmt(w.co2 / si, 2, lang)}
        </div>
      </div>

      <h3>{t.matrixTitle}</h3>
      <MatrixChart routes={rows} />
    </div>
  );
}
