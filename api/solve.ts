import type { IncomingMessage, ServerResponse } from 'http';
import { ensureSolverInitialized, solveCubeState } from '../src/lib/cubeLogic';
import { CubeStateMap, FACE_ORDER } from '../src/types/cube';

export default async function handler(
  req: IncomingMessage & { body?: { state?: CubeStateMap }; method?: string },
  res: ServerResponse & { status: (code: number) => { json: (data: unknown) => void }; json: (data: unknown) => void },
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method not allowed' });
    return;
  }

  const state = req.body?.state;
  if (
    !state ||
    !FACE_ORDER.every((f) => Array.isArray(state[f]) && state[f].length === 9)
  ) {
    res.status(400).json({ valid: false, errors: ['Invalid cube state payload.'] });
    return;
  }

  ensureSolverInitialized();
  const result = solveCubeState(state);
  res.status(result.valid ? 200 : 422).json(result);
}
