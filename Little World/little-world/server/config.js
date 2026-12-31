// Loads config.json (created from config.example.json on first run).
// Re-read on every request so you can edit it without restarting.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const EXAMPLE = path.join(ROOT, 'config.example.json');
const configPath = () => process.env.LITTLE_WORLD_CONFIG || path.join(ROOT, 'config.json');

let lastGood = null;
export let configError = null;

function merge(base, over) {
  if (!over || typeof over !== 'object' || Array.isArray(over)) return over === undefined ? base : over;
  const out = { ...(base && typeof base === 'object' ? base : {}) };
  for (const [k, v] of Object.entries(over)) out[k] = merge(out[k], v);
  return out;
}

export function loadConfig() {
  const defaults = JSON.parse(fs.readFileSync(EXAMPLE, 'utf8'));
  const file = configPath();
  try {
    if (!fs.existsSync(file)) fs.copyFileSync(EXAMPLE, file);
    // Strip a UTF-8 BOM, which Windows Notepad may add.
    const user = JSON.parse(fs.readFileSync(file, 'utf8').replace(/^\uFEFF/, ''));
    lastGood = merge(defaults, user);
    configError = null;
  } catch (err) {
    configError = `config.json could not be read (${err.message})`;
  }
  return lastGood || defaults;
}
