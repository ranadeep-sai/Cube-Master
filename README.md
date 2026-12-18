# Cube Pilot — AI-Powered 3D Rubik's Cube Solver

Cube Pilot is a full-stack web application that analyzes six photographs of a scrambled Rubik's Cube using computer vision, reconstructs and validates the 54-sticker cube state, computes a mathematical solution using Kociemba's two-phase algorithm, and guides you through every move on an interactive 3D Rubik's Cube.

## Features

- **Order-Free Photo Capture**: Upload up to 6 JPG, JPEG, PNG, or WEBP photographs in any order or orientation, via drag-and-drop, multi-file select, or mobile camera capture.
- **Computer Vision Pipeline**: Sobel edge + chroma saliency detection, convex-hull quadrilateral fitting, projective homography perspective rectification, specular glare rejection, and joint 6-center CIELAB/HSV color calibration.
- **Automatic Face Recognition & Orientation Alignment**: Automatically matches the 6 center stickers and searches all 4,096 90° face rotation combinations against 3×3×3 group-theory invariants.
- **Mathematical Cube Validation**: Verifies 54 stickers (9 per color), 6 unique centers, 12 valid edges, 8 valid corners, corner twist parity, edge flip parity, and permutation parity.
- **Kociemba Two-Phase Solver & 3D Guide**: Powered by Three.js with realistic PBR lighting, face highlighting, smooth slice rotation animations, playback controls, speed multiplier, stopwatch timer, scramble generator, and solution history.

## Local Development

```bash
npm install
npm run dev
```

Open `http://localhost:3000`.

## Production Build

```bash
npm run build
npm start
```

## Deploy to GitHub & Vercel

1. Push this repository to GitHub:
   ```bash
   git init
   git add .
   git commit -m "Initial commit: Cube Pilot"
   git branch -M main
   git remote add origin <YOUR_GITHUB_REPO_URL>
   git push -u origin main
   ```
2. Import the repository in [Vercel](https://vercel.com/new) — `vercel.json` and the `/api/*` serverless endpoints (`api/solve.ts`, `api/validate.ts`, `api/scramble.ts`) are configured automatically.
