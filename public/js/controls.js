// Key bindings: every action has two key slots, saved in the browser.
// Shapes stay on 1–6, and Esc always closes things.

export const ACTIONS = [
  { id: 'up', label: 'Move up', keys: ['KeyW', 'ArrowUp'] },
  { id: 'down', label: 'Move down', keys: ['KeyS', 'ArrowDown'] },
  { id: 'left', label: 'Move left', keys: ['KeyA', 'ArrowLeft'] },
  { id: 'right', label: 'Move right', keys: ['KeyD', 'ArrowRight'] },
  { id: 'jump', label: 'Jump · double jump', keys: ['Space', ''] },
  { id: 'run', label: 'Run (hold) · run + jump = long jump', keys: ['ShiftLeft', 'ShiftRight'] },
  { id: 'crouch', label: 'Slide crush · in the air: ground pound', keys: ['KeyC', 'ControlLeft'] },
  { id: 'skill', label: 'Shape skill (also a quick right click in 2D view)', keys: ['KeyF', ''] },
  { id: 'fire', label: 'Fire power (auto-aim)', keys: ['KeyJ', ''] },
  { id: 'reload', label: 'Restart arena', keys: ['KeyR', ''] },
  { id: 'prevWeapon', label: 'Previous power', keys: ['KeyZ', ''] },
  { id: 'nextWeapon', label: 'Next power', keys: ['KeyX', ''] },
  { id: 'prevShape', label: 'Previous shape', keys: ['KeyQ', ''] },
  { id: 'nextShape', label: 'Next shape · talk · chop, smash, build', keys: ['KeyE', ''] },
  { id: 'shop', label: 'Shop (in the Shape Mart, the Car Show and the Property office)', keys: ['KeyB', ''] },
  { id: 'potion', label: 'Drink a health potion', keys: ['KeyH', ''] },
  { id: 'car', label: 'Get in or out of your car', keys: ['KeyN', ''] },
  { id: 'bomb', label: 'Throw a bomb at your aim', keys: ['KeyG', ''] },
  { id: 'inventory', label: 'Inventory · equipment · items', keys: ['KeyI', ''] },
  { id: 'tree', label: 'Skill tree', keys: ['KeyK', ''] },
  { id: 'pets', label: 'Pets', keys: ['KeyP', ''] },
  { id: 'map', label: 'World map', keys: ['Tab', ''] },
  { id: 'worlds', label: 'Worlds: missions, adventures, races', keys: ['KeyO', ''] },
  { id: 'chat', label: 'Chat', keys: ['Enter', ''] },
  { id: 'music', label: 'Music on/off', keys: ['KeyM', ''] },
  { id: 'view', label: 'Switch camera: third person / 2D', keys: ['KeyV', ''] },
  { id: 'mouse', label: 'Mouse lock on / off (3D view: the mouse turns the camera)', keys: ['KeyL', ''] },
  { id: 'zoomIn', label: 'Zoom in (or scroll the mouse wheel)', keys: ['Equal', 'NumpadAdd'] },
  { id: 'zoomOut', label: 'Zoom out', keys: ['Minus', 'NumpadSubtract'] },
];
const STORE = 'shape.keys';
const defaults = () => Object.fromEntries(ACTIONS.map((a) => [a.id, a.keys.slice()]));
let binds = defaults();
try { Object.assign(binds, JSON.parse(localStorage.getItem(STORE)) || {}); } catch { /* no storage */ }
const save = () => { try { localStorage.setItem(STORE, JSON.stringify(binds)); } catch { /* no storage */ } };

export const is = (action, code) => !!code && (binds[action] || []).includes(code);
export const keysFor = (action) => (binds[action] || []).filter(Boolean);
export const RESERVED = new Set(['Escape', 'Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6']);

// Set one slot. A key already used elsewhere moves here (and leaves the other action).
export function setBind(action, slot, code) {
  if (RESERVED.has(code)) return false;
  for (const a in binds) binds[a] = binds[a].map((k) => (k === code ? '' : k));
  binds[action][slot] = code;
  save();
  return true;
}
export function clearBind(action, slot) { binds[action][slot] = ''; save(); }
export function resetBinds() { binds = defaults(); save(); }

export function keyName(code) {
  if (!code) return '—';
  const names = { Space: 'Space', ShiftLeft: 'Left Shift', ShiftRight: 'Right Shift', ControlLeft: 'Left Ctrl', ControlRight: 'Right Ctrl',
    AltLeft: 'Left Alt', AltRight: 'Right Alt', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter',
    Tab: 'Tab', Backspace: 'Backspace', CapsLock: 'Caps Lock', Backquote: '`', Minus: '-', Equal: '=', BracketLeft: '[', BracketRight: ']',
    Semicolon: ';', Quote: "'", Comma: ',', Period: '.', Slash: '/', Backslash: '\\' };
  if (names[code]) return names[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
export const keyLabel = (action) => keyName(keysFor(action)[0]);
export const slots = (action) => (binds[action] || ['', '']).slice(0, 2);
