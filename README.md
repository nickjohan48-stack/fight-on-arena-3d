# Fight On: Arena 3D

A browser-based 3D arena fighter built with Three.js and Vite.

## Run locally

```bash
npm install
npm run dev
```

Open the local URL printed by Vite.

## Controls

| Key | Action |
|---|---|
| W / A / S / D | Move around the arena |
| Space | Jump |
| Shift | Dash (costs stamina; brief invulnerability) |
| Q | Block |
| J | Light attack |
| K | Heavy attack |
| L | Special attack (requires 50 energy) |

## Current gameplay

- Third-person 3D neon arena with two procedural fighters
- CPU opponent that approaches, attacks and sometimes guards
- Directional attacks with startup/recovery windows
- Guard reduces incoming damage
- Light/heavy/special attack balance
- Combo counter and energy gain on connected hits
- Special attack energy requirement
- Stamina-limited dash with cooldown and short invulnerability
- Hit stun, knockback, health and energy HUD
- Fighter limb animation for movement, guard and attacks
- Rematch after victory or defeat

## Test and build

```bash
npm test
npm run build
```

## Development roadmap

1. Improve combat feel, animation and hit feedback
2. Add match rounds, timer, pause and settings
3. Add fighter selection and styles
4. Add additional arenas and effects
5. Evaluate online multiplayer after the local 3D combat is stable

The older [Fight On 2D project](https://github.com/nickjohan48-stack/fight_on) is a reference for its combat rules, fighter styles, progression and PeerJS networking. Its 2D renderer is not used in this 3D game.
