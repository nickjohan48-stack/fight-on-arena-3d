# Fight On: Arena 3D

A fresh browser-based 3D arena-fighter prototype built with Three.js and Vite. This is a separate project; it does not modify the original `fight_on` repository.

## Requirements
- Node.js 20.19+ or 22.12+
- npm
- A modern browser with WebGL enabled

## Run locally
```bash
npm install
npm run dev
```
Open the local URL printed by Vite.

## Controls
- `W A S D` — move
- `Shift` — dodge / quick movement (uses stamina)
- `Space` — jump
- `J` — light attack
- `K` — heavy attack
- `L` — special attack
- `S` — block while held (currently shares the backward key)

## Current prototype scope
- Three-dimensional neon arena
- Third-person/isometric follow camera
- Player fighter and simple training-bot opponent
- Health HUD, hit feedback, block, dodge, jump, and rematch loop
- Responsive layout

## Next milestones
1. Improve combat feel, collision/hitboxes, and animation.
2. Add proper character models and animation clips.
3. Add sound, settings, and mobile controls.
4. Add multiplayer only after local combat is stable.
5. Deploy the tested build to Vercel.

## Build
```bash
npm run build
npm run preview
```
