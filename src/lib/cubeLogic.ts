import Cube from 'cubejs';
import {
  ALL_COLORS,
  CUBE_COLOR_META,
  FACE_ORDER,
} from '../types/cube.ts';
import type {
  AnalyzedUpload,
  CubeColor,
  CubeStateMap,
  CubeValidationResult,
  FaceId,
  SolutionStep,
} from '../types/cube.ts';

let solverInitialized = false;

export function ensureSolverInitialized(): void {
  if (!solverInitialized) {
    Cube.initSolver();
    solverInitialized = true;
  }
}

export function createSolvedCubeState(): CubeStateMap {
  return {
    U: Array(9).fill('W'),
    R: Array(9).fill('R'),
    F: Array(9).fill('G'),
    D: Array(9).fill('Y'),
    L: Array(9).fill('O'),
    B: Array(9).fill('B'),
  };
}

export function rotateFaceGridCW(grid: CubeColor[], steps: number): CubeColor[] {
  const s = ((steps % 4) + 4) % 4;
  let curr = [...grid];
  for (let k = 0; k < s; k++) {
    curr = [
      curr[6],
      curr[3],
      curr[0],
      curr[7],
      curr[4],
      curr[1],
      curr[8],
      curr[5],
      curr[2],
    ];
  }
  return curr;
}

// Corner and Edge definitions in U R F D L B facelet indexing (0..53)
const CORNER_FACELETS: [number, number, number][] = [
  [8, 9, 20], // URF: U8, R0, F2
  [6, 18, 38], // UFL: U6, F0, L2
  [0, 36, 47], // ULB: U0, L0, B2
  [2, 45, 11], // UBR: U2, B0, R2
  [29, 26, 15], // DFR: D2, F8, R6
  [27, 44, 24], // DLF: D0, L8, F6
  [33, 53, 42], // DBL: D6, B8, L6
  [35, 17, 51], // DRB: D8, R8, B6
];

const EDGE_FACELETS: [number, number][] = [
  [5, 10], // UR: U5, R1
  [7, 19], // UF: U7, F1
  [3, 37], // UL: U3, L1
  [1, 46], // UB: U1, B1
  [32, 16], // DR: D5, R7
  [28, 25], // DF: D1, F7
  [30, 43], // DL: D3, L7
  [34, 52], // DB: D7, B7
  [23, 12], // FR: F5, R3
  [21, 41], // FL: F3, L5
  [50, 39], // BL: B5, L3
  [48, 14], // BR: B3, R5
];

const SOLVED_CORNERS: [FaceId, FaceId, FaceId][] = [
  ['U', 'R', 'F'],
  ['U', 'F', 'L'],
  ['U', 'L', 'B'],
  ['U', 'B', 'R'],
  ['D', 'F', 'R'],
  ['D', 'L', 'F'],
  ['D', 'B', 'L'],
  ['D', 'R', 'B'],
];

const SOLVED_EDGES: [FaceId, FaceId][] = [
  ['U', 'R'],
  ['U', 'F'],
  ['U', 'L'],
  ['U', 'B'],
  ['D', 'R'],
  ['D', 'F'],
  ['D', 'L'],
  ['D', 'B'],
  ['F', 'R'],
  ['F', 'L'],
  ['B', 'L'],
  ['B', 'R'],
];

function permutationParity(perm: number[]): number {
  let inversions = 0;
  for (let i = 0; i < perm.length; i++) {
    for (let j = i + 1; j < perm.length; j++) {
      if (perm[i] > perm[j]) inversions++;
    }
  }
  return inversions % 2;
}

export function cubeStateToFaceletString(state: CubeStateMap): {
  faceletString: string | null;
  errors: string[];
} {
  const colorToFace: Partial<Record<CubeColor, FaceId>> = {};
  const errors: string[] = [];

  for (const face of FACE_ORDER) {
    const centerColor = state[face][4];
    if (colorToFace[centerColor]) {
      errors.push(
        `Center color ${CUBE_COLOR_META[centerColor].name} appears on multiple faces (${colorToFace[centerColor]} and ${face}). Each of the 6 center stickers must be unique.`,
      );
    } else {
      colorToFace[centerColor] = face;
    }
  }

  if (errors.length > 0) {
    return { faceletString: null, errors };
  }

  let out = '';
  for (const face of FACE_ORDER) {
    for (const color of state[face]) {
      const mapped = colorToFace[color];
      if (!mapped) {
        errors.push(`Sticker color ${CUBE_COLOR_META[color].name} has no matching center.`);
        return { faceletString: null, errors };
      }
      out += mapped;
    }
  }

  return { faceletString: out, errors: [] };
}

