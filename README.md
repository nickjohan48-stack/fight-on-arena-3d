# FIGHT ON // ARENA 3D

A browser-based 3D arena fighter built with Three.js and Vite. Fight the CPU in a neon arena, best of three rounds.

## Play

```bash
npm install
npm run dev      # open the printed local address
npm test         # unit and simulation tests
npm run build    # production build in dist/
```

## Controls

| Action | Keyboard | Gamepad | Touch |
| --- | --- | --- | --- |
| Move | WASD / arrows | Left stick or D-pad | On-screen stick |
| Punch (chain of 3) | J / Z | X | PUNCH |
| Kick | K / X | Y | KICK |
| Special (needs 50 energy) | L / C | B | SPECIAL |
| Block (hold) | Q / V | LB / LT | BLOCK |
| Dash (dodges hits, back-step if no direction) | Shift / E | RB / RT | DASH |
| Jump | Space | A | JUMP |
| Pause | P / Esc | - | - |
| Sound on/off | M | - | SOUND button |
| Difficulty (title screen) | 1 / 2 / 3 | - | Buttons |

Your fighter always faces the opponent, so movement is simple: walk toward them, circle around, or back away. Button presses made just before an attack finishes are buffered, so chains feel responsive.

## Rules

- First to win **2 rounds** takes the match. Each round lasts 60 seconds; if time runs out the fighter with more health wins the round.
- **Blocking** takes most of the damage away but drains stamina. Run out of stamina and your guard breaks.
- Landing and taking hits fills the **energy** meter; at 50 you can unleash the **special**.
- Three CPU difficulties: Easy, Normal and Hard.

## Project structure

```
src/
  main.js                 entry point
  combat.js               attack data and pure damage/combo helpers
  game/
    Game.js               the controller: title, rounds, effects, camera modes
    fighter.js            fighter logic (no graphics code)
    resolve.js            what happens when an attack lands
    ai.js                 CPU opponent
    match.js              rounds, wins and the round clock
    config.js             tunable numbers (speeds, difficulty, arena size)
  render/
    stage.js              renderer, bloom glow, follow camera
    arena.js              arena, skyline, lights and atmosphere
    fighterModel.js       jointed character rigs, designs and animation
    fx.js                 sparks, shockwaves and impact flashes
  input/
    input.js              keyboard + gamepad + touch -> one player intent
    touch.js              on-screen touch controls
  audio/sfx.js            synthesized sound effects and music (no audio files)
  ui/hud.js               health bars, timer, banners and menus
tests/                    node:test suites (combat, fighters, AI simulation, input, rounds)
```

Game rules live in plain modules with no graphics code (`combat`, `fighter`, `resolve`, `ai`, `match`), which is why they can be tested headlessly, including full CPU-vs-CPU fights.

## Tuning the game

Most balance changes are one-line edits: attack damage and speed in `src/combat.js`, movement, dash and round settings in `src/game/config.js`, and CPU behaviour in the `DIFFICULTIES` table.
