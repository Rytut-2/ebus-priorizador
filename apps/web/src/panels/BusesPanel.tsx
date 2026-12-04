/** WEB-07/08 – Catálogo de buses y bus personalizado. */
import { useState } from 'react';
import type { BusModel, Param } from '@ebus/engine';
import { useI18n } from '../i18n';
import { ParamField } from './common';

interface Props {
  buses: BusModel[];
  onChange: (buses: BusModel[]) => void;
}

const user = (value: number, unit: string, source: string): Param => ({ value, unit, source, status: 'supuesto' });

export function BusesPanel({ buses, onChange }: Props) {
  const { t } = useI18n();
  const [form, setForm] = useState({ name: '', battery: 350, cons: 1.2, charge: 150, mass: 13000, cap: 80 });

  const update = (id: string, patch: Partial<BusModel>) => onChange(buses.map((b) => (b.id === id ? { ...b, ...patch } : b)));

  const add = () => {
    const src = t.customBus;
    const bus: BusModel = {
      id: `custom-${Date.now().toString(36)}`,
      name: form.name.trim() || `${t.customBus} ${buses.filter((b) => b.custom).length + 1}`,
      batteryKWh: user(form.battery, 'kWh', src),
      baseConsumptionKWhPerKm: user(form.cons, 'kWh/km', src),
      maxChargePowerKW: user(form.charge, 'kW', src),
      curbMassKg: user(form.mass, 'kg', src),
      passengerCapacity: user(form.cap, 'pasajeros', src),
      custom: true,
    };
    onChange([...buses, bus]);
  };

  return (
    <div>
      <h3>{t.catalog}</h3>
      {buses.map((b) => (
        <details key={b.id} className="card" open={b.custom}>
          <summary>
            <b>{b.name}</b> {b.custom && <span className="badge badge-supuesto">{t.customBus}</span>}
          </summary>
          <ParamField label={t.battery} param={b.batteryKWh} onChange={(v) => update(b.id, { batteryKWh: v })} />
          <ParamField label={t.consumption} param={b.baseConsumptionKWhPerKm} step={0.01} onChange={(v) => update(b.id, { baseConsumptionKWhPerKm: v })} />
          <ParamField label={t.maxCharge} param={b.maxChargePowerKW} onChange={(v) => update(b.id, { maxChargePowerKW: v })} />
          <ParamField label={t.curbMass} param={b.curbMassKg} step={100} onChange={(v) => update(b.id, { curbMassKg: v })} />
          <ParamField label={t.capacity} param={b.passengerCapacity} onChange={(v) => update(b.id, { passengerCapacity: v })} />
          {b.custom && (
            <button className="danger" onClick={() => onChange(buses.filter((x) => x.id !== b.id))}>{t.remove}</button>
          )}
        </details>
      ))}

      <h3>{t.addCustomBus}</h3>
      <div className="card form-grid">
        <label>{t.name}<input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label>
        <label>{t.battery} (kWh)<input type="number" value={form.battery} onChange={(e) => setForm({ ...form, battery: +e.target.value })} /></label>
        <label>{t.consumption} (kWh/km)<input type="number" step={0.01} value={form.cons} onChange={(e) => setForm({ ...form, cons: +e.target.value })} /></label>
        <label>{t.maxCharge} (kW)<input type="number" value={form.charge} onChange={(e) => setForm({ ...form, charge: +e.target.value })} /></label>
        <label>{t.curbMass} (kg)<input type="number" step={100} value={form.mass} onChange={(e) => setForm({ ...form, mass: +e.target.value })} /></label>
        <label>{t.capacity}<input type="number" value={form.cap} onChange={(e) => setForm({ ...form, cap: +e.target.value })} /></label>
        <button className="primary" onClick={add}>{t.add}</button>
      </div>
    </div>
  );
}
