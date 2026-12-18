import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Compass,
  RotateCw,
  RefreshCw,
  ArrowLeft,
  ArrowRight,
  Sparkles,
  Shuffle,
} from 'lucide-react';
import {
  ALL_COLORS,
  AnalyzedUpload,
  CUBE_COLOR_META,
  CubeColor,
  CubeStateMap,
  CubeValidationResult,
  FACE_ORDER,
  FaceId,
} from '../types/cube';
import { Cube3DViewport, Cube3DHandle } from './Cube3DViewport';

interface CubeVerificationStageProps {
  cubeState: CubeStateMap;
  uploads: AnalyzedUpload[];
  validation: CubeValidationResult;
  ambiguousOrientations: number;
  darkMode: boolean;
  isSolving: boolean;
  onUpdateSticker: (face: FaceId, index: number, color: CubeColor) => void;
  onRotateFace: (face: FaceId) => void;
  onAutoOrient: () => void;
  onRetakeFacePhoto: (face: FaceId, file: File) => Promise<void>;
  onLoadScramble: () => void;
  onResetSolved: () => void;
  onBackToUpload: () => void;
  onConfirmAndSolve: () => void;
}

const FACE_TITLES: Record<FaceId, string> = {
  U: 'Up (Top)',
  R: 'Right',
  F: 'Front',
  D: 'Down (Bottom)',
  L: 'Left',
  B: 'Back',
};

