import './style.css';
import './ui.css';
import './mobile.css';
import './a11y.css';
import { Game } from './game/Game.js';
import { bootGame } from './boot.js';

// Beyond this one line the game builds itself: see src/game/Game.js.
bootGame(() => new Game());