export function validateCubeState(state: CubeStateMap): CubeValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];
  const colorCounts: Record<CubeColor, number> = {
    W: 0,
    Y: 0,
    R: 0,
    O: 0,
    B: 0,
    G: 0,
  };

  for (const face of FACE_ORDER) {
    if (!state[face] || state[face].length !== 9) {
      errors.push(`Face ${face} must contain exactly 9 stickers.`);
      continue;
    }
    for (const c of state[face]) {
      colorCounts[c]++;
    }
  }

  for (const c of ALL_COLORS) {
    if (colorCounts[c] !== 9) {
      errors.push(
        `${CUBE_COLOR_META[c].name} appears ${colorCounts[c]} times (expected exactly 9).`,
      );
    }
  }

  // Verify opposite center pairs match physical cube geometry
  const oppositePairs: [FaceId, FaceId][] = [
    ['U', 'D'],
    ['R', 'L'],
    ['F', 'B'],
  ];
  const validOppositeColorPairs = new Set(['W-Y', 'Y-W', 'R-O', 'O-R', 'B-G', 'G-B']);
  for (const [f1, f2] of oppositePairs) {
    const c1 = state[f1]?.[4];
    const c2 = state[f2]?.[4];
    if (c1 && c2 && c1 !== c2 && !validOppositeColorPairs.has(`${c1}-${c2}`)) {
      warnings.push(
        `Non-standard opposite centers detected: ${CUBE_COLOR_META[c1].name} opposite ${CUBE_COLOR_META[c2].name}.`,
      );
    }
  }

  const { faceletString, errors: mapErrors } = cubeStateToFaceletString(state);
  errors.push(...mapErrors);

  if (errors.length > 0 || !faceletString) {
    return {
      valid: false,
      errors,
      warnings,
      colorCounts,
      faceletString: null,
    };
  }

  // Group-theory invariant checks on the 54-char facelet string
  const f = faceletString.split('') as FaceId[];

  // 1. Check corners
  const cornerPerm: number[] = [];
  let cornerTwistSum = 0;
  const seenCorners = new Set<number>();

  for (let i = 0; i < 8; i++) {
    const [a, b, c] = CORNER_FACELETS[i];
    const cols = [f[a], f[b], f[c]];
    let matchedIdx = -1;
    let twist = 0;

    for (let j = 0; j < 8; j++) {
      const target = SOLVED_CORNERS[j];
      for (let ori = 0; ori < 3; ori++) {
        if (
          cols[0] === target[(0 + ori) % 3] &&
          cols[1] === target[(1 + ori) % 3] &&
          cols[2] === target[(2 + ori) % 3]
        ) {
          matchedIdx = j;
          // U/D sticker is target[0]; where it sits in cols gives twist
          twist = (3 - ori) % 3;
          break;
        }
      }
      if (matchedIdx !== -1) break;
    }

    if (matchedIdx === -1) {
      errors.push(
        `Corner piece at ${SOLVED_CORNERS[i].join('')} has an impossible sticker combination (${cols.map((x) => CUBE_COLOR_META[state[x][4]].name).join(', ')}).`,
      );
    } else if (seenCorners.has(matchedIdx)) {
      errors.push(
        `Duplicate corner piece detected (${SOLVED_CORNERS[matchedIdx].join('')}). Check corner stickers on adjacent faces.`,
      );
    } else {
      seenCorners.add(matchedIdx);
      cornerPerm.push(matchedIdx);
      cornerTwistSum += twist;
    }
  }

  // 2. Check edges
  const edgePerm: number[] = [];
  let edgeFlipSum = 0;
  const seenEdges = new Set<number>();

  for (let i = 0; i < 12; i++) {
    const [a, b] = EDGE_FACELETS[i];
    const cols = [f[a], f[b]];
    let matchedIdx = -1;
    let flip = 0;

    for (let j = 0; j < 12; j++) {
      const target = SOLVED_EDGES[j];
      if (cols[0] === target[0] && cols[1] === target[1]) {
        matchedIdx = j;
        flip = 0;
        break;
      }
      if (cols[0] === target[1] && cols[1] === target[0]) {
        matchedIdx = j;
        flip = 1;
        break;
      }
    }

    if (matchedIdx === -1) {
      errors.push(
        `Edge piece at ${SOLVED_EDGES[i].join('')} has an impossible color pair (${cols.map((x) => CUBE_COLOR_META[state[x][4]].name).join(' & ')}).`,
      );
    } else if (seenEdges.has(matchedIdx)) {
      errors.push(
        `Duplicate edge piece detected (${SOLVED_EDGES[matchedIdx].join('')}). Check adjacent edge stickers.`,
      );
    } else {
      seenEdges.add(matchedIdx);
      edgePerm.push(matchedIdx);
      edgeFlipSum += flip;
    }
  }

  if (errors.length === 0) {
    if (cornerTwistSum % 3 !== 0) {
      errors.push(
        'Corner twist parity is invalid (one corner appears twisted relative to the rest). Check corner stickers or rotate a face.',
      );
    }
    if (edgeFlipSum % 2 !== 0) {
      errors.push(
        'Edge flip parity is invalid (an odd number of edges are flipped). Check edge stickers or face orientation.',
      );
    }
    if (permutationParity(cornerPerm) !== permutationParity(edgePerm)) {
      errors.push(
        'Permutation parity mismatch (two pieces appear swapped). This cube state cannot be solved without reassembling or correcting sticker colors.',
      );
    }
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
    colorCounts,
    faceletString: errors.length === 0 ? faceletString : null,
  };
}

