import React from 'react';
import { Clock, Play, Trash2 } from 'lucide-react';
import { SolveHistoryEntry } from '../types/cube';

interface HistoryPanelProps {
  history: SolveHistoryEntry[];
  onLoadHistoryItem: (entry: SolveHistoryEntry) => void;
  onDeleteItem: (id: string) => void;
  onClearHistory: () => void;
}

export const HistoryPanel: React.FC<HistoryPanelProps> = ({
  history,
  onLoadHistoryItem,
  onDeleteItem,
  onClearHistory,
}) => {
  return (
    <div className="space-y-6 max-w-4xl">
      <div className="flex items-end justify-between gap-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
            Saved Sessions
          </p>
          <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
            Solution History
          </h1>
        </div>
        {history.length > 0 && (
          <button
            type="button"
            onClick={onClearHistory}
            className="text-xs font-medium text-slate-500 hover:text-red-600 dark:text-slate-400 dark:hover:text-red-400 transition-colors"
          >
            Clear history
          </button>
        )}
      </div>

      {history.length === 0 ? (
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-10 text-center space-y-2">
          <Clock className="w-6 h-6 text-slate-400 mx-auto" />
          <p className="text-sm font-semibold text-slate-900 dark:text-white">
            No saved solutions yet
          </p>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Confirmed solves from uploaded cube photos or random scrambles are stored here automatically.
          </p>
        </div>
      ) : (
        <div className="divide-y divide-slate-200 dark:divide-slate-800 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
          {history.map((entry) => (
            <div
              key={entry.id}
              className="p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div className="space-y-1 min-w-0">
                <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                    {entry.source} solve
                  </span>
                  <span aria-hidden="true">·</span>
                  <span className="tabular-nums">{entry.moveCount} moves</span>
                  <span aria-hidden="true">·</span>
                  <span>{new Date(entry.timestamp).toLocaleString()}</span>
                </div>
                <p className="font-mono text-xs text-slate-700 dark:text-slate-300 truncate">
                  {entry.moves.length > 0 ? entry.moves.join(' ') : 'Already solved'}
                </p>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => onLoadHistoryItem(entry)}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold rounded-lg bg-blue-600 text-white hover:bg-blue-700 transition-colors"
                >
                  <Play className="w-3.5 h-3.5" />
                  Replay in 3D
                </button>
                <button
                  type="button"
                  onClick={() => onDeleteItem(entry.id)}
                  title="Delete entry"
                  className="p-2 rounded-lg text-slate-400 hover:text-red-600 dark:hover:text-red-400 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
