import {
  AnalyzedUpload,
  CUBE_COLOR_META,
  CubeColor,
  Point2D,
  StickerSample,
} from '../types/cube';
import {
  classifyStickerSingleFace,
  rgbToHsv,
  rgbToLab,
} from './cubeColorCalibration';

function loadImageFromSource(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Unable to decode image file.'));
    img.src = src;
  });
}

function fileToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('Failed to read image file.'));
    reader.readAsDataURL(file);
  });
}

function solveLinearSystem(A: number[][], b: number[]): number[] {
  const n = b.length;
  const M = A.map((row, i) => [...row, b[i]]);

  for (let col = 0; col < n; col++) {
    let pivot = col;
    for (let row = col + 1; row < n; row++) {
      if (Math.abs(M[row][col]) > Math.abs(M[pivot][col])) {
        pivot = row;
      }
    }
    [M[col], M[pivot]] = [M[pivot], M[col]];

    const div = M[col][col] || 1e-9;
    for (let j = col; j <= n; j++) M[col][j] /= div;

    for (let row = 0; row < n; row++) {
      if (row === col) continue;
      const factor = M[row][col];
      for (let j = col; j <= n; j++) {
        M[row][j] -= factor * M[col][j];
      }
    }
  }
  return M.map((row) => row[n]);
}

function computeHomography(
  src: [Point2D, Point2D, Point2D, Point2D],
  dst: [Point2D, Point2D, Point2D, Point2D],
): number[] {
  const A: number[][] = [];
  const b: number[] = [];

  for (let i = 0; i < 4; i++) {
    const { x, y } = src[i];
    const { x: u, y: v } = dst[i];
    A.push([x, y, 1, 0, 0, 0, -u * x, -u * y]);
    b.push(u);
    A.push([0, 0, 0, x, y, 1, -v * x, -v * y]);
    b.push(v);
  }

  const h = solveLinearSystem(A, b);
  return [h[0], h[1], h[2], h[3], h[4], h[5], h[6], h[7], 1];
}

function applyHomography(H: number[], x: number, y: number): Point2D {
  const w = H[6] * x + H[7] * y + H[8] || 1e-9;
  return {
    x: (H[0] * x + H[1] * y + H[2]) / w,
    y: (H[3] * x + H[4] * y + H[5]) / w,
  };
}

function orderQuadCorners(pts: Point2D[]): [Point2D, Point2D, Point2D, Point2D] {
  const cx = pts.reduce((s, p) => s + p.x, 0) / pts.length;
  const cy = pts.reduce((s, p) => s + p.y, 0) / pts.length;

  const sorted = [...pts].sort(
    (a, b) => Math.atan2(a.y - cy, a.x - cx) - Math.atan2(b.y - cy, b.x - cx),
  );

  // Rotate array so top-left (smallest x + y) is first
  let tlIdx = 0;
  let minSum = Infinity;
  for (let i = 0; i < sorted.length; i++) {
    const sum = sorted[i].x + sorted[i].y;
    if (sum < minSum) {
      minSum = sum;
      tlIdx = i;
    }
  }

  const ordered: Point2D[] = [];
  for (let i = 0; i < 4; i++) {
    ordered.push(sorted[(tlIdx + i) % 4]);
  }
  return [ordered[0], ordered[1], ordered[2], ordered[3]];
}

function convexHull(points: Point2D[]): Point2D[] {
  if (points.length <= 3) return points;
  const pts = [...points].sort((a, b) => (a.x === b.x ? a.y - b.y : a.x - b.x));
  const cross = (o: Point2D, a: Point2D, b: Point2D) =>
    (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);

  const lower: Point2D[] = [];
  for (const p of pts) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], p) <= 0) {
      lower.pop();
    }
    lower.push(p);
  }

  const upper: Point2D[] = [];
  for (let i = pts.length - 1; i >= 0; i--) {
    const p = pts[i];
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], p) <= 0) {
      upper.pop();
    }
    upper.push(p);
  }

  lower.pop();
  upper.pop();
  return [...lower, ...upper];
}