/**
 * Given 6 uploads assigned to U, R, F, D, L, B, automatically tests all 4^6 = 4096
 * 90-degree rotation combinations to find the exact physical orientation of each face.
 */
export function autoOrientFaceMap(
  rawFaces: CubeStateMap,
): {
  orientedFaces: CubeStateMap;
  rotations: Record<FaceId, 0 | 1 | 2 | 3>;
  foundValid: boolean;
  distinctValidCount: number;
} {
  // Fast pre-check: total color counts must each equal 9 before brute-forcing 4096 rotations
  const counts: Record<CubeColor, number> = { W: 0, Y: 0, R: 0, O: 0, B: 0, G: 0 };
  for (const f of FACE_ORDER) {
    for (const c of rawFaces[f]) counts[c]++;
  }
  if (ALL_COLORS.some((c) => counts[c] !== 9)) {
    return {
      orientedFaces: rawFaces,
      rotations: { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 },
      foundValid: false,
      distinctValidCount: 0,
    };
  }

  const rotatedOptions: Record<FaceId, CubeColor[][]> = {
    U: [0, 1, 2, 3].map((r) => rotateFaceGridCW(rawFaces.U, r)),
    R: [0, 1, 2, 3].map((r) => rotateFaceGridCW(rawFaces.R, r)),
    F: [0, 1, 2, 3].map((r) => rotateFaceGridCW(rawFaces.F, r)),
    D: [0, 1, 2, 3].map((r) => rotateFaceGridCW(rawFaces.D, r)),
    L: [0, 1, 2, 3].map((r) => rotateFaceGridCW(rawFaces.L, r)),
    B: [0, 1, 2, 3].map((r) => rotateFaceGridCW(rawFaces.B, r)),
  };

  let bestRotations: Record<FaceId, 0 | 1 | 2 | 3> | null = null;
  let bestWeight = Infinity;
  const distinctStrings = new Set<string>();

  for (let rU = 0; rU < 4; rU++) {
    for (let rR = 0; rR < 4; rR++) {
      for (let rF = 0; rF < 4; rF++) {
        for (let rD = 0; rD < 4; rD++) {
          for (let rL = 0; rL < 4; rL++) {
            for (let rB = 0; rB < 4; rB++) {
              const candidate: CubeStateMap = {
                U: rotatedOptions.U[rU],
                R: rotatedOptions.R[rR],
                F: rotatedOptions.F[rF],
                D: rotatedOptions.D[rD],
                L: rotatedOptions.L[rL],
                B: rotatedOptions.B[rB],
              };

              const res = validateCubeState(candidate);
              if (res.valid && res.faceletString) {
                distinctStrings.add(res.faceletString);
                const weight = rU + rR + rF + rD + rL + rB;
                if (weight < bestWeight) {
                  bestWeight = weight;
                  bestRotations = {
                    U: rU as 0 | 1 | 2 | 3,
                    R: rR as 0 | 1 | 2 | 3,
                    F: rF as 0 | 1 | 2 | 3,
                    D: rD as 0 | 1 | 2 | 3,
                    L: rL as 0 | 1 | 2 | 3,
                    B: rB as 0 | 1 | 2 | 3,
                  };
                }
              }
            }
          }
        }
      }
    }
  }

  if (!bestRotations) {
    return {
      orientedFaces: rawFaces,
      rotations: { U: 0, R: 0, F: 0, D: 0, L: 0, B: 0 },
      foundValid: false,
      distinctValidCount: 0,
    };
  }

  return {
    orientedFaces: {
      U: rotatedOptions.U[bestRotations.U],
      R: rotatedOptions.R[bestRotations.R],
      F: rotatedOptions.F[bestRotations.F],
      D: rotatedOptions.D[bestRotations.D],
      L: rotatedOptions.L[bestRotations.L],
      B: rotatedOptions.B[bestRotations.B],
    },
    rotations: bestRotations,
    foundValid: true,
    distinctValidCount: distinctStrings.size,
  };
}

