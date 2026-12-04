/**
 * Adaptador entre la interfaz y el motor (ARQ-01).
 * Hoy el motor corre en el navegador (LocalEngineClient). Para escalar, basta
 * con un HttpEngineClient que haga POST /api/analyze con el mismo AnalysisInput:
 * los componentes no cambian.
 */
import { analyzeScenario, featureToRouteOps, type AnalysisInput, type AnalysisOutput, type Lang } from '@ebus/engine';
import type { Scenario } from './scenario';

export interface EngineClient {
  analyze(input: AnalysisInput): Promise<AnalysisOutput>;
}

export class LocalEngineClient implements EngineClient {
  async analyze(input: AnalysisInput): Promise<AnalysisOutput> {
    return analyzeScenario(input);
  }
}

export class HttpEngineClient implements EngineClient {
  constructor(private baseUrl: string) {}
  async analyze(input: AnalysisInput): Promise<AnalysisOutput> {
    const res = await fetch(`${this.baseUrl}/api/analyze`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    if (!res.ok) throw new Error(`API ${res.status}`);
    return res.json();
  }
}

export function toAnalysisInput(s: Scenario, lang: Lang): AnalysisInput {
  return {
    city: s.city,
    buses: s.buses,
    energy: s.energy,
    weights: s.weights,
    lang,
    routes: s.routes.features.map(featureToRouteOps),
  };
}

const apiUrl = import.meta.env.VITE_ENGINE_API_URL as string | undefined;
export const engine: EngineClient = apiUrl ? new HttpEngineClient(apiUrl) : new LocalEngineClient();
