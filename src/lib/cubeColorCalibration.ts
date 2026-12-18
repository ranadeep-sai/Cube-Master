import {
  ALL_COLORS,
  AnalyzedUpload,
  CUBE_COLOR_META,
  CubeColor,
  FaceId,
  HsvColor,
  LabColor,
  StickerSample,
} from '../types/cube';

export function rgbToLab(r: number, g: number, b: number): LabColor {
  let sr = r / 255;
  let sg = g / 255;
  let sb = b / 255;

  sr = sr > 0.04045 ? Math.pow((sr + 0.055) / 1.055, 2.4) : sr / 12.92;
  sg = sg > 0.04045 ? Math.pow((sg + 0.055) / 1.055, 2.4) : sg / 12.92;
  sb = sb > 0.04045 ? Math.pow((sb + 0.055) / 1.055, 2.4) : sb / 12.92;

  const x = (sr * 0.4124564 + sg * 0.3575761 + sb * 0.1804375) / 0.95047;
  const y = (sr * 0.2126729 + sg * 0.7151522 + sb * 0.072175) / 1.0;
  const z = (sr * 0.0193339 + sg * 0.119192 + sb * 0.9503041) / 1.08883;

  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);

  return {
    L: 116 * fy - 16,
    a: 500 * (fx - fy),
    b: 200 * (fy - fz),
  };
}