export function buildCubeStateFromUploads(uploads: AnalyzedUpload[]): {
  state: CubeStateMap | null;
  missingFaces: FaceId[];
  duplicateFaces: FaceId[];
} {
  const byFace: Partial<Record<FaceId, AnalyzedUpload[]>> = {};
  for (const u of uploads) {
    if (!u.error && u.assignedFace && u.stickers.length === 9) {
      byFace[u.assignedFace] = byFace[u.assignedFace] || [];
      byFace[u.assignedFace]!.push(u);
    }
  }

  const missingFaces: FaceId[] = [];
  const duplicateFaces: FaceId[] = [];
  for (const f of FACE_ORDER) {
    const list = byFace[f] || [];
    if (list.length === 0) missingFaces.push(f);
    if (list.length > 1) duplicateFaces.push(f);
  }

  if (missingFaces.length > 0 || duplicateFaces.length > 0) {
    return { state: null, missingFaces, duplicateFaces };
  }

  const state = {} as CubeStateMap;
  for (const f of FACE_ORDER) {
    const u = byFace[f]![0];
    const baseColors = u.stickers.map((s) => s.color);
    state[f] = rotateFaceGridCW(baseColors, u.rotationSteps);
  }

  return { state, missingFaces: [], duplicateFaces: [] };
}

export function explainMove(notation: string, index: number, state: CubeStateMap): SolutionStep {
  const face = notation[0] as FaceId;
  const mod = notation.slice(1);
  const direction: 'CW' | 'CCW' | 'DOUBLE' =
    mod === "'" ? 'CCW' : mod === '2' ? 'DOUBLE' : 'CW';
  const degrees = direction === 'DOUBLE' ? 180 : 90;

  const centerColor = state[face][4];
  const faceColorName = CUBE_COLOR_META[centerColor].name;

  const faceLabelMap: Record<FaceId, string> = {
    U: 'Top (Up)',
    D: 'Bottom (Down)',
    R: 'Right',
    L: 'Left',
    F: 'Front',
    B: 'Back',
  };

  const turnText =
    direction === 'DOUBLE'
      ? '180° (half turn)'
      : direction === 'CW'
        ? '90° clockwise (looking directly at that face)'
        : '90° counter-clockwise (looking directly at that face)';

  const intuitiveCue: Record<string, string> = {
    R: 'Push the right side away from you.',
    "R'": 'Pull the right side toward you.',
    R2: 'Rotate the right side a half turn.',
    L: 'Pull the left side toward you.',
    "L'": 'Push the left side away from you.',
    L2: 'Rotate the left side a half turn.',
    U: 'Turn the top layer to the left.',
    "U'": 'Turn the top layer to the right.',
    U2: 'Rotate the top layer a half turn.',
    D: 'Turn the bottom layer to the right.',
    "D'": 'Turn the bottom layer to the left.',
    D2: 'Rotate the bottom layer a half turn.',
    F: 'Turn the front face clockwise.',
    "F'": 'Turn the front face counter-clockwise.',
    F2: 'Rotate the front face a half turn.',
    B: 'Turn the back face clockwise (from behind).',
    "B'": 'Turn the back face counter-clockwise (from behind).',
    B2: 'Rotate the back face a half turn.',
  };

  return {
    index,
    notation,
    face,
    direction,
    degrees,
    faceColorName,
    explanation: `Turn the ${faceLabelMap[face]} (${faceColorName} center) face ${turnText}. ${intuitiveCue[notation] || ''}`,
  };
}

