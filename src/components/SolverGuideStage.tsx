import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Play,
  Pause,
  SkipBack,
  SkipForward,
  RotateCcw,
  Copy,
  Check,
  Compass,
  Timer,
  Shuffle,
  CheckCircle2,
  ArrowLeft,
} from 'lucide-react';
import { CubeStateMap, FACE_ORDER, SolutionStep } from '../types/cube';
import { applyMovesToState } from '../lib/cubeLogic';
import { Cube3DHandle, Cube3DViewport } from './Cube3DViewport';

interface SolverGuideStageProps {
  initialState: CubeStateMap;
  moves: string[];
  steps: SolutionStep[];
  darkMode: boolean;
  onGenerateRandomScramble: () => void;
  onBackToVerify: () => void;
  onSolvedComplete?: (elapsedMs: number) => void;
}

const SPEED_OPTIONS = [0.5, 1, 1.5, 2];

function formatTimer(ms: number): string {
  const totalTenths = Math.floor(ms / 100);
  const tenths = totalTenths % 10;
  const totalSec = Math.floor(totalTenths / 10);
  const secs = totalSec % 60;
  const mins = Math.floor(totalSec / 60);
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}.${tenths}`;
}

export const SolverGuideStage: React.FC<SolverGuideStageProps> = ({
  initialState,
  moves,
  steps,
  darkMode,
  onGenerateRandomScramble,
  onBackToVerify,
  onSolvedComplete,
}) => {
  const cube3DRef = useRef<Cube3DHandle | null>(null);
  const [stepIndex, setStepIndex] = useState(0);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isAnimating, setIsAnimating] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [copied, setCopied] = useState(false);

  // Solve stopwatch
  const [timerRunning, setTimerRunning] = useState(false);
  const [elapsedMs, setElapsedMs] = useState(0);
  const timerStartRef = useRef<number | null>(null);

  // Reset stepIndex whenever a new solution loads
  useEffect(() => {
    setStepIndex(0);
    setIsPlaying(false);
    setTimerRunning(false);
    setElapsedMs(0);
    timerStartRef.current = null;
  }, [initialState, moves]);

  useEffect(() => {
    if (!timerRunning) return;
    timerStartRef.current = performance.now() - elapsedMs;
    const id = window.setInterval(() => {
      if (timerStartRef.current !== null) {
        setElapsedMs(performance.now() - timerStartRef.current);
      }
    }, 100);
    return () => clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [timerRunning]);

  const currentCubeState = useMemo(() => {
    return applyMovesToState(initialState, moves.slice(0, stepIndex));
  }, [initialState, moves, stepIndex]);

  const isSolved = stepIndex >= steps.length;
  const activeStep: SolutionStep | null =
    stepIndex < steps.length ? steps[stepIndex] : null;

  const handleNextMove = async () => {
    if (isAnimating || stepIndex >= steps.length) return;
    const step = steps[stepIndex];
    await cube3DRef.current?.animateMove(step.notation, false);
    const nextIdx = stepIndex + 1;
    setStepIndex(nextIdx);
    if (nextIdx >= steps.length) {
      setIsPlaying(false);
      if (timerRunning) {
        setTimerRunning(false);
        onSolvedComplete?.(elapsedMs);
      }
    }
  };

  const handlePrevMove = async () => {
    if (isAnimating || stepIndex <= 0) return;
    setIsPlaying(false);
    const prevStep = steps[stepIndex - 1];
    await cube3DRef.current?.animateMove(prevStep.notation, true);
    setStepIndex((idx) => Math.max(0, idx - 1));
  };

  const handleRestart = () => {
    if (isAnimating) return;
    setIsPlaying(false);
    setStepIndex(0);
  };

  const handleJumpToStep = (targetIdx: number) => {
    if (isAnimating) return;
    setIsPlaying(false);
    setStepIndex(targetIdx);
  };

  // Auto-play loop
  useEffect(() => {
    if (!isPlaying || isAnimating) return;
    if (stepIndex >= steps.length) {
      setIsPlaying(false);
      return;
    }

    const delay = Math.round(240 / speed);
    const timeoutId = window.setTimeout(async () => {
      const step = steps[stepIndex];
      if (!step) return;
      await cube3DRef.current?.animateMove(step.notation, false);
      const nextIdx = stepIndex + 1;
      setStepIndex(nextIdx);
      if (nextIdx >= steps.length) {
        setIsPlaying(false);
        if (timerRunning) {
          setTimerRunning(false);
          onSolvedComplete?.(elapsedMs);
        }
      }
    }, delay);

    return () => clearTimeout(timeoutId);
  }, [isPlaying, isAnimating, stepIndex, steps, speed, timerRunning, elapsedMs, onSolvedComplete]);

  const handleCopySolution = async () => {
    try {
      await navigator.clipboard.writeText(moves.join(' '));
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      // Clipboard fallback ignored
    }
  };

  const progressPct = steps.length === 0 ? 100 : Math.round((stepIndex / steps.length) * 100);

  return (
    <div className="space-y-6">
      {/* Top Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Step 03 · Kociemba Two-Phase 3D Guide
          </p>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            {steps.length === 0
              ? 'Your cube is already solved'
              : isSolved
                ? `Solved in ${steps.length} moves`
                : `Follow ${steps.length} moves to solve`}
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {/* Stopwatch */}
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 text-xs">
            <Timer className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400" />
            <span className="font-mono font-semibold text-slate-900 dark:text-white tabular-nums w-16">
              {formatTimer(elapsedMs)}
            </span>
            <button
              type="button"
              onClick={() => setTimerRunning((r) => !r)}
              className="px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors font-medium"
            >
              {timerRunning ? 'Stop' : 'Start'}
            </button>
            <button
              type="button"
              onClick={() => {
                setTimerRunning(false);
                setElapsedMs(0);
                timerStartRef.current = null;
              }}
              className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white"
            >
              Reset
            </button>
          </div>

          <button
            type="button"
            onClick={handleCopySolution}
            disabled={moves.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
          >
            {copied ? (
              <>
                <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                <span>Copied</span>
              </>
            ) : (
              <>
                <Copy className="w-3.5 h-3.5" />
                <span>Copy Moves</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={onGenerateRandomScramble}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <Shuffle className="w-3.5 h-3.5" />
            New Scramble
          </button>

          <button
            type="button"
            onClick={onBackToVerify}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Edit Cube
          </button>
        </div>
      </div>

      {/* Main 3D Viewport + Instruction Panel */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-stretch">
        {/* Interactive 3D Viewport */}
        <div className="lg:col-span-7 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden flex flex-col">
          <div className="h-[420px] sm:h-[500px] relative">
            <Cube3DViewport
              ref={cube3DRef}
              cubeState={currentCubeState}
              highlightFace={activeStep ? activeStep.face : null}
              highlightDirection={activeStep ? activeStep.direction : null}
              speedMultiplier={speed}
              darkMode={darkMode}
              onAnimationStateChange={setIsAnimating}
            />

            {/* Discreet Corner Move Readout */}
            <div className="absolute top-4 left-4 pointer-events-none">
              <div className="px-3 py-2 rounded-lg bg-white/95 dark:bg-slate-900/95 border border-slate-200 dark:border-slate-800 shadow-sm">
                <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">
                  {isSolved ? 'Status' : `Next · Move ${stepIndex + 1} of ${steps.length}`}
                </p>
                <p className="text-2xl font-mono font-bold text-slate-900 dark:text-white tabular-nums">
                  {activeStep ? activeStep.notation : 'DONE'}
                </p>
              </div>
            </div>
          </div>

          {/* Camera Presets Bar */}
          <div className="px-4 py-3 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2 bg-slate-50 dark:bg-slate-950/60">
            <span className="text-xs text-slate-500 dark:text-slate-400">
              Touch or drag to orbit · Pinch or scroll to zoom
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

        {/* Right: Step-by-Step Controls & Timeline */}
        <div className="lg:col-span-5 flex flex-col gap-5">
          {/* Current Move Card */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
            <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400">
              <span className="font-medium tabular-nums">
                Move {Math.min(stepIndex, steps.length)} of {steps.length}
              </span>
              <span className="font-mono tabular-nums">{progressPct}% complete</span>
            </div>

            {/* Progress Bar */}
            <div className="w-full h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
              <div
                className="h-full bg-blue-600 transition-all duration-200"
                style={{ width: `${progressPct}%` }}
              />
            </div>

            {activeStep ? (
              <div className="pt-1 space-y-2">
                <div className="flex items-baseline gap-3">
                  <span className="text-4xl font-mono font-bold text-blue-600 dark:text-blue-400 tabular-nums">
                    {activeStep.notation}
                  </span>
                  <span className="text-sm font-semibold text-slate-900 dark:text-white">
                    {activeStep.faceColorName} Face · {activeStep.degrees}°{' '}
                    {activeStep.direction === 'CW'
                      ? 'Clockwise'
                      : activeStep.direction === 'CCW'
                        ? 'Counter-Clockwise'
                        : 'Double Turn'}
                  </span>
                </div>
                <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                  {activeStep.explanation}
                </p>
              </div>
            ) : (
              <div className="pt-1 flex items-center gap-3 text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <div>
                  <p className="text-base font-semibold">Cube Solved</p>
                  <p className="text-xs text-slate-600 dark:text-slate-400">
                    All {steps.length} Kociemba moves completed. Use Restart to replay from the beginning.
                  </p>
                </div>
              </div>
            )}

            {/* Playback Controls */}
            <div className="pt-2 flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleRestart}
                disabled={isAnimating || stepIndex === 0}
                title="Restart"
                className="p-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
              >
                <RotateCcw className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => void handlePrevMove()}
                disabled={isAnimating || stepIndex <= 0}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
              >
                <SkipBack className="w-4 h-4" />
                Prev
              </button>

              <button
                type="button"
                onClick={() => setIsPlaying((p) => !p)}
                disabled={steps.length === 0 || (isSolved && !isPlaying)}
                className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 text-sm font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors disabled:opacity-40"
              >
                {isPlaying ? (
                  <>
                    <Pause className="w-4 h-4" />
                    Pause
                  </>
                ) : (
                  <>
                    <Play className="w-4 h-4" />
                    Play
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() => void handleNextMove()}
                disabled={isAnimating || isSolved}
                className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 transition-colors disabled:opacity-40"
              >
                Next
                <SkipForward className="w-4 h-4" />
              </button>
            </div>

            {/* Animation Speed */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                Animation Speed
              </span>
              <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800">
                {SPEED_OPTIONS.map((opt) => (
                  <button
                    key={opt}
                    type="button"
                    onClick={() => setSpeed(opt)}
                    className={`px-2.5 py-1 text-xs font-mono font-medium rounded-md transition-colors ${
                      speed === opt
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt}x
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Complete Move Sequence Timeline */}
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 flex-1 flex flex-col gap-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                Complete Solution Sequence
              </h2>
              <span className="text-xs font-mono text-slate-500 dark:text-slate-400 tabular-nums">
                {steps.length} moves total
              </span>
            </div>

            {steps.length === 0 ? (
              <p className="text-xs text-slate-500 dark:text-slate-400">
                No moves required — cube is already in its solved state.
              </p>
            ) : (
              <div className="grid grid-cols-5 sm:grid-cols-6 gap-2 max-h-[230px] overflow-y-auto pr-1">
                {steps.map((s, idx) => {
                  const done = idx < stepIndex;
                  const current = idx === stepIndex;
                  return (
                    <button
                      key={idx}
                      type="button"
                      onClick={() => handleJumpToStep(idx)}
                      className={`px-2 py-2 rounded-lg text-center font-mono text-sm font-semibold transition-colors border ${
                        current
                          ? 'bg-blue-600 text-white border-blue-600'
                          : done
                            ? 'bg-slate-100 dark:bg-slate-800/70 text-slate-400 dark:text-slate-500 border-transparent'
                            : 'bg-white dark:bg-slate-950 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-800 hover:border-blue-400'
                      }`}
                    >
                      <span className="block text-[10px] font-normal opacity-65 tabular-nums">
                        {idx + 1}
                      </span>
                      {s.notation}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
