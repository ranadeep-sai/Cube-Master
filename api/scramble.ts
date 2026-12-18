import type { IncomingMessage, ServerResponse } from 'http';
import { generateRandomScramble } from '../src/lib/cubeLogic';

export default async function handler(
  _req: IncomingMessage,
  res: ServerResponse & { status: (code: number) => { json: (data: unknown) => void } },
) {
  res.status(200).json(generateRandomScramble(20));
}