export function solveCubeState(state: CubeStateMap): {
  valid: boolean;
  errors: string[];
  moves: string[];
  steps: SolutionStep[];
  faceletString: string | null;
} {
  const validation = validateCubeState(state);
  if (!validation.valid || !validation.faceletString) {
    return {
      valid: false,
      errors: validation.errors,
      moves: [],
      steps: [],
      faceletString: null,
    };
  }

  ensureSolverInitialized();
  const cube = Cube.fromString(validation.faceletString);
  if (cube.isSolved()) {
    return {
      valid: true,
      errors: [],
      moves: [],
      steps: [],
      faceletString: validation.faceletString,
    };
  }

  const rawSolution = cube.solve();
  const moves = rawSolution.trim() ? rawSolution.trim().split(/\s+/) : [];
  const steps = moves.map((m, idx) => explainMove(m, idx, state));

  return {
    valid: true,
    errors: [],
    moves,
    steps,
    faceletString: validation.faceletString,
  };
}

export function applyMovesToState(state: CubeStateMap, moves: string[]): CubeStateMap {
  const { faceletString } = cubeStateToFaceletString(state);
  if (!faceletString) return state;

  const faceToColor: Record<FaceId, CubeColor> = {
    U: state.U[4],
    R: state.R[4],
    F: state.F[4],
    D: state.D[4],
    L: state.L[4],
    B: state.B[4],
  };

  const cube = Cube.fromString(faceletString);
  if (moves.length > 0) {
    cube.move(moves.join(' '));
  }
  const nextStr = cube.asString();
  const nextState = {} as CubeStateMap;
  FACE_ORDER.forEach((face, idx) => {
    const slice = nextStr.slice(idx * 9, (idx + 1) * 9).split('') as FaceId[];
    nextState[face] = slice.map((f) => faceToColor[f]);
  });
  return nextState;
}

export function generateRandomScramble(moveCount = 20): {
  scrambleMoves: string[];
  scrambledState: CubeStateMap;
} {
  const faces: FaceId[] = ['U', 'R', 'F', 'D', 'L', 'B'];
  const mods = ['', "'", '2'];
  const opposite: Record<FaceId, FaceId> = {
    U: 'D',
    D: 'U',
    R: 'L',
    L: 'R',
    F: 'B',
    B: 'F',
  };

  const scrambleMoves: string[] = [];
  let prevFace: FaceId | null = null;
  let prevPrevFace: FaceId | null = null;

  for (let i = 0; i < moveCount; i++) {
    const allowed = faces.filter(
      (f) => f !== prevFace && !(prevFace && opposite[prevFace] === f && prevPrevFace === f),
    );
    const face = allowed[Math.floor(Math.random() * allowed.length)];
    const mod = mods[Math.floor(Math.random() * mods.length)];
    scrambleMoves.push(`${face}${mod}`);
    prevPrevFace = prevFace;
    prevFace = face;
  }

  const solved = createSolvedCubeState();
  const scrambledState = applyMovesToState(solved, scrambleMoves);
  return { scrambleMoves, scrambledState };
}

export function invertMove(notation: string): string {
  const face = notation[0];
  const mod = notation.slice(1);
  if (mod === "'") return face;
  if (mod === '2') return `${face}2`;
  return `${face}'`;
}