function minAreaBoundingQuad(hull: Point2D[]): [Point2D, Point2D, Point2D, Point2D] {
  if (hull.length < 3) {
    return [
      { x: 0, y: 0 },
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 0, y: 1 },
    ];
  }

  let minArea = Infinity;
  let bestQuad: [Point2D, Point2D, Point2D, Point2D] = [hull[0], hull[0], hull[0], hull[0]];

  for (let i = 0; i < hull.length; i++) {
    const p1 = hull[i];
    const p2 = hull[(i + 1) % hull.length];
    const dx = p2.x - p1.x;
    const dy = p2.y - p1.y;
    const len = Math.hypot(dx, dy);
    if (len < 1e-6) continue;

    const ux = dx / len;
    const uy = dy / len;
    const vx = -uy;
    const vy = ux;

    let minU = Infinity;
    let maxU = -Infinity;
    let minV = Infinity;
    let maxV = -Infinity;

    for (const p of hull) {
      const pu = p.x * ux + p.y * uy;
      const pv = p.x * vx + p.y * vy;
      if (pu < minU) minU = pu;
      if (pu > maxU) maxU = pu;
      if (pv < minV) minV = pv;
      if (pv > maxV) maxV = pv;
    }

    const area = (maxU - minU) * (maxV - minV);
    if (area < minArea) {
      minArea = area;
      bestQuad = orderQuadCorners([
        { x: minU * ux + minV * vx, y: minU * uy + minV * vy },
        { x: maxU * ux + minV * vx, y: maxU * uy + minV * vy },
        { x: maxU * ux + maxV * vx, y: maxU * uy + maxV * vy },
        { x: minU * ux + maxV * vx, y: minU * uy + maxV * vy },
      ]);
    }
  }
  return bestQuad;
}

function pointLineDist(p: Point2D, a: Point2D, b: Point2D): number {
  const num = Math.abs((b.y - a.y) * p.x - (b.x - a.x) * p.y + b.x * a.y - b.y * a.x);
  const den = Math.hypot(b.y - a.y, b.x - a.x) || 1e-9;
  return num / den;
}

function rdpClosedPolygon(pts: Point2D[], epsilon: number): Point2D[] {
  if (pts.length <= 4) return pts;
  const rdp = (slice: Point2D[]): Point2D[] => {
    if (slice.length <= 2) return slice;
    let maxD = 0;
    let idx = 0;
    for (let i = 1; i < slice.length - 1; i++) {
      const d = pointLineDist(slice[i], slice[0], slice[slice.length - 1]);
      if (d > maxD) {
        maxD = d;
        idx = i;
      }
    }
    if (maxD > epsilon) {
      const left = rdp(slice.slice(0, idx + 1));
      const right = rdp(slice.slice(idx));
      return [...left.slice(0, -1), ...right];
    }
    return [slice[0], slice[slice.length - 1]];
  };

  // Split at two farthest points on hull
  let maxDist = 0;
  let i1 = 0;
  let i2 = Math.floor(pts.length / 2);
  for (let i = 0; i < pts.length; i++) {
    for (let j = i + 1; j < pts.length; j++) {
      const d = Math.hypot(pts[i].x - pts[j].x, pts[i].y - pts[j].y);
      if (d > maxDist) {
        maxDist = d;
        i1 = i;
        i2 = j;
      }
    }
  }
  const rotated = [...pts.slice(i1), ...pts.slice(0, i1)];
  const splitIdx = (i2 - i1 + pts.length) % pts.length;
  const firstHalf = rdp(rotated.slice(0, splitIdx + 1));
  const secondHalf = rdp([...rotated.slice(splitIdx), rotated[0]]);
  return [...firstHalf.slice(0, -1), ...secondHalf.slice(0, -1)];
}

