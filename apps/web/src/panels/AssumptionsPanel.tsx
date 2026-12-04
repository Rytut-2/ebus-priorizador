/** Reglas de datos – La herramienta muestra siempre los supuestos que usó. */
import type { AssumptionRow } from '@ebus/engine';
import { paramLabels, useI18n } from '../i18n';
import { SourceText, StatusBadge, fmt } from './common';

export function AssumptionsPanel({ rows }: { rows: AssumptionRow[] }) {
  const { t, lang } = useI18n();
  const L = paramLabels[lang];
  const nEst = rows.filter((r) => r.param.status === 'estimacion').length;
  const groupName = (g: string) =>
    g === 'energy' ? t.energyModel : g === 'city' ? t.cityConfig : g.replace(/^bus:/, `${t.bus}: `).replace(/^route:/, `${t.route}: `);
  return (
    <div>
      <p className="hint">{t.assumptionsIntro}</p>
      <p>
        <StatusBadge status="estimacion" /> × {nEst} / {rows.length}
      </p>
      <h4>{t.simAssumptions}</h4>
      <ul className="small">
        {t.simAssumptionsList.map((s) => (
          <li key={s}>{s}</li>
        ))}
      </ul>
      <table className="assumptions">
        <thead>
          <tr>
            <th>{t.parameter} · {t.source}</th>
            <th className="num">{t.value}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => {
            const newGroup = i === 0 || rows[i - 1].group !== r.group;
            return [
              newGroup && (
                <tr key={`g-${r.group}`} className="group-row">
                  <td colSpan={2}>{groupName(r.group)}</td>
                </tr>
              ),
              <tr key={`${r.group}-${r.key}`} className={r.param.status === 'estimacion' ? 'row-est' : ''}>
                <td>
                  <div>{L[r.key] ?? r.key}</div>
                  <div className="param-meta">
                    <StatusBadge status={r.param.status} /> <SourceText source={r.param.source} />
                    {r.param.note && <div className="note">{r.param.note}</div>}
                  </div>
                </td>
                <td className="num">
                  {fmt(r.param.value, r.param.value < 10 ? 3 : 0, lang)}
                  <div className="unit">{r.param.unit}</div>
                </td>
              </tr>,
            ];
          })}
        </tbody>
      </table>
    </div>
  );
}
