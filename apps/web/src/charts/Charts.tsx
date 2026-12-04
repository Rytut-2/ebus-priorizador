import {
  Area,
  AreaChart,
  CartesianGrid,
  Label,
  LabelList,
  Line,
  LineChart,
  ReferenceArea,
  ReferenceLine,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { fmtHHMM, type RouteAnalysis } from '@ebus/engine';
import { useI18n } from '../i18n';
import { STATUS_COLOR } from '../map/MapView';

/** ENE-08 – SoC vuelta a vuelta (en % de la capacidad efectiva, como lo muestra el BMS). */
export function SocChart({ a }: { a: RouteAnalysis }) {
  const { t } = useI18n();
  const b = a.sim.battery;
  const toNom = (soc: number) => soc * 100;
  const data = a.sim.trace.map((p) => ({ t: p.t, soc: Math.round(toNom(p.soc) * 10) / 10, lap: p.lap }));
  return (
    <ResponsiveContainer width="100%" height={190}>
      <LineChart data={data} margin={{ top: 8, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3e7ea" />
        <XAxis dataKey="t" type="number" domain={['dataMin', 'dataMax']} tickFormatter={fmtHHMM} fontSize={11} />
        <YAxis domain={[0, 100]} unit="%" fontSize={11} width={42} />
        <Tooltip labelFormatter={(v) => fmtHHMM(Number(v))} formatter={(v) => [`${v} %`, 'SoC']} />
        <ReferenceLine y={toNom(b.socMin)} stroke="#c0392b" strokeDasharray="4 3">
          <Label value={t.floor} position="insideBottomLeft" fontSize={10} fill="#c0392b" />
        </ReferenceLine>
        <ReferenceLine y={toNom(b.socEndMin)} stroke="#c77d00" strokeDasharray="2 3">
          <Label value={t.endReserve} position="insideTopRight" fontSize={10} fill="#c77d00" />
        </ReferenceLine>
        <Line type="linear" dataKey="soc" stroke={STATUS_COLOR[a.sim.status]} strokeWidth={2} dot={{ r: 2 }} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

/** WEB-05 – Perfil de elevación. */
export function ElevationChart({ profile }: { profile: [number, number][] }) {
  const data = profile.map(([km, h]) => ({ km, h }));
  return (
    <ResponsiveContainer width="100%" height={120}>
      <AreaChart data={data} margin={{ top: 6, right: 16, left: 0, bottom: 4 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3e7ea" />
        <XAxis dataKey="km" type="number" domain={[0, 'dataMax']} unit=" km" fontSize={11} tickFormatter={(v) => Number(v).toFixed(0)} />
        <YAxis unit=" m" fontSize={11} width={48} />
        <Tooltip formatter={(v) => [`${v} m`, '']} labelFormatter={(v) => `${Number(v).toFixed(2)} km`} />
        <Area dataKey="h" stroke="#5b6b7a" fill="#cfd8dc" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

/** WEB-13 – Matriz 2×2 facilidad vs. impacto. */
export function MatrixChart({ routes }: { routes: RouteAnalysis[] }) {
  const { t } = useI18n();
  const data = routes.map((r) => ({
    x: Math.round(r.rank.viability * 100) / 100,
    y: Math.round(r.rank.impact * 100) / 100,
    name: r.route.name.split(' ')[0],
    full: r.route.name,
    status: r.sim.status,
  }));
  const q = (x1: number, x2: number, y1: number, y2: number, label: string, fill: string) => (
    <ReferenceArea x1={x1} x2={x2} y1={y1} y2={y2} fill={fill} fillOpacity={0.12} stroke="none">
      <Label value={label} position="insideTopLeft" fontSize={11} fill="#455" />
    </ReferenceArea>
  );
  return (
    <ResponsiveContainer width="100%" height={340}>
      <ScatterChart margin={{ top: 10, right: 20, left: 10, bottom: 30 }}>
        <CartesianGrid strokeDasharray="3 3" stroke="#e3e7ea" />
        {q(0.5, 1, 0.5, 1, t.q_first, '#0e7c66')}
        {q(0, 0.5, 0.5, 1, t.q_prepare.split(' (')[0], '#c77d00')}
        {q(0.5, 1, 0, 0.5, t.q_complement, '#3b82f6')}
        {q(0, 0.5, 0, 0.5, t.q_later, '#9aa5ad')}
        <XAxis type="number" dataKey="x" domain={[0, 1.04]} ticks={[0, 0.25, 0.5, 0.75, 1]} fontSize={11}>
          <Label value={t.ease} position="bottom" offset={10} fontSize={12} />
        </XAxis>
        <YAxis type="number" dataKey="y" domain={[0, 1.08]} ticks={[0, 0.25, 0.5, 0.75, 1]} fontSize={11}>
          <Label value={t.impact} angle={-90} position="insideLeft" fontSize={12} />
        </YAxis>
        <ZAxis range={[140, 140]} />
        <ReferenceLine x={0.5} stroke="#889" />
        <ReferenceLine y={0.5} stroke="#889" />
        <Tooltip formatter={(v, n) => [v, n === 'x' ? 'V' : 'I']} labelFormatter={() => ''} />
        {(['ok_no_charge', 'ok_with_charge', 'not_viable'] as const).map((s) => (
          <Scatter key={s} data={data.filter((d) => d.status === s)} fill={STATUS_COLOR[s]} isAnimationActive={false}>
            <LabelList dataKey="name" position="right" fontSize={11} />
          </Scatter>
        ))}
      </ScatterChart>
    </ResponsiveContainer>
  );
}
