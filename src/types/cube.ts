export type CubeColor = 'W' | 'Y' | 'R' | 'O' | 'B' | 'G';
export type FaceId = 'U' | 'R' | 'F' | 'D' | 'L' | 'B';

export interface LabColor {
  L: number;
  a: number;
  b: number;
}

export interface HsvColor {
  h: number; // 0-360
  s: number; // 0-1
  v: number; // 0-1
}

export interface StickerSample {
  index: number; // 0..8 row-major in rectified face
  color: CubeColor;
  confidence: number; // 0..1
  lab: LabColor;
  hsv: HsvColor;
  rgb: [number, number, number];
  glareRatio: number;
}

export interface Point2D {
  x: number;
  y: number;
}

export interface AnalyzedUpload {
  id: string;
  fileName: string;
  originalDataUrl: string;
  rectifiedDataUrl: string;
  quad: [Point2D, Point2D, Point2D, Point2D];
  quadScore: number;
  stickers: StickerSample[];
  assignedFace: FaceId | null;
  rotationSteps: 0 | 1 | 2 | 3; // clockwise 90-deg steps applied to match cube
  manuallyEdited: boolean;
  error?: string;
}

export type CubeStateMap = Record<FaceId, CubeColor[]>;

export interface CubeValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
  colorCounts: Record<CubeColor, number>;
  faceletString: string | null;
  ambiguousOrientations?: number;
}

export interface SolutionStep {
  index: number;
  notation: string;
  face: FaceId;
  direction: 'CW' | 'CCW' | 'DOUBLE';
  degrees: number;
  explanation: string;
  faceColorName: string;
}

export interface SolveHistoryEntry {
  id: string;
  timestamp: number;
  moves: string[];
  moveCount: number;
  faceletString: string;
  source: 'camera' | 'scramble' | 'manual';
  elapsedMs?: number;
}

export const CUBE_COLOR_META: Record<
  CubeColor,
  {
    name: string;
    face: FaceId;
    faceName: string;
    hex: string;
    borderHex: string;
    textOnColor: string;
    idealLab: LabColor;
  }
> = {
  W: {
    name: 'White',
    face: 'U',
    faceName: 'Up (Top)',
    hex: '#F8FAFC',
    borderHex: '#CBD5E1',
    textOnColor: '#0F172A',
    idealLab: { L: 95, a: 0, b: 2 },
  },
  Y: {
    name: 'Yellow',
    face: 'D',
    faceName: 'Down (Bottom)',
    hex: '#FACC15',
    borderHex: '#CA8A04',
    textOnColor: '#0F172A',
    idealLab: { L: 86, a: -4, b: 78 },
  },
  R: {
    name: 'Red',
    face: 'R',
    faceName: 'Right',
    hex: '#DC2626',
    borderHex: '#991B1B',
    textOnColor: '#FFFFFF',
    idealLab: { L: 46, a: 62, b: 42 },
  },
  O: {
    name: 'Orange',
    face: 'L',
    faceName: 'Left',
    hex: '#F97316',
    borderHex: '#C2410C',
    textOnColor: '#FFFFFF',
    idealLab: { L: 64, a: 45, b: 64 },
  },
  B: {
    name: 'Blue',
    face: 'B',
    faceName: 'Back',
    hex: '#2563EB',
    borderHex: '#1D4ED8',
    textOnColor: '#FFFFFF',
    idealLab: { L: 42, a: 14, b: -58 },
  },
  G: {
    name: 'Green',
    face: 'F',
    faceName: 'Front',
    hex: '#16A34A',
    borderHex: '#15803D',
    textOnColor: '#FFFFFF',
    idealLab: { L: 58, a: -50, b: 40 },
  },
};

export const FACE_ORDER: FaceId[] = ['U', 'R', 'F', 'D', 'L', 'B'];
export const ALL_COLORS: CubeColor[] = ['W', 'Y', 'R', 'O', 'B', 'G'];