function warpAndExtractPatch(
  srcData: Uint8ClampedArray,
  srcW: number,
  srcH: number,
  quad: [Point2D, Point2D, Point2D, Point2D],
  outSize: number,
): Uint8ClampedArray {
  const dstCorners: [Point2D, Point2D, Point2D, Point2D] = [
    { x: 0, y: 0 },
    { x: outSize - 1, y: 0 },
    { x: outSize - 1, y: outSize - 1 },
    { x: 0, y: outSize - 1 },
  ];
  const H = computeHomography(dstCorners, quad);
  const out = new Uint8ClampedArray(outSize * outSize * 4);

  for (let y = 0; y < outSize; y++) {
    for (let x = 0; x < outSize; x++) {
      const p = applyHomography(H, x, y);
      const sx = Math.max(0, Math.min(srcW - 1.001, p.x));
      const sy = Math.max(0, Math.min(srcH - 1.001, p.y));

      const x0 = Math.floor(sx);
      const y0 = Math.floor(sy);
      const x1 = x0 + 1;
      const y1 = y0 + 1;
      const fx = sx - x0;
      const fy = sy - y0;

      const idx00 = (y0 * srcW + x0) * 4;
      const idx10 = (y0 * srcW + x1) * 4;
      const idx01 = (y1 * srcW + x0) * 4;
      const idx11 = (y1 * srcW + x1) * 4;
      const outIdx = (y * outSize + x) * 4;

      for (let c = 0; c < 3; c++) {
        const v0 = srcData[idx00 + c] * (1 - fx) + srcData[idx10 + c] * fx;
        const v1 = srcData[idx01 + c] * (1 - fx) + srcData[idx11 + c] * fx;
        out[outIdx + c] = Math.round(v0 * (1 - fy) + v1 * fy);
      }
      out[outIdx + 3] = 255;
    }
  }
  return out;
}

function scoreGridQuality(rectified: Uint8ClampedArray, size: number): number {
  const cell = size / 3;
  let cellHomogeneityScore = 0;
  let borderContrastScore = 0;

  // Measure low variance inside sticker cores + high contrast or dark gap at 1/3 and 2/3 lines
  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const xStart = Math.floor((col + 0.28) * cell);
      const xEnd = Math.floor((col + 0.72) * cell);
      const yStart = Math.floor((row + 0.28) * cell);
      const yEnd = Math.floor((row + 0.72) * cell);

      let sumR = 0;
      let sumG = 0;
      let sumB = 0;
      let count = 0;

      for (let y = yStart; y < yEnd; y += 2) {
        for (let x = xStart; x < xEnd; x += 2) {
          const i = (y * size + x) * 4;
          sumR += rectified[i];
          sumG += rectified[i + 1];
          sumB += rectified[i + 2];
          count++;
        }
      }
      const meanR = sumR / Math.max(1, count);
      const meanG = sumG / Math.max(1, count);
      const meanB = sumB / Math.max(1, count);

      let varSum = 0;
      for (let y = yStart; y < yEnd; y += 2) {
        for (let x = xStart; x < xEnd; x += 2) {
          const i = (y * size + x) * 4;
          varSum +=
            Math.abs(rectified[i] - meanR) +
            Math.abs(rectified[i + 1] - meanG) +
            Math.abs(rectified[i + 2] - meanB);
        }
      }
      const avgDev = varSum / Math.max(1, count * 3);
      cellHomogeneityScore += Math.max(0, 40 - avgDev);
    }
  }

  // Check border darkness / gradient along 1/3 and 2/3 grid lines
  const lines = [Math.floor(size / 3), Math.floor((2 * size) / 3)];
  let lineSamples = 0;
  let lineEdgeSum = 0;
  for (const pos of lines) {
    for (let k = Math.floor(size * 0.1); k < Math.floor(size * 0.9); k += 3) {
      // Horizontal line at y = pos
      const iUp = ((pos - 6) * size + k) * 4;
      const iOn = (pos * size + k) * 4;
      const iDn = ((pos + 6) * size + k) * 4;
      const lumUp = (rectified[iUp] + rectified[iUp + 1] + rectified[iUp + 2]) / 3;
      const lumOn = (rectified[iOn] + rectified[iOn + 1] + rectified[iOn + 2]) / 3;
      const lumDn = (rectified[iDn] + rectified[iDn + 1] + rectified[iDn + 2]) / 3;
      lineEdgeSum += Math.max(0, (lumUp + lumDn) / 2 - lumOn) + Math.abs(lumUp - lumDn) * 0.4;

      // Vertical line at x = pos
      const jLt = (k * size + (pos - 6)) * 4;
      const jOn = (k * size + pos) * 4;
      const jRt = (k * size + (pos + 6)) * 4;
      const lumLt = (rectified[jLt] + rectified[jLt + 1] + rectified[jLt + 2]) / 3;
      const lumVOn = (rectified[jOn] + rectified[jOn + 1] + rectified[jOn + 2]) / 3;
      const lumRt = (rectified[jRt] + rectified[jRt + 1] + rectified[jRt + 2]) / 3;
      lineEdgeSum += Math.max(0, (lumLt + lumRt) / 2 - lumVOn) + Math.abs(lumLt - lumRt) * 0.4;
      lineSamples += 2;
    }
  }
  borderContrastScore = (lineEdgeSum / Math.max(1, lineSamples)) * 4.5;

  return cellHomogeneityScore + borderContrastScore;
}

