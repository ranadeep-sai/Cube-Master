import { useEffect, useMemo, useState } from 'react';
import { Moon, Sun } from 'lucide-react';
import {
  AnalyzedUpload,
  CUBE_COLOR_META,
  CubeColor,
  CubeStateMap,
  FACE_ORDER,
  FaceId,
  SolveHistoryEntry,
  SolutionStep,
} from './types/cube';
import { analyzeCubeFaceImage } from './lib/cvCubeDetector';
import { recalibrateUploadsWithJointCenters } from './lib/cubeColorCalibration';
import {
  autoOrientFaceMap,
  buildCubeStateFromUploads,
  createSolvedCubeState,
  explainMove,
  generateRandomScramble,
  rotateFaceGridCW,
  solveCubeState,
  validateCubeState,
} from './lib/cubeLogic';
import { ImageUploadStage } from './components/ImageUploadStage';
import { CubeVerificationStage } from './components/CubeVerificationStage';
import { SolverGuideStage } from './components/SolverGuideStage';
import { BeginnerGuideView } from './components/BeginnerGuideModal';
import { HistoryPanel } from './components/HistoryPanel';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';

type ActiveTab = 'scan' | 'verify' | 'guide' | 'notation' | 'history';

const HISTORY_STORAGE_KEY = 'cubepilot_history_v1';
const THEME_STORAGE_KEY = 'cubepilot_theme_v1';

function faceletStringToCubeState(faceletStr: string): CubeStateMap {
  const faceToDefaultColor: Record<FaceId, CubeColor> = {
    U: 'W',
    R: 'R',
    F: 'G',
    D: 'Y',
    L: 'O',
    B: 'B',
  };
  const state = {} as CubeStateMap;
  FACE_ORDER.forEach((f, idx) => {
    const slice = faceletStr.slice(idx * 9, (idx + 1) * 9).split('') as FaceId[];
    state[f] = slice.map((c) => faceToDefaultColor[c] ?? 'W');
  });
  return state;
}