export const CubeVerificationStage: React.FC<CubeVerificationStageProps> = ({
  cubeState,
  uploads,
  validation,
  ambiguousOrientations,
  darkMode,
  isSolving,
  onUpdateSticker,
  onRotateFace,
  onAutoOrient,
  onRetakeFacePhoto,
  onLoadScramble,
  onResetSolved,
  onBackToUpload,
  onConfirmAndSolve,
}) => {
  const cube3DRef = useRef<Cube3DHandle | null>(null);
  const retakeInputRef = useRef<HTMLInputElement | null>(null);
  const [retakeFace, setRetakeFace] = useState<FaceId | null>(null);
  const [selectedColor, setSelectedColor] = useState<CubeColor>('W');

  const uploadByFace: Partial<Record<FaceId, AnalyzedUpload>> = {};
  for (const u of uploads) {
    if (u.assignedFace) {
      uploadByFace[u.assignedFace] = u;
    }
  }

  // Compute low-confidence map after accounting for face rotation
  const getStickerConfidence = (face: FaceId, index: number): number => {
    const upload = uploadByFace[face];
    if (!upload || upload.stickers.length !== 9) return 1;
    // Map rotated index back to unrotated index
    const steps = upload.rotationSteps;
    let r = Math.floor(index / 3);
    let c = index % 3;
    for (let k = 0; k < steps; k++) {
      // Inverse of CW rotation (r,c) -> (c, 2-r) is (r,c) <- (2-c, r)
      const prevR = 2 - c;
      const prevC = r;
      r = prevR;
      c = prevC;
    }
    return upload.stickers[r * 3 + c]?.confidence ?? 1;
  };

  return (
    <div className="space-y-6">
      <input
        ref={retakeInputRef}
        type="file"
        accept="image/jpeg,image/jpg,image/png,image/webp"
        capture="environment"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file && retakeFace) {
            void onRetakeFacePhoto(retakeFace, file);
          }
          setRetakeFace(null);
          e.target.value = '';
        }}
      />

      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Step 02 · Reconstruction &amp; Validation
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Verify your reconstructed 3D cube
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            Inspect the 3D model, rotate any face if needed, and click any highlighted sticker to correct its color before solving.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={onBackToUpload}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back to Photos
          </button>
          <button
            type="button"
            onClick={onAutoOrient}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Sparkles className="w-3.5 h-3.5 text-blue-600 dark:text-blue-400" />
            Auto-Align Faces
          </button>
          <button
            type="button"
            onClick={onLoadScramble}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5" />
            Random Scramble
          </button>
          <button
            type="button"
            onClick={onResetSolved}
            className="px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            Reset Solved
          </button>
        </div>
      </div>

      {/* Main Split: 3D Inspector + Face Editor */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Left: Interactive 3D Preview */}
        <div className="lg:col-span-5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="h-[380px] sm:h-[420px] relative">
            <Cube3DViewport ref={cube3DRef} cubeState={cubeState} darkMode={darkMode} />
          </div>

          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Drag to orbit · Scroll to zoom
            </span>
            <div className="flex items-center gap-1">
              {FACE_ORDER.map((f) => (
                <button
                  key={f}
                  type="button"
                  onClick={() => cube3DRef.current?.focusFace(f)}
                  className="px-2 py-1 text-xs font-mono font-medium rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 transition-colors"
                >
                  {f}
                </button>
              ))}
              <button
                type="button"
                onClick={() => cube3DRef.current?.resetCamera()}
                title="Reset camera angle"
                className="p-1.5 rounded hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 transition-colors"
              >
                <Compass className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        </div>

        {/* Right: Color Brush & 6 Face Editors */}
        <div className="lg:col-span-7 space-y-5">
          {/* Paint Brush Palette */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                Sticker Correction Brush
              </p>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Pick a color, then tap any sticker below to fix low-confidence detections.
              </p>
            </div>
            <div className="flex items-center gap-2">
              {ALL_COLORS.map((c) => {
                const meta = CUBE_COLOR_META[c];
                const active = selectedColor === c;
                return (
                  <button
                    key={c}
                    type="button"
                    onClick={() => setSelectedColor(c)}
                    title={`${meta.name} (${validation.colorCounts[c]}/9)`}
                    className={`w-9 h-9 rounded-lg border-2 flex items-center justify-center text-xs font-mono font-bold transition-transform ${
                      active
                        ? 'scale-110 ring-2 ring-blue-600 ring-offset-2 dark:ring-offset-slate-900'
                        : 'hover:scale-105'
                    }`}
                    style={{
                      backgroundColor: meta.hex,
                      borderColor: meta.borderHex,
                      color: meta.textOnColor,
                    }}
                  >
                    {validation.colorCounts[c]}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 6 Face Grids */}
          <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-4">
            {FACE_ORDER.map((face) => {
              const faceStickers = cubeState[face];
              const upload = uploadByFace[face];

              return (
                <div
                  key={face}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3.5 space-y-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {face} · {FACE_TITLES[face]}
                      </p>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => onRotateFace(face)}
                        title="Rotate face 90° clockwise"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <RotateCw className="w-3.5 h-3.5" />
                      </button>
                      {uploads.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            setRetakeFace(face);
                            retakeInputRef.current?.click();
                          }}
                          title="Retake photo for this face"
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        >
                          <RefreshCw className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    {upload && (
                      <img
                        src={upload.rectifiedDataUrl}
                        alt={`Rectified ${FACE_TITLES[face]}`}
                        className="w-16 h-16 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                      />
                    )}
                    <div className="grid grid-cols-3 gap-1.5 flex-1 max-w-[132px] aspect-square">
                      {faceStickers.map((color, idx) => {
                        const conf = getStickerConfidence(face, idx);
                        const isLow = conf < 0.62 && idx !== 4;
                        const meta = CUBE_COLOR_META[color];
                        return (
                          <button
                            key={idx}
                            type="button"
                            onClick={() => onUpdateSticker(face, idx, selectedColor)}
                            title={`${FACE_TITLES[face]} sticker ${idx + 1}: ${meta.name} (${Math.round(conf * 100)}% confidence)`}
                            className={`rounded-md border relative transition-transform active:scale-95 ${
                              isLow
                                ? 'ring-2 ring-amber-500 ring-offset-1 dark:ring-offset-slate-900'
                                : 'hover:opacity-90'
                            }`}
                            style={{
                              backgroundColor: meta.hex,
                              borderColor: meta.borderHex,
                            }}
                          >
                            {isLow && (
                              <span
                                className="absolute inset-0 flex items-center justify-center text-[10px] font-bold"
                                style={{ color: meta.textOnColor }}
                              >
                                ?
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Ambiguous orientation guidance */}
          {ambiguousOrientations > 1 && (
            <div className="flex items-start gap-3 px-4 py-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/35 text-amber-900 dark:text-amber-200 text-xs leading-relaxed">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                Multiple valid face rotations match these symmetric patterns ({ambiguousOrientations} possibilities). Confirm that adjacent edge colors on the 3D cube above match your physical cube, or use the rotate button on any face.
              </span>
            </div>
          )}

          {/* Validation Summary */}
          <div
            className={`rounded-xl border p-4 space-y-2 ${
              validation.valid
                ? 'border-emerald-300 dark:border-emerald-800 bg-emerald-50/70 dark:bg-emerald-950/25'
                : 'border-red-300 dark:border-red-800 bg-red-50/70 dark:bg-red-950/25'
            }`}
          >
            <div className="flex items-center justify-between gap-4">
              <div className="flex items-center gap-2 text-sm font-semibold">
                {validation.valid ? (
                  <>
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <span className="text-emerald-900 dark:text-emerald-200">
                      Valid Rubik&apos;s Cube Configuration (54/54 stickers verified)
                    </span>
                  </>
                ) : (
                  <>
                    <AlertCircle className="w-4 h-4 text-red-600 dark:text-red-400" />
                    <span className="text-red-900 dark:text-red-200">
                      Cube configuration needs adjustment before solving
                    </span>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={onConfirmAndSolve}
                disabled={!validation.valid || isSolving}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap shrink-0"
              >
                <span>{isSolving ? 'Calculating Solution...' : 'Confirm Cube & Solve'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </div>

            {!validation.valid && validation.errors.length > 0 && (
              <ul className="list-disc list-inside text-xs text-red-800 dark:text-red-300 space-y-1 pt-1">
                {validation.errors.map((err, i) => (
                  <li key={i}>{err}</li>
                ))}
              </ul>
            )}

            {validation.warnings.length > 0 && (
              <ul className="list-disc list-inside text-xs text-amber-800 dark:text-amber-300 space-y-1 pt-1">
                {validation.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