function detectCandidateQuads(
  data: Uint8ClampedArray,
  w: number,
  h: number,
): [Point2D, Point2D, Point2D, Point2D][] {
  const candidates: [Point2D, Point2D, Point2D, Point2D][] = [];
  const totalPixels = w * h;

  // Compute luminance & chroma saliency + Sobel edge magnitude
  const lum = new Float32Array(totalPixels);
  const sat = new Float32Array(totalPixels);
  for (let i = 0; i < totalPixels; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    lum[i] = 0.299 * r + 0.587 * g + 0.114 * b;
    const max = Math.max(r, g, b);
    const min = Math.min(r, g, b);
    sat[i] = max === 0 ? 0 : (max - min) / max;
  }

  const edge = new Float32Array(totalPixels);
  for (let y = 1; y < h - 1; y++) {
    for (let x = 1; x < w - 1; x++) {
      const gx =
        -lum[(y - 1) * w + (x - 1)] +
        lum[(y - 1) * w + (x + 1)] -
        2 * lum[y * w + (x - 1)] +
        2 * lum[y * w + (x + 1)] -
        lum[(y + 1) * w + (x - 1)] +
        lum[(y + 1) * w + (x + 1)];
      const gy =
        -lum[(y - 1) * w + (x - 1)] -
        2 * lum[(y - 1) * w + x] -
        lum[(y - 1) * w + (x + 1)] +
        lum[(y + 1) * w + (x - 1)] +
        2 * lum[(y + 1) * w + x] +
        lum[(y + 1) * w + (x + 1)];
      edge[y * w + x] = Math.hypot(gx, gy);
    }
  }

  // Build binary mask of cube-like features (vivid stickers OR crisp dark-bordered bright tiles)
  const mask = new Uint8Array(totalPixels);
  for (let y = 2; y < h - 2; y++) {
    for (let x = 2; x < w - 2; x++) {
      const idx = y * w + x;
      const isVivid = sat[idx] > 0.34 && lum[idx] > 42;
      const isCrispEdge = edge[idx] > 110;
      if (isVivid || isCrispEdge) {
        mask[idx] = 1;
      }
    }
  }

  // Morphological dilation (radius 3) to fuse stickers into a single face blob
  const dilated = new Uint8Array(totalPixels);
  const rad = 3;
  for (let y = rad; y < h - rad; y++) {
    for (let x = rad; x < w - rad; x++) {
      if (mask[y * w + x]) {
        for (let dy = -rad; dy <= rad; dy++) {
          for (let dx = -rad; dx <= rad; dx++) {
            dilated[(y + dy) * w + (x + dx)] = 1;
          }
        }
      }
    }
  }

  // Connected components BFS
  const visited = new Uint8Array(totalPixels);
  const queue = new Int32Array(totalPixels);
  const components: { points: Point2D[]; score: number }[] = [];

  for (let y = 0; y < h; y += 2) {
    for (let x = 0; x < w; x += 2) {
      const start = y * w + x;
      if (!dilated[start] || visited[start]) continue;

      let head = 0;
      let tail = 0;
      queue[tail++] = start;
      visited[start] = 1;

      const pts: Point2D[] = [];
      let minX = w;
      let maxX = 0;
      let minY = h;
      let maxY = 0;
      let vividCount = 0;

      while (head < tail) {
        const curr = queue[head++];
        const cx = curr % w;
        const cy = Math.floor(curr / w);
        if (cx % 2 === 0 && cy % 2 === 0) {
          pts.push({ x: cx, y: cy });
        }
        if (sat[curr] > 0.34) vividCount++;
        if (cx < minX) minX = cx;
        if (cx > maxX) maxX = cx;
        if (cy < minY) minY = cy;
        if (cy > maxY) maxY = cy;

        const neighbors = [curr - 1, curr + 1, curr - w, curr + w];
        for (const nb of neighbors) {
          if (nb >= 0 && nb < totalPixels && dilated[nb] && !visited[nb]) {
            visited[nb] = 1;
            queue[tail++] = nb;
          }
        }
      }

      const bw = maxX - minX + 1;
      const bh = maxY - minY + 1;
      const boxArea = bw * bh;
      const aspect = bw / Math.max(1, bh);

      if (
        boxArea > totalPixels * 0.04 &&
        boxArea < totalPixels * 0.96 &&
        aspect > 0.45 &&
        aspect < 2.2 &&
        pts.length >= 20
      ) {
        // Favor centered, square-ish, dense components
        const cx = (minX + maxX) / 2;
        const cy = (minY + maxY) / 2;
        const centerDist = Math.hypot(cx - w / 2, cy - h / 2) / Math.hypot(w / 2, h / 2);
        const fillRatio = tail / boxArea;
        const squareness = 1 - Math.abs(1 - Math.min(aspect, 1 / aspect));
        const score =
          (boxArea / totalPixels) * 1.4 +
          squareness * 0.9 +
          fillRatio * 0.7 +
          (vividCount / Math.max(1, tail)) * 0.6 -
          centerDist * 0.35;
        components.push({ points: pts, score });
      }
    }
  }

  components.sort((a, b) => b.score - a.score);

  for (const comp of components.slice(0, 2)) {
    const hull = convexHull(comp.points);
    const minRect = minAreaBoundingQuad(hull);
    candidates.push(minRect);

    // Also try RDP quadrilateral simplification on the convex hull
    const diag = Math.hypot(w, h);
    for (const epsFactor of [0.04, 0.065, 0.09]) {
      const simplified = rdpClosedPolygon(hull, diag * epsFactor);
      if (simplified.length === 4) {
        candidates.push(orderQuadCorners(simplified));
        break;
      }
    }
  }

  // Fallback centered square crops at 72% and 88% of min dimension (handles tightly framed cube photos)
  const minDim = Math.min(w, h);
  for (const frac of [0.72, 0.86]) {
    const half = (minDim * frac) / 2;
    const cx = w / 2;
    const cy = h / 2;
    candidates.push([
      { x: cx - half, y: cy - half },
      { x: cx + half, y: cy - half },
      { x: cx + half, y: cy + half },
      { x: cx - half, y: cy + half },
    ]);
  }

  return candidates;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0
    ? sorted[mid]
    : (sorted[mid - 1] + sorted[mid]) / 2;
}

