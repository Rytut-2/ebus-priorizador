import type { Param, ParamStatus } from '@ebus/engine';
import { useI18n } from '../i18n';

export function StatusBadge({ status }: { status: ParamStatus }) {
  const { t } = useI18n();
  return <span className={`badge badge-${status}`}>{t[`status_${status}`]}</span>;
}

export function SourceText({ source }: { source: string }) {
  const m = source.match(/https?:\/\/\S+/);
  if (!m) return <span className="source">{source}</span>;
  const [before, after] = source.split(m[0]);
  return (
    <span className="source">
      {before}
      <a href={m[0]} target="_blank" rel="noreferrer">
        {m[0].replace(/^https?:\/\//, '').slice(0, 48)}
        {m[0].length > 56 ? '…' : ''}
      </a>
      {after}
    </span>
  );
}

/** Campo editable para un parámetro documentado: valor + unidad + estado + fuente. */
export function ParamField({
  label,
  param,
  onChange,
  step = 'any',
  scale = 1,
  displayUnit,
}: {
  label: string;
  param: Param;
  onChange: (p: Param) => void;
  step?: number | 'any';
  /** Multiplicador de visualización (p. ej. 100 para mostrar fracciones como %). */
  scale?: number;
  displayUnit?: string;
}) {
  const { t } = useI18n();
  return (
    <div className="param">
      <label>
        <span className="param-label">{label}</span>
        <span className="param-input">
          <input
            type="number"
            step={step}
            value={Number((param.value * scale).toFixed(6))}
            onChange={(e) => {
              const v = Number(e.target.value);
              if (!Number.isFinite(v)) return;
              onChange({ ...param, value: v / scale, source: param.status === 'estimacion' ? t.edited : param.source, status: param.status === 'estimacion' ? 'supuesto' : param.status });
            }}
          />
          <span className="unit">{displayUnit ?? param.unit}</span>
        </span>
      </label>
      <div className="param-meta">
        <StatusBadge status={param.status} /> <SourceText source={param.source} />
        {param.note && <div className="note">{param.note}</div>}
      </div>
    </div>
  );
}

export function NumField({
  label,
  value,
  onChange,
  unit,
  step = 1,
  min,
  hint,
}: {
  label: string;
  value: number;
  onChange: (v: number) => void;
  unit?: string;
  step?: number;
  min?: number;
  hint?: string;
}) {
  return (
    <div className="param">
      <label>
        <span className="param-label">{label}</span>
        <span className="param-input">
          <input type="number" step={step} min={min} value={value} onChange={(e) => Number.isFinite(Number(e.target.value)) && onChange(Number(e.target.value))} />
          {unit && <span className="unit">{unit}</span>}
        </span>
      </label>
      {hint && <div className="param-meta note">{hint}</div>}
    </div>
  );
}

export const fmt = (x: number, d = 0, lang = 'es') =>
  Number.isFinite(x) ? x.toLocaleString(lang === 'es' ? 'es-CO' : 'en-US', { maximumFractionDigits: d, minimumFractionDigits: d }) : '—';