export function rgbToHsv(r: number, g: number, b: number): HsvColor {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const d = max - min;

  let h = 0;
  if (d > 1e-5) {
    if (max === rn) h = ((gn - bn) / d) % 6;
    else if (max === gn) h = (bn - rn) / d + 2;
    else h = (rn - gn) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  const s = max === 0 ? 0 : d / max;
  return { h, s, v: max };
}

export function labChroma(lab: LabColor): number {
  return Math.hypot(lab.a, lab.b);
}

export function deltaE94(c1: LabColor, c2: LabColor): number {
  const dL = c1.L - c2.L;
  const C1 = Math.hypot(c1.a, c1.b);
  const C2 = Math.hypot(c2.a, c2.b);
  const dC = C1 - C2;
  const da = c1.a - c2.a;
  const db = c1.b - c2.b;
  const dH2 = Math.max(0, da * da + db * db - dC * dC);
  const dH = Math.sqrt(dH2);

  const SL = 1;
  const SC = 1 + 0.045 * C1;
  const SH = 1 + 0.015 * C1;

  return Math.hypot(dL / SL, dC / SC, dH / SH);
}

function circularHueDiff(h1: number, h2: number): number {
  const diff = Math.abs(h1 - h2);
  return Math.min(diff, 360 - diff);
}

const IDEAL_HUE: Record<CubeColor, { h: number; sMin: number }> = {
  W: { h: 0, sMin: 0 },
  Y: { h: 52, sMin: 0.32 },
  R: { h: 3, sMin: 0.45 },
  O: { h: 24, sMin: 0.45 },
  G: { h: 132, sMin: 0.35 },
  B: { h: 218, sMin: 0.4 },
};

export function perceptualColorCost(
  lab: LabColor,
  hsv: HsvColor,
  targetColor: CubeColor,
  protoLab: LabColor,
  protoHsv?: HsvColor,
): number {
  const de = deltaE94(lab, protoLab);
  const chroma = labChroma(lab);

  if (targetColor === 'W') {
    // White has low saturation and low chroma; heavily penalize vivid chromatic pixels
    const chromaPenalty = chroma * 1.45 + hsv.s * 65;
    const darkPenalty = Math.max(0, 62 - lab.L) * 0.9;
    return de * 0.65 + chromaPenalty + darkPenalty;
  }

  // Chromatic colors should not match near-achromatic pixels
  const lowSatPenalty = hsv.s < 0.22 ? (0.22 - hsv.s) * 180 : 0;
  const refHue = protoHsv ? protoHsv.h : IDEAL_HUE[targetColor].h;
  const hueDiff = circularHueDiff(hsv.h, refHue);

  // Hue weight scales with saturation so low-saturation shadows don't explode
  const hueWeight = hsv.s > 0.25 ? 0.9 : 0.25;

  // Specific safeguard separating Red vs Orange vs Yellow
  let extraPenalty = 0;
  if (targetColor === 'R' && hsv.h > 16 && hsv.h < 70) {
    extraPenalty += (hsv.h - 16) * 1.6;
  }
  if (targetColor === 'O' && (hsv.h < 10 || hsv.h > 348)) {
    extraPenalty += 22;
  }
  if (targetColor === 'Y' && (hsv.h < 34 || hsv.h > 85)) {
    extraPenalty += 24;
  }

  return de + hueDiff * hueWeight + lowSatPenalty + extraPenalty;
}

export function classifyStickerSingleFace(
  lab: LabColor,
  hsv: HsvColor,
): { color: CubeColor; confidence: number } {
  const scores = ALL_COLORS.map((c) => ({
    color: c,
    cost: perceptualColorCost(lab, hsv, c, CUBE_COLOR_META[c].idealLab),
  })).sort((a, b) => a.cost - b.cost);

  const best = scores[0];
  const second = scores[1];
  const margin = second.cost - best.cost;
  const confidence = Math.max(0.15, Math.min(0.99, margin / (best.cost + 18)));
  return { color: best.color, confidence };
}

function generatePermutations<T>(arr: T[]): T[][] {
  if (arr.length <= 1) return [arr];
  const res: T[][] = [];
  for (let i = 0; i < arr.length; i++) {
    const rest = [...arr.slice(0, i), ...arr.slice(i + 1)];
    for (const p of generatePermutations(rest)) {
      res.push([arr[i], ...p]);
    }
  }
  return res;
}

const ALL_COLOR_PERMUTATIONS = generatePermutations(ALL_COLORS);

export function assignCentersOptimal(
  centers: { lab: LabColor; hsv: HsvColor }[],
): CubeColor[] {
  if (centers.length !== 6) {
    return centers.map((c) => classifyStickerSingleFace(c.lab, c.hsv).color);
  }

  let bestPerm = ALL_COLORS;
  let bestTotalCost = Infinity;

  for (const perm of ALL_COLOR_PERMUTATIONS) {
    let total = 0;
    for (let i = 0; i < 6; i++) {
      const target = perm[i];
      total += perceptualColorCost(
        centers[i].lab,
        centers[i].hsv,
        target,
        CUBE_COLOR_META[target].idealLab,
      );
      if (total >= bestTotalCost) break;
    }
    if (total < bestTotalCost) {
      bestTotalCost = total;
      bestPerm = perm;
    }
  }

  return bestPerm;
}

export function recalibrateUploadsWithJointCenters(
  uploads: AnalyzedUpload[],
): AnalyzedUpload[] {
  const validUploads = uploads.filter((u) => !u.error && u.stickers.length === 9);
  if (validUploads.length !== 6) {
    return uploads;
  }

  const centerSamples = validUploads.map((u) => u.stickers[4]);
  const assignedCenterColors = assignCentersOptimal(
    centerSamples.map((s) => ({ lab: s.lab, hsv: s.hsv })),
  );

  // Build lighting-adapted prototypes from the 6 center stickers blended with ideal priors
  const prototypes: Record<CubeColor, { lab: LabColor; hsv: HsvColor }> = {} as Record<
    CubeColor,
    { lab: LabColor; hsv: HsvColor }
  >;

  validUploads.forEach((upload, idx) => {
    const color = assignedCenterColors[idx];
    const measured = upload.stickers[4];
    const ideal = CUBE_COLOR_META[color].idealLab;
    // 78% measured lighting-adapted center + 22% ideal anchor to prevent extreme skew
    prototypes[color] = {
      lab: {
        L: measured.lab.L * 0.78 + ideal.L * 0.22,
        a: measured.lab.a * 0.78 + ideal.a * 0.22,
        b: measured.lab.b * 0.78 + ideal.b * 0.22,
      },
      hsv: measured.hsv,
    };
  });

  return uploads.map((upload) => {
    const validIdx = validUploads.findIndex((v) => v.id === upload.id);
    if (validIdx === -1) return upload;

    const assignedCenterColor = assignedCenterColors[validIdx];
    const mappedFace: FaceId = CUBE_COLOR_META[assignedCenterColor].face;

    if (upload.manuallyEdited) {
      return {
        ...upload,
        assignedFace: upload.assignedFace ?? mappedFace,
      };
    }

    const recalibratedStickers: StickerSample[] = upload.stickers.map((sticker, sIdx) => {
      if (sIdx === 4) {
        return {
          ...sticker,
          color: assignedCenterColor,
          confidence: Math.max(sticker.confidence, 0.92),
        };
      }

      const ranked = ALL_COLORS.map((c) => ({
        color: c,
        cost: perceptualColorCost(
          sticker.lab,
          sticker.hsv,
          c,
          prototypes[c].lab,
          prototypes[c].hsv,
        ),
      })).sort((a, b) => a.cost - b.cost);

      const best = ranked[0];
      const second = ranked[1];
      const margin = second.cost - best.cost;
      let confidence = Math.max(0.15, Math.min(0.99, margin / (best.cost + 14)));
      if (sticker.glareRatio > 0.38) {
        confidence = Math.min(confidence, 0.55);
      }

      return {
        ...sticker,
        color: best.color,
        confidence,
      };
    });

    return {
      ...upload,
      stickers: recalibratedStickers,
      assignedFace: mappedFace,
    };
  });
}