function sampleStickersFromRectified(
  rectified: Uint8ClampedArray,
  size: number,
): StickerSample[] {
  const cell = size / 3;
  const stickers: StickerSample[] = [];

  for (let row = 0; row < 3; row++) {
    for (let col = 0; col < 3; col++) {
      const index = row * 3 + col;
      const xStart = Math.floor((col + 0.27) * cell);
      const xEnd = Math.floor((col + 0.73) * cell);
      const yStart = Math.floor((row + 0.27) * cell);
      const yEnd = Math.floor((row + 0.73) * cell);

      const pixels: { r: number; g: number; b: number; L: number; chroma: number }[] = [];
      let chromaticPixels = 0;

      for (let y = yStart; y < yEnd; y++) {
        for (let x = xStart; x < xEnd; x++) {
          const i = (y * size + x) * 4;
          const r = rectified[i];
          const g = rectified[i + 1];
          const b = rectified[i + 2];
          const lab = rgbToLab(r, g, b);
          const chroma = Math.hypot(lab.a, lab.b);
          if (chroma > 20) chromaticPixels++;
          pixels.push({ r, g, b, L: lab.L, chroma });
        }
      }

      const isMostlyChromatic = chromaticPixels > pixels.length * 0.35;
      let glareCount = 0;
      const filtered = pixels.filter((p) => {
        // Specular glare detection: bright low-chroma highlight inside a chromatic sticker
        const isGlare = isMostlyChromatic && p.L > 86 && p.chroma < 16;
        if (isGlare) glareCount++;
        return !isGlare;
      });

      const active = filtered.length > 10 ? filtered : pixels;
      const rMed = Math.round(median(active.map((p) => p.r)));
      const gMed = Math.round(median(active.map((p) => p.g)));
      const bMed = Math.round(median(active.map((p) => p.b)));

      const lab = rgbToLab(rMed, gMed, bMed);
      const hsv = rgbToHsv(rMed, gMed, bMed);
      const { color, confidence } = classifyStickerSingleFace(lab, hsv);
      const glareRatio = glareCount / Math.max(1, pixels.length);

      stickers.push({
        index,
        color,
        confidence: glareRatio > 0.35 ? Math.min(confidence, 0.56) : confidence,
        lab,
        hsv,
        rgb: [rMed, gMed, bMed],
        glareRatio,
      });
    }
  }

  return stickers;
}

