import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {
  autoOrientFaceMap,
  ensureSolverInitialized,
  generateRandomScramble,
  solveCubeState,
  validateCubeState,
} from './src/lib/cubeLogic.ts';
import { FACE_ORDER } from './src/types/cube.ts';
import type { CubeStateMap } from './src/types/cube.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PORT = Number(process.env.PORT || 3000);

function isValidStatePayload(state: unknown): state is CubeStateMap {
  if (!state || typeof state !== 'object') return false;
  const s = state as Record<string, unknown>;
  return FACE_ORDER.every(
    (face) => Array.isArray(s[face]) && (s[face] as unknown[]).length === 9,
  );
}

export function createApp() {
  const app = express();
  app.use(express.json({ limit: '15mb' }));

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'cube-pilot' });
  });

  app.post('/api/validate', (req, res) => {
    const { state } = req.body ?? {};
    if (!isValidStatePayload(state)) {
      res.status(400).json({
        valid: false,
        errors: ['Invalid cube state payload. Expected U, R, F, D, L, B arrays of 9 stickers.'],
      });
      return;
    }
    const result = validateCubeState(state);
    res.json(result);
  });

  app.post('/api/reconstruct', (req, res) => {
    const { state } = req.body ?? {};
    if (!isValidStatePayload(state)) {
      res.status(400).json({
        foundValid: false,
        errors: ['Invalid face map payload.'],
      });
      return;
    }
    const oriented = autoOrientFaceMap(state);
    const validation = validateCubeState(oriented.orientedFaces);
    res.json({
      ...oriented,
      validation,
    });
  });

  app.post('/api/solve', (req, res) => {
    const { state } = req.body ?? {};
    if (!isValidStatePayload(state)) {
      res.status(400).json({
        valid: false,
        errors: ['Invalid cube state payload.'],
        moves: [],
        steps: [],
        faceletString: null,
      });
      return;
    }

    try {
      ensureSolverInitialized();
      const solution = solveCubeState(state);
      if (!solution.valid) {
        res.status(422).json(solution);
        return;
      }
      res.json(solution);
    } catch (err) {
      res.status(500).json({
        valid: false,
        errors: [err instanceof Error ? err.message : 'Solver failed unexpectedly.'],
        moves: [],
        steps: [],
        faceletString: null,
      });
    }
  });

  app.get('/api/scramble', (req, res) => {
    const count = Math.min(30, Math.max(5, Number(req.query.moves || 20)));
    const result = generateRandomScramble(count);
    res.json(result);
  });

  return app;
}

async function startServer() {
  const app = createApp();
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distDir)) {
      app.use(express.static(distDir));
      app.get('*', (_req, res) => {
        res.sendFile(path.join(distDir, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Cube Pilot server listening on http://0.0.0.0:${PORT}`);
  });
}

if (process.env.VERCEL !== '1') {
  void startServer();
}
