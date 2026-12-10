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


## Open World mode (new)

Open `/world.html` (or use the link on the arena title screen). Explore a procedurally generated valley, fight roaming bandits, break camps, level up and take on a boss.

```bash
npm run dev      # then visit /world.html
```

| Action | Keyboard / mouse | Gamepad | Touch |
| --- | --- | --- | --- |
| Move (camera-relative) | WASD | Left stick | On-screen stick |
| Look | Mouse (click to capture) or arrow keys | Right stick | Drag the right side |
| Sprint | Shift (hold) | L3 | RUN |
| Jump / dodge | Space / E | A / RB | JUMP / DASH |
| Punch (chain of 3) / Kick / Special | Click or J / K / L | X / Y / B | PUNCH / KICK / SPECIAL |
| Block (hold) | Right-click or Q | LB | BLOCK |
| Lock on to an enemy | Tab or middle-click | R3 | LOCK |
| Rest at a shrine (heal + checkpoint + save) | F | D-pad up | Tap the prompt |
| Map / pause / sound | M / Esc / N | - | - |

What is in the world:

- A 320-unit valley with hills, mountains, lakes, a coast, forests, rocks and flowers, all generated from one seed, plus a village, a stone circle, a tower and a hilltop temple.
- A full day and night cycle (sun, moon, stars, firelit camps, glowing windows at night).
- 4 bandit camps, wandering bandits, tougher brutes, and the boss, **The Warden**. Enemies sleep until you get close, rally their camp, chase you, and give up and return home if you escape.
- Lock-on camera, sprint, dodge and the same combat as the arena mode (combos, blocking, guard break, specials).
- Experience and 10 levels (more health and damage), health orbs, three shrines that heal and save, three quests and a compass.
- Autosave to the browser (Continue / New Game on the title screen).

### Open-world code layout

```
world.html
src/openworld/
  config.js          world size, landmarks, camps, tuning
  terrain.js         seeded terrain, walkability (pure maths, tested)
  placement.js       where trees, rocks, flowers and houses go (tested)
  dayNight.js        sun, moon, sky colours (tested)
  progression.js     XP, levels, quests, save and load (tested)
  enemies.js         enemy types and behaviour: idle, alert, chase, return (tested)
  cameraRig.js       third-person camera, lock-on, terrain collision (tested)
  worldInput.js      keyboard, mouse, gamepad and touch controls (tested)
  world3d.js         builds the 3D world (terrain, sky, forests, camps, temple)
  minimap.js         mini-map and full map
  worldHud.js        HUD, banners, toasts
  WorldGame.js       the game controller
```

The fighter, combat, AI, model and sound code from the arena mode is shared. The fighter gained optional terrain, sprint and walkability support that does not change the arena game.


## Playing on a phone or tablet

Both modes work on touch screens: an on-screen stick and buttons, drag-to-look in the open world, and small pause / map / sound / fullscreen buttons. Turn the phone sideways.

**Try it on your phone while developing:**

```bash
npm run dev:phone     # same as npm run dev, but reachable from other devices
```

Keep the phone and computer on the same Wi-Fi, then open the "Network" address the terminal prints (for example `http://192.168.1.23:5173/world.html`) on the phone. If it will not load, allow Node through your computer's firewall.

**Share it with anyone:** deploy the `dist/` folder (`npm run build`) to any static host (Vercel, Netlify, GitHub Pages) and open the link on the phone.

Notes:

- Phones automatically use a lighter graphics profile (no bloom glow, smaller shadows, fewer trees, lower resolution). Add `?quality=high` to the address to force full quality, or `?quality=low` on a computer to test the light profile.
- Android: tap the fullscreen button to hide the browser bars; the game then locks to landscape. iPhone has no fullscreen API for web pages, so use Share, then Add to Home Screen, and launch it from the home screen.
- Browsers only play audio after a tap, so the sound starts when you press the start button.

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
