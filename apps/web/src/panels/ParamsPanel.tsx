/** ENE-01..07 y ARQ-06 – Parámetros del modelo energético, ciudad y pesos del ranking. */
import type { CityConfig, EnergyParams, Param, RankingWeights } from '@ebus/engine';
import { paramLabels, useI18n } from '../i18n';
import { NumField, ParamField } from './common';

interface Props {
  energy: EnergyParams;
  city: CityConfig;
  weights: RankingWeights;
  onEnergy: (e: EnergyParams) => void;
  onCity: (c: CityConfig) => void;
  onWeights: (w: RankingWeights) => void;
}

const PCT_KEYS = new Set(['occupancySensitivity', 'drivetrainEfficiency', 'regenEfficiency', 'socMin', 'socMax', 'degradationMargin', 'endOfDayReserve', 'chargeEfficiency', 'taperStartSoc', 'taperPowerFraction']);

export function ParamsPanel({ energy, city, weights, onEnergy, onCity, onWeights }: Props) {
  const { t, lang } = useI18n();
  const L = paramLabels[lang];
  const setE = (k: keyof EnergyParams, v: Param) => onEnergy({ ...energy, [k]: v });

  return (
    <div>
      <h3>{t.cityConfig}: {city.name}</h3>
      <p className="hint">{city.climate.description}</p>
      <ParamField label={L.acFactor} param={city.climate.acFactor} step={0.01} onChange={(v) => onCity({ ...city, climate: { ...city.climate, acFactor: v } })} />
      <ParamField label={L.electricityPerKWh} param={city.tariffs.electricityPerKWh} onChange={(v) => onCity({ ...city, tariffs: { ...city.tariffs, electricityPerKWh: v } })} />
      <ParamField label={L.dieselPerLiter} param={city.tariffs.dieselPerLiter} onChange={(v) => onCity({ ...city, tariffs: { ...city.tariffs, dieselPerLiter: v } })} />
      <ParamField label={L.litersPerKm} param={city.dieselBus.litersPerKm} step={0.01} onChange={(v) => onCity({ ...city, dieselBus: { litersPerKm: v } })} />
      {(Object.keys(city.emissions) as (keyof CityConfig['emissions'])[]).map((k) => (
        <ParamField key={k} label={L[k]} param={city.emissions[k]} step={0.01} onChange={(v) => onCity({ ...city, emissions: { ...city.emissions, [k]: v } })} />
      ))}
      <ParamField label={L.operatingDaysPerYear} param={city.operatingDaysPerYear} onChange={(v) => onCity({ ...city, operatingDaysPerYear: v })} />

      <h3>{t.energyModel}</h3>
      <p className="hint">consumo = base × A/C × (1 + sensibilidad × ocupación) + pendiente</p>
      {(Object.keys(energy) as (keyof EnergyParams)[])
        .filter((k) => k !== 'acFactor')
        .map((k) => (
          <ParamField
            key={k}
            label={L[k] ?? k}
            param={energy[k]}
            scale={PCT_KEYS.has(k) ? 100 : 1}
            displayUnit={PCT_KEYS.has(k) ? '%' : undefined}
            onChange={(v) => setE(k, v)}
          />
        ))}

      <h3>{t.weights}</h3>
      <NumField label={t.wViability} value={weights.viability} step={0.05} min={0} onChange={(v) => onWeights({ ...weights, viability: v })} />
      <NumField label={t.wImpact} value={weights.impact} step={0.05} min={0} onChange={(v) => onWeights({ ...weights, impact: v })} />
      <NumField label={t.wPax} value={weights.passengers} step={0.05} min={0} onChange={(v) => onWeights({ ...weights, passengers: v })} />
      <NumField label={t.wKm} value={weights.km} step={0.05} min={0} onChange={(v) => onWeights({ ...weights, km: v })} />
      <NumField label={t.wCo2} value={weights.co2} step={0.05} min={0} onChange={(v) => onWeights({ ...weights, co2: v })} />
    </div>
  );
}
