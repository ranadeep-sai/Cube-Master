import React from 'react';
import { Camera, RotateCw, Eye } from 'lucide-react';

const NOTATION_ITEMS = [
  { move: 'R / R\'', title: 'Right Face', desc: 'R turns the right face 90° away from you (clockwise looking from the right). R\' pulls it toward you.' },
  { move: 'L / L\'', title: 'Left Face', desc: 'L turns the left face 90° toward you (clockwise looking from the left). L\' pushes it away.' },
  { move: 'U / U\'', title: 'Up (Top) Face', desc: 'U turns the top layer 90° clockwise (to the left). U\' turns it counter-clockwise (to the right).' },
  { move: 'D / D\'', title: 'Down (Bottom) Face', desc: 'D turns the bottom layer 90° clockwise looking from underneath (to the right). D\' turns it to the left.' },
  { move: 'F / F\'', title: 'Front Face', desc: 'F turns the front face 90° clockwise. F\' turns it 90° counter-clockwise.' },
  { move: 'B / B\'', title: 'Back Face', desc: 'B turns the back face 90° clockwise as viewed from behind the cube. B\' turns it counter-clockwise.' },
  { move: 'X2 (e.g. R2)', title: 'Double Half-Turn', desc: 'Any letter followed by 2 means rotate that face 180° (two quarter turns in either direction).' },
];

export const BeginnerGuideView: React.FC = () => {
  return (
    <div className="space-y-8 max-w-4xl">
      <div className="space-y-2">
        <p className="text-xs font-medium text-blue-600 dark:text-blue-400">
          Beginner&apos;s Reference
        </p>
        <h1 className="text-3xl font-bold tracking-tight text-slate-900 dark:text-white">
          How to scan and read Rubik&apos;s Cube moves
        </h1>
        <p className="text-base text-slate-600 dark:text-slate-400 leading-relaxed">
          Every move in the Kociemba solution uses standard Singmaster notation. Hold your physical cube with the <strong className="text-slate-900 dark:text-white">White center on top</strong> and the <strong className="text-slate-900 dark:text-white">Green center facing you</strong> so it matches the 3D guide.
        </p>
      </div>

      {/* Photo Tips */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <Camera className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Even, diffused lighting
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Avoid strong overhead glare directly reflecting off glossy stickers. Natural daylight or soft indoor lighting helps separate Red, Orange, and Yellow cleanly.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <Eye className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Keep one face facing the lens
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            Fill roughly half the frame with one face. Slight tilt and background objects are handled automatically by perspective rectification.
          </p>
        </div>

        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-2">
          <RotateCw className="w-5 h-5 text-blue-600 dark:text-blue-400" />
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            Order-free capture
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">
            You never need to photograph faces in a fixed order. Cube Pilot identifies each face by its center sticker and solves the 3D orientation automatically.
          </p>
        </div>
      </div>

      {/* Notation Reference */}
      <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-semibold text-slate-900 dark:text-white">
            Standard Cube Move Notation
          </h2>
        </div>
        <div className="divide-y divide-slate-200 dark:divide-slate-800">
          {NOTATION_ITEMS.map((item) => (
            <div key={item.move} className="px-5 py-4 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6">
              <span className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400 w-28 shrink-0">
                {item.move}
              </span>
              <div className="space-y-0.5">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">{item.title}</p>
                <p className="text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{item.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
};
