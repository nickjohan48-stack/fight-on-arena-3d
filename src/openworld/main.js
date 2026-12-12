import '../style.css';
import '../ui.css';
import '../mobile.css';
import '../a11y.css';
import './world.css';
import { WorldGame } from './WorldGame.js';
import { bootGame } from '../boot.js';

bootGame(() => new WorldGame());