export async function analyzeCubeFaceImage(
  fileOrUrl: File | string,
  fileNameOverride?: string,
): Promise<AnalyzedUpload> {
  const id = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  const fileName =
    fileOrUrl instanceof File ? fileOrUrl.name : fileNameOverride || 'cube-face.jpg';

  const originalDataUrl =
    fileOrUrl instanceof File ? await fileToDataUrl(fileOrUrl) : fileOrUrl;

  try {
    const img = await loadImageFromSource(originalDataUrl);
    const maxDim = 400;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth, img.naturalHeight));
    const procW = Math.max(60, Math.round(img.naturalWidth * scale));
    const procH = Math.max(60, Math.round(img.naturalHeight * scale));

    const procCanvas = document.createElement('canvas');
    procCanvas.width = procW;
    procCanvas.height = procH;
    const procCtx = procCanvas.getContext('2d', { willReadFrequently: true });
    if (!procCtx) throw new Error('Canvas 2D context unavailable.');
    procCtx.drawImage(img, 0, 0, procW, procH);
    const procImgData = procCtx.getImageData(0, 0, procW, procH);

    // Candidate quad detection
    const candidates = detectCandidateQuads(procImgData.data, procW, procH);

    const rectifySize = 240;
    let bestQuad = candidates[0];
    let bestScore = -Infinity;
    let bestRectified: Uint8ClampedArray = new Uint8ClampedArray(rectifySize * rectifySize * 4);

    for (const quad of candidates) {
      // Clamp quad slightly inside image bounds
      const clampedQuad = quad.map((p) => ({
        x: Math.max(0, Math.min(procW - 1, p.x)),
        y: Math.max(0, Math.min(procH - 1, p.y)),
      })) as [Point2D, Point2D, Point2D, Point2D];

      const warped = warpAndExtractPatch(
        procImgData.data,
        procW,
        procH,
        clampedQuad,
        rectifySize,
      );
      const score = scoreGridQuality(warped, rectifySize);
      if (score > bestScore) {
        bestScore = score;
        bestQuad = clampedQuad;
        bestRectified = warped;
      }
    }

    // Render rectified preview canvas (300x300) from full-resolution image if larger
    const outCanvas = document.createElement('canvas');
    outCanvas.width = rectifySize;
    outCanvas.height = rectifySize;
    const outCtx = outCanvas.getContext('2d');
    if (!outCtx) throw new Error('Rectified canvas unavailable.');
    const outImgData = new ImageData(new Uint8ClampedArray(bestRectified), rectifySize, rectifySize);
    outCtx.putImageData(outImgData, 0, 0);
    const rectifiedDataUrl = outCanvas.toDataURL('image/jpeg', 0.9);

    const stickers = sampleStickersFromRectified(bestRectified, rectifySize);

    // Normalize quad to 0..1 coordinates for preview overlay regardless of image aspect ratio
    const normalizedQuad = bestQuad.map((p) => ({
      x: p.x / procW,
      y: p.y / procH,
    })) as [Point2D, Point2D, Point2D, Point2D];

    return {
      id,
      fileName,
      originalDataUrl,
      rectifiedDataUrl,
      quad: normalizedQuad,
      quadScore: bestScore,
      stickers,
      assignedFace: null,
      rotationSteps: 0,
      manuallyEdited: false,
    };
  } catch (err) {
    return {
      id,
      fileName,
      originalDataUrl,
      rectifiedDataUrl: originalDataUrl,
      quad: [
        { x: 0.1, y: 0.1 },
        { x: 0.9, y: 0.1 },
        { x: 0.9, y: 0.9 },
        { x: 0.1, y: 0.9 },
      ],
      quadScore: 0,
      stickers: [],
      assignedFace: null,
      rotationSteps: 0,
      manuallyEdited: false,
      error: err instanceof Error ? err.message : 'Failed to analyze image.',
    };
  }
}

