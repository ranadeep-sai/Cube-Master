import React, { useRef, useState } from 'react';
import {
  Camera,
  CheckCircle2,
  AlertTriangle,
  RefreshCw,
  Trash2,
  Upload,
  Wand2,
  ArrowRight,
  Grid3X3,
} from 'lucide-react';
import { AnalyzedUpload, CUBE_COLOR_META, FACE_ORDER } from '../types/cube';
import { analyzeCubeFaceImage, renderVirtualCubePhoto } from '../lib/cvCubeDetector';
import { generateRandomScramble } from '../lib/cubeLogic';

interface ImageUploadStageProps {
  uploads: AnalyzedUpload[];
  isProcessing: boolean;
  onAddFiles: (files: File[]) => Promise<void>;
  onReplaceUpload: (id: string, file: File) => Promise<void>;
  onRemoveUpload: (id: string) => void;
  onClearAll: () => void;
  onLoadAnalyzedBatch: (batch: AnalyzedUpload[]) => void;
  onProceedToVerify: () => void;
  onOpenManualCube: () => void;
}

export const ImageUploadStage: React.FC<ImageUploadStageProps> = ({
  uploads,
  isProcessing,
  onAddFiles,
  onReplaceUpload,
  onRemoveUpload,
  onClearAll,
  onLoadAnalyzedBatch,
  onProceedToVerify,
  onOpenManualCube,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);
  const replaceInputRef = useRef<HTMLInputElement | null>(null);
  const [replaceTargetId, setReplaceTargetId] = useState<string | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [virtualGenerating, setVirtualGenerating] = useState(false);
  const [uploadNotice, setUploadNotice] = useState<string | null>(null);

  const handleFileList = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    setUploadNotice(null);
    const validTypes = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    const files = Array.from(list).filter((f) => validTypes.includes(f.type.toLowerCase()));

    if (files.length < list.length) {
      setUploadNotice('Some files were skipped. Only JPG, JPEG, PNG, and WEBP images are supported.');
    }
    if (files.length === 0) return;

    const remaining = Math.max(0, 6 - uploads.length);
    if (remaining === 0) {
      setUploadNotice('You already have 6 photos uploaded. Remove or replace one to add a new photo.');
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      setUploadNotice(`Added ${toProcess.length} photo(s). Maximum of 6 cube face photos reached.`);
    }
    await onAddFiles(toProcess);
  };

  const handleDrop = async (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDragging(false);
    await handleFileList(e.dataTransfer.files);
  };

  const handleGenerateVirtualPhotos = async () => {
    setVirtualGenerating(true);
    setUploadNotice(null);
    try {
      const { scrambledState } = generateRandomScramble(18);
      // Shuffle face order and apply varied camera tilt angles to test order-free & rotation-invariant CV
      const shuffledFaces = [...FACE_ORDER].sort(() => Math.random() - 0.5);
      const tilts = [-0.22, 0.18, -0.11, 0.25, -0.16, 0.08];
      const warmth = [0, 12, 6, 18, 4, 10];

      const analyzed: AnalyzedUpload[] = [];
      for (let i = 0; i < shuffledFaces.length; i++) {
        const faceId = shuffledFaces[i];
        const dataUrl = renderVirtualCubePhoto(scrambledState[faceId], tilts[i], warmth[i]);
        const result = await analyzeCubeFaceImage(dataUrl, `captured_face_${i + 1}.jpg`);
        analyzed.push(result);
      }
      onLoadAnalyzedBatch(analyzed);
    } finally {
      setVirtualGenerating(false);
    }
  };

  const validCount = uploads.filter((u) => !u.error && u.stickers.length === 9).length;
  const canProceed = validCount === 6 && !isProcessing && !virtualGenerating;

  return (
    <div className="space-y-8">
      {/* Header & Instructions */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6">
        <div className="max-w-2xl space-y-2">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Step 01 · Computer Vision Capture
          </p>
          <h1 className="text-3xl sm:text-4xl font-bold tracking-tight text-slate-900 dark:text-white text-balance">
            Upload six photos of your scrambled cube
          </h1>
          <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
            Shoot all six faces in any order and orientation. Cube Pilot automatically locates the cube, corrects perspective tilt, reads all 54 stickers in CIELAB color space, and aligns the faces.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={handleGenerateVirtualPhotos}
            disabled={isProcessing || virtualGenerating}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-50 whitespace-nowrap"
          >
            <Wand2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />
            {virtualGenerating ? 'Rendering & Scanning...' : 'Try Virtual Cube Photos'}
          </button>
          <button
            type="button"
            onClick={onOpenManualCube}
            className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Grid3X3 className="w-4 h-4" />
            Manual / Scramble Mode
          </button>
        </div>
      </div>

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setIsDragging(true);
        }}
        onDragLeave={() => setIsDragging(false)}
        onDrop={handleDrop}
        className={`relative rounded-xl border-2 border-dashed p-8 sm:p-10 transition-colors ${
          isDragging
            ? 'border-blue-600 bg-blue-50/70 dark:bg-blue-950/30'
            : 'border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900/60 hover:border-slate-400 dark:hover:border-slate-600'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          multiple
          className="hidden"
          onChange={(e) => {
            void handleFileList(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={cameraInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          capture="environment"
          className="hidden"
          onChange={(e) => {
            void handleFileList(e.target.files);
            e.target.value = '';
          }}
        />
        <input
          ref={replaceInputRef}
          type="file"
          accept="image/jpeg,image/jpg,image/png,image/webp"
          className="hidden"
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (file && replaceTargetId) {
              void onReplaceUpload(replaceTargetId, file);
            }
            setReplaceTargetId(null);
            e.target.value = '';
          }}
        />

        <div className="flex flex-col items-center text-center max-w-lg mx-auto space-y-4">
          <div className="w-12 h-12 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 flex items-center justify-center text-slate-700 dark:text-slate-200">
            <Upload className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-semibold text-slate-900 dark:text-white">
              Drop up to 6 cube face photos here
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Supports JPG, JPEG, PNG, and WEBP · Any order · No cropping required
            </p>
          </div>

          <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploads.length >= 6 || isProcessing}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <Upload className="w-4 h-4" />
              Select Photos ({uploads.length}/6)
            </button>

            <button
              type="button"
              onClick={() => cameraInputRef.current?.click()}
              disabled={uploads.length >= 6 || isProcessing}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-800 dark:text-slate-100 hover:bg-slate-50 dark:hover:bg-slate-700 transition-colors disabled:opacity-45 whitespace-nowrap"
            >
              <Camera className="w-4 h-4" />
              Take Photo
            </button>
          </div>
        </div>
      </div>

      {uploadNotice && (
        <div
          role="status"
          className="flex items-center gap-3 px-4 py-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 text-amber-900 dark:text-amber-200 text-sm"
        >
          <AlertTriangle className="w-4 h-4 shrink-0" />
          <span>{uploadNotice}</span>
        </div>
      )}

      {/* Uploaded Face Previews */}
      {uploads.length > 0 && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-400">
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {validCount} of 6 faces analyzed
              </span>
              <span aria-hidden="true">·</span>
              <span>Detected bounding quads &amp; rectified 3×3 grids</span>
            </div>
            <button
              type="button"
              onClick={onClearAll}
              className="text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 transition-colors"
            >
              Clear all photos
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
            {uploads.map((item, idx) => {
              const centerSticker = item.stickers[4];
              const centerMeta = centerSticker ? CUBE_COLOR_META[centerSticker.color] : null;
              const lowConfCount = item.stickers.filter((s) => s.confidence < 0.62).length;
              const polyPoints = item.quad
                .map((p) => `${(p.x * 100).toFixed(1)},${(p.y * 100).toFixed(1)}`)
                .join(' ');

              return (
                <div
                  key={item.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col"
                >
                  {/* Visual Comparison Strip */}
                  <div className="grid grid-cols-2 gap-px bg-slate-200 dark:bg-slate-800">
                    <div className="relative aspect-square bg-slate-100 dark:bg-slate-950 overflow-hidden">
                      <img
                        src={item.originalDataUrl}
                        alt={`Uploaded cube face ${idx + 1}`}
                        className="w-full h-full object-cover"
                      />
                      {!item.error && (
                        <svg
                          viewBox="0 0 100 100"
                          preserveAspectRatio="none"
                          className="absolute inset-0 w-full h-full pointer-events-none"
                        >
                          <polygon
                            points={polyPoints}
                            fill="rgba(37, 99, 235, 0.12)"
                            stroke="#3B82F6"
                            strokeWidth="1.5"
                          />
                        </svg>
                      )}
                      <span className="absolute top-2 left-2 px-1.5 py-0.5 rounded bg-slate-950/75 text-white text-[11px] font-mono tabular-nums">
                        #{idx + 1}
                      </span>
                    </div>

                    <div className="aspect-square bg-slate-900 p-3 flex items-center justify-center">
                      {item.error ? (
                        <div className="text-center text-xs text-red-400 px-2">
                          {item.error}
                        </div>
                      ) : (
                        <div className="grid grid-cols-3 gap-1.5 w-full h-full max-w-[140px] max-h-[140px]">
                          {item.stickers.map((s) => (
                            <div
                              key={s.index}
                              title={`${CUBE_COLOR_META[s.color].name} (${Math.round(s.confidence * 100)}% confidence)`}
                              className={`rounded-md border relative ${
                                s.confidence < 0.62
                                  ? 'ring-2 ring-amber-400 ring-offset-1 ring-offset-slate-900'
                                  : ''
                              }`}
                              style={{
                                backgroundColor: CUBE_COLOR_META[s.color].hex,
                                borderColor: CUBE_COLOR_META[s.color].borderHex,
                              }}
                            >
                              {s.index === 4 && (
                                <span
                                  className="absolute inset-0 flex items-center justify-center text-[10px] font-bold"
                                  style={{ color: CUBE_COLOR_META[s.color].textOnColor }}
                                >
                                  C
                                </span>
                              )}
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>

                  {/* Metadata & Actions */}
                  <div className="p-4 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-sm font-semibold text-slate-900 dark:text-white truncate">
                        {item.error ? (
                          <AlertTriangle className="w-4 h-4 text-red-500 shrink-0" />
                        ) : (
                          <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        )}
                        <span className="truncate">
                          {centerMeta ? `${centerMeta.name} Center` : item.fileName}
                        </span>
                      </div>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {item.error
                          ? 'Replace with clearer photo'
                          : lowConfCount > 0
                            ? `${lowConfCount} low-confidence sticker(s)`
                            : `Auto-assigned · ${item.assignedFace ?? 'Pending alignment'}`}
                      </p>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setReplaceTargetId(item.id);
                          replaceInputRef.current?.click();
                        }}
                        title="Replace photo"
                        className="p-2 rounded-lg text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <RefreshCw className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => onRemoveUpload(item.id)}
                        title="Remove photo"
                        className="p-2 rounded-lg text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Action Footer */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pt-4 border-t border-slate-200 dark:border-slate-800">
        <p className="text-sm text-slate-600 dark:text-slate-400">
          {validCount < 6
            ? `Upload ${6 - validCount} more face photo${6 - validCount === 1 ? '' : 's'} to reconstruct the full 3D cube.`
            : 'All 6 faces ready. Proceed to verify sticker colors and 3D alignment.'}
        </p>

        <button
          type="button"
          onClick={onProceedToVerify}
          disabled={!canProceed}
          className="inline-flex items-center justify-center gap-2 px-6 py-3 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-40 disabled:cursor-not-allowed whitespace-nowrap"
        >
          <span>Reconstruct &amp; Verify Cube</span>
          <ArrowRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