export default function App() {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      const saved = localStorage.getItem(THEME_STORAGE_KEY);
      if (saved === 'dark') return true;
      if (saved === 'light') return false;
      return window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? false;
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      localStorage.setItem(THEME_STORAGE_KEY, darkMode ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const [activeTab, setActiveTab] = useState<ActiveTab>('scan');
  const [uploads, setUploads] = useState<AnalyzedUpload[]>([]);
  const [isProcessingPhotos, setIsProcessingPhotos] = useState(false);

  const [cubeState, setCubeState] = useState<CubeStateMap>(() => createSolvedCubeState());
  const [ambiguousOrientations, setAmbiguousOrientations] = useState(0);
  const [solveSource, setSolveSource] = useState<'camera' | 'scramble' | 'manual'>('camera');

  const [isSolving, setIsSolving] = useState(false);
  const [solveError, setSolveError] = useState<string | null>(null);
  const [solutionInitialState, setSolutionInitialState] = useState<CubeStateMap>(() =>
    createSolvedCubeState(),
  );
  const [solutionMoves, setSolutionMoves] = useState<string[]>([]);
  const [solutionSteps, setSolutionSteps] = useState<SolutionStep[]>([]);

  const [history, setHistory] = useState<SolveHistoryEntry[]>(() => {
    try {
      const raw = localStorage.getItem(HISTORY_STORAGE_KEY);
      return raw ? (JSON.parse(raw) as SolveHistoryEntry[]) : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(HISTORY_STORAGE_KEY, JSON.stringify(history));
    } catch {
      // ignore
    }
  }, [history]);

  const validation = useMemo(() => validateCubeState(cubeState), [cubeState]);

  const syncUploadsAndOrient = (nextUploads: AnalyzedUpload[]) => {
    const calibrated = recalibrateUploadsWithJointCenters(nextUploads);
    const validSix = calibrated.filter((u) => !u.error && u.stickers.length === 9).length === 6;

    if (!validSix) {
      setUploads(calibrated);
      return;
    }

    const built = buildCubeStateFromUploads(calibrated);
    if (!built.state) {
      setUploads(calibrated);
      return;
    }

    const oriented = autoOrientFaceMap(built.state);
    const updatedUploads = calibrated.map((u) => {
      if (!u.assignedFace) return u;
      return {
        ...u,
        rotationSteps: oriented.rotations[u.assignedFace],
      };
    });

    setUploads(updatedUploads);
    setCubeState(oriented.foundValid ? oriented.orientedFaces : built.state);
    setAmbiguousOrientations(oriented.distinctValidCount);
  };

  const handleAddFiles = async (files: File[]) => {
    setIsProcessingPhotos(true);
    setSolveError(null);
    try {
      const analyzed: AnalyzedUpload[] = [];
      for (const f of files) {
        analyzed.push(await analyzeCubeFaceImage(f));
      }
      const combined = [...uploads, ...analyzed].slice(0, 6);
      syncUploadsAndOrient(combined);
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const handleReplaceUpload = async (id: string, file: File) => {
    setIsProcessingPhotos(true);
    setSolveError(null);
    try {
      const fresh = await analyzeCubeFaceImage(file);
      const next = uploads.map((u) => (u.id === id ? fresh : u));
      syncUploadsAndOrient(next);
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const handleRemoveUpload = (id: string) => {
    const next = uploads.filter((u) => u.id !== id);
    setUploads(recalibrateUploadsWithJointCenters(next));
  };

  const handleClearAllUploads = () => {
    setUploads([]);
    setAmbiguousOrientations(0);
    setSolveError(null);
  };

  const handleLoadAnalyzedBatch = (batch: AnalyzedUpload[]) => {
    setSolveSource('camera');
    setSolveError(null);
    syncUploadsAndOrient(batch);
  };

  const handleProceedToVerify = () => {
    syncUploadsAndOrient(uploads);
    setSolveSource('camera');
    setActiveTab('verify');
  };

  const handleUpdateSticker = (face: FaceId, index: number, color: CubeColor) => {
    setCubeState((prev) => {
      const nextFace = [...prev[face]];
      nextFace[index] = color;
      return { ...prev, [face]: nextFace };
    });
    // Mark upload as manually edited so recalibration doesn't overwrite user fixes
    setUploads((prev) =>
      prev.map((u) => (u.assignedFace === face ? { ...u, manuallyEdited: true } : u)),
    );
  };

  const handleRotateFace = (face: FaceId) => {
    setCubeState((prev) => ({
      ...prev,
      [face]: rotateFaceGridCW(prev[face], 1),
    }));
    setUploads((prev) =>
      prev.map((u) =>
        u.assignedFace === face
          ? { ...u, rotationSteps: ((u.rotationSteps + 1) % 4) as 0 | 1 | 2 | 3 }
          : u,
      ),
    );
  };

  const handleAutoOrient = () => {
    const oriented = autoOrientFaceMap(cubeState);
    if (oriented.foundValid) {
      setCubeState(oriented.orientedFaces);
      setAmbiguousOrientations(oriented.distinctValidCount);
      setSolveError(null);
    } else {
      setSolveError(
        'Could not find a valid physical orientation with the current sticker colors. Check for mismatched or missing stickers.',
      );
    }
  };

  const handleRetakeFacePhoto = async (face: FaceId, file: File) => {
    setIsProcessingPhotos(true);
    try {
      const fresh = await analyzeCubeFaceImage(file);
      fresh.assignedFace = face;
      const existingIdx = uploads.findIndex((u) => u.assignedFace === face);
      const next =
        existingIdx >= 0
          ? uploads.map((u, i) => (i === existingIdx ? fresh : u))
          : [...uploads, fresh].slice(0, 6);
      syncUploadsAndOrient(next);
    } finally {
      setIsProcessingPhotos(false);
    }
  };

  const solveAndOpenGuide = async (
    targetState: CubeStateMap,
    source: 'camera' | 'scramble' | 'manual',
  ) => {
    setIsSolving(true);
    setSolveError(null);
    try {
      let result: {
        valid: boolean;
        errors: string[];
        moves: string[];
        steps: SolutionStep[];
        faceletString: string | null;
      } | null = null;

      try {
        const resp = await fetch('/api/solve', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ state: targetState }),
        });
        if (resp.ok) {
          const data = (await resp.json()) as {
            valid: boolean;
            errors: string[];
            moves: string[];
            faceletString: string | null;
          };
          result = {
            ...data,
            steps: data.moves.map((m, idx) => explainMove(m, idx, targetState)),
          };
        }
      } catch {
        // Fallback to local Kociemba solver if API server is unreachable
      }

      if (!result) {
        result = solveCubeState(targetState);
      }

      if (!result.valid || !result.faceletString) {
        setSolveError(result.errors[0] || 'Invalid cube configuration.');
        return;
      }

      setSolutionInitialState(targetState);
      setSolutionMoves(result.moves);
      setSolutionSteps(result.steps);
      setActiveTab('guide');

      const entry: SolveHistoryEntry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        timestamp: Date.now(),
        moves: result.moves,
        moveCount: result.moves.length,
        faceletString: result.faceletString,
        source,
      };
      setHistory((prev) => [entry, ...prev].slice(0, 20));
    } finally {
      setIsSolving(false);
    }
  };

  const handleLoadScrambleInVerify = () => {
    const { scrambledState } = generateRandomScramble(20);
    setCubeState(scrambledState);
    setSolveSource('scramble');
    setAmbiguousOrientations(1);
    setSolveError(null);
  };

  const handleRandomScrambleAndSolve = () => {
    const { scrambledState } = generateRandomScramble(20);
    setCubeState(scrambledState);
    setSolveSource('scramble');
    void solveAndOpenGuide(scrambledState, 'scramble');
  };

  const handleResetSolved = () => {
    setCubeState(createSolvedCubeState());
    setAmbiguousOrientations(1);
    setSolveError(null);
  };

  const handleNewSolve = () => {
    setUploads([]);
    setCubeState(createSolvedCubeState());
    setSolutionMoves([]);
    setSolutionSteps([]);
    setSolveError(null);
    setActiveTab('scan');
  };

  const handleLoadHistoryItem = (entry: SolveHistoryEntry) => {
    const restoredState = faceletStringToCubeState(entry.faceletString);
    setCubeState(restoredState);
    setSolutionInitialState(restoredState);
    setSolutionMoves(entry.moves);
    setSolutionSteps(entry.moves.map((m, i) => explainMove(m, i, restoredState)));
    setActiveTab('guide');
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9FA] dark:bg-[#0B0F17] text-slate-900 dark:text-slate-100 transition-colors">
      {/* 3-Zone Top Bar */}
      <header className="border-b border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Wordmark */}
          <button
            type="button"
            onClick={() => setActiveTab('scan')}
            className="text-lg font-display font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0"
          >
            Cube Pilot
          </button>

          {/* Zone 2: Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium"
          >
            {(
              [
                ['scan', 'Scan Cube'],
                ['verify', 'Verify 3D'],
                ['guide', '3D Guide'],
                ['notation', 'Notation'],
                ['history', 'History'],
              ] as [ActiveTab, string][]
            ).map(([tabId, label]) => (
              <button
                key={tabId}
                type="button"
                onClick={() => setActiveTab(tabId)}
                className={`py-1 whitespace-nowrap shrink-0 transition-colors border-b-2 ${
                  activeTab === tabId
                    ? 'border-blue-600 text-slate-900 dark:text-white'
                    : 'border-transparent text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                {label}
              </button>
            ))}
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="shrink-0">
            <button
              type="button"
              onClick={handleNewSolve}
              className="px-4 py-2 text-xs font-semibold rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 hover:bg-slate-800 dark:hover:bg-slate-200 transition-colors whitespace-nowrap shrink-0"
            >
              New Solve
            </button>
          </div>
        </div>
      </header>

      {/* Secondary Workspace Bar (Mobile nav + Workflow stepper + Light/Dark toggle) */}
      <div className="border-b border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-600 dark:text-slate-400 overflow-x-auto">
            <button
              type="button"
              onClick={() => setActiveTab('scan')}
              className={`whitespace-nowrap ${activeTab === 'scan' ? 'font-semibold text-blue-600 dark:text-blue-400' : 'hover:text-slate-900 dark:hover:text-white'}`}
            >
              01. Upload Photos
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => setActiveTab('verify')}
              className={`whitespace-nowrap ${activeTab === 'verify' ? 'font-semibold text-blue-600 dark:text-blue-400' : 'hover:text-slate-900 dark:hover:text-white'}`}
            >
              02. Verify Cube
            </button>
            <span aria-hidden="true">/</span>
            <button
              type="button"
              onClick={() => setActiveTab('guide')}
              className={`whitespace-nowrap ${activeTab === 'guide' ? 'font-semibold text-blue-600 dark:text-blue-400' : 'hover:text-slate-900 dark:hover:text-white'}`}
            >
              03. 3D Solving Guide
            </button>
            <span className="md:hidden" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setActiveTab('notation')}
              className="md:hidden whitespace-nowrap hover:text-slate-900 dark:hover:text-white"
            >
              Notation
            </button>
            <span className="md:hidden" aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => setActiveTab('history')}
              className="md:hidden whitespace-nowrap hover:text-slate-900 dark:hover:text-white"
            >
              History
            </button>
          </div>

          <div className="flex items-center gap-3">
            <div className="hidden sm:flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
              <span>Standard Orientation:</span>
              <span className="font-medium text-slate-700 dark:text-slate-300">
                {CUBE_COLOR_META.W.name} Top · {CUBE_COLOR_META.G.name} Front
              </span>
            </div>

            <PWAInstallButton />

            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition-colors"
            >
              {darkMode ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
              <span>{darkMode ? 'Light' : 'Dark'}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Main Content */}
      <main className="flex-1 max-w-7xl w-full mx-auto px-4 sm:px-6 py-8">
        {solveError && (
          <div
            role="alert"
            className="mb-6 px-4 py-3 rounded-lg border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/40 text-sm text-red-800 dark:text-red-200 flex items-center justify-between gap-4"
          >
            <span>{solveError}</span>
            <button
              type="button"
              onClick={() => setSolveError(null)}
              className="text-xs font-semibold underline shrink-0"
            >
              Dismiss
            </button>
          </div>
        )}

        {activeTab === 'scan' && (
          <ImageUploadStage
            uploads={uploads}
            isProcessing={isProcessingPhotos}
            onAddFiles={handleAddFiles}
            onReplaceUpload={handleReplaceUpload}
            onRemoveUpload={handleRemoveUpload}
            onClearAll={handleClearAllUploads}
            onLoadAnalyzedBatch={handleLoadAnalyzedBatch}
            onProceedToVerify={handleProceedToVerify}
            onOpenManualCube={() => {
              setSolveSource('manual');
              setActiveTab('verify');
            }}
          />
        )}

        {activeTab === 'verify' && (
          <CubeVerificationStage
            cubeState={cubeState}
            uploads={uploads}
            validation={validation}
            ambiguousOrientations={ambiguousOrientations}
            darkMode={darkMode}
            isSolving={isSolving}
            onUpdateSticker={handleUpdateSticker}
            onRotateFace={handleRotateFace}
            onAutoOrient={handleAutoOrient}
            onRetakeFacePhoto={handleRetakeFacePhoto}
            onLoadScramble={handleLoadScrambleInVerify}
            onResetSolved={handleResetSolved}
            onBackToUpload={() => setActiveTab('scan')}
            onConfirmAndSolve={() => void solveAndOpenGuide(cubeState, solveSource)}
          />
        )}

        {activeTab === 'guide' && (
          <SolverGuideStage
            initialState={solutionInitialState}
            moves={solutionMoves}
            steps={solutionSteps}
            darkMode={darkMode}
            onGenerateRandomScramble={handleRandomScrambleAndSolve}
            onBackToVerify={() => setActiveTab('verify')}
          />
        )}

        {activeTab === 'notation' && <BeginnerGuideView />}

        {activeTab === 'history' && (
          <HistoryPanel
            history={history}
            onLoadHistoryItem={handleLoadHistoryItem}
            onDeleteItem={(id) =>
              setHistory((prev) => prev.filter((item) => item.id !== id))
            }
            onClearHistory={() => setHistory([])}
          />
        )}
      </main>

      {/* Quiet Footer */}
      <footer className="border-t border-slate-200 dark:border-slate-800 py-5 px-4 sm:px-6 text-xs text-slate-500 dark:text-slate-400">
        <div className="max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <img src="/icon.svg" alt="Cube Pilot icon" className="w-5 h-5 rounded" />
            <span>Cube Pilot · 3D Rubik&apos;s Cube Computer Vision &amp; Kociemba Solver</span>
          </div>
          <span>Hold White on Top and Green in Front to match the 3D guide</span>
        </div>
      </footer>
      <OfflineIndicator />
    </div>
  );
}