/**
 * Generates an actual realistic 2D perspective-tilted photograph of a cube face
 * on a wooden/slate desk with lighting gradients and subtle rotation so users without
 * a physical cube nearby can test the genuine CV pipeline end-to-end.
 */
export function renderVirtualCubePhoto(
  stickers: CubeColor[],
  tiltAngleRad: number,
  warmthShift = 0,
): string {
  const w = 480;
  const h = 480;
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;

  // Realistic studio desk background gradient
  const bgGrad = ctx.createLinearGradient(0, 0, w, h);
  bgGrad.addColorStop(0, '#cbd5e1');
  bgGrad.addColorStop(1, '#94a3b8');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, w, h);

  // Subtle drop shadow
  ctx.save();
  ctx.translate(w / 2, h / 2);
  ctx.rotate(tiltAngleRad);

  const cubeSize = 260;
  ctx.fillStyle = 'rgba(15, 23, 42, 0.25)';
  ctx.beginPath();
  ctx.roundRect(-cubeSize / 2 + 12, -cubeSize / 2 + 16, cubeSize, cubeSize, 18);
  ctx.fill();

  // Black plastic cube housing
  ctx.fillStyle = '#18181b';
  ctx.beginPath();
  ctx.roundRect(-cubeSize / 2, -cubeSize / 2, cubeSize, cubeSize, 16);
  ctx.fill();

  const pad = 12;
  const inner = cubeSize - pad * 2;
  const cell = inner / 3;
  const gap = 4;

  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 3; c++) {
      const color = stickers[r * 3 + c];
      const hex = CUBE_COLOR_META[color].hex;
      const sx = -cubeSize / 2 + pad + c * cell + gap;
      const sy = -cubeSize / 2 + pad + r * cell + gap;
      const sw = cell - gap * 2;

      ctx.fillStyle = hex;
      ctx.beginPath();
      ctx.roundRect(sx, sy, sw, sw, 8);
      ctx.fill();
    }
  }

  // Subtle studio lighting reflection across the face
  const sheen = ctx.createLinearGradient(-cubeSize / 2, -cubeSize / 2, cubeSize / 2, cubeSize / 2);
  sheen.addColorStop(0, `rgba(255, ${255 - warmthShift}, ${255 - warmthShift * 2}, 0.14)`);
  sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
  sheen.addColorStop(1, 'rgba(0,0,0,0.12)');
  ctx.fillStyle = sheen;
  ctx.fillRect(-cubeSize / 2, -cubeSize / 2, cubeSize, cubeSize);

  ctx.restore();
  return canvas.toDataURL('image/jpeg', 0.92);
}
