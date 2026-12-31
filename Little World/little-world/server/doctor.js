// Run "check.bat" (or: npm run check) to see exactly what works and what to fix.
import { loadConfig, configError } from './config.js';
import { diagnose, chat, findBinary, startOllama, warm } from './ollama.js';
import { SCHEMA, buildMessages, sanitizeReply } from './prompt.js';

const ok = (s) => console.log(`  [ OK ] ${s}`);
const bad = (s) => console.log(`  [FAIL] ${s}`);
const fix = (ai) => {
  console.log(`\n  ${ai.title}\n  ${ai.detail}`);
  for (const c of ai.commands) console.log(`\n      ${c}`);
  console.log('');
};

console.log('\n  Little World - checking his mind\n');
const config = loadConfig();
if (configError) bad(configError);
if (typeof AbortSignal.any === 'function') ok(`Node ${process.versions.node}`);
else { bad(`Node ${process.versions.node} is too old. Install Node 20 or newer from https://nodejs.org`); process.exit(1); }

const binary = findBinary();
let ai = await diagnose(config.ollama);
if (ai.state === 'not_running' && config.ollama.autoStart !== false && startOllama(config.ollama)) {
  console.log('  ...starting Ollama');
  for (let i = 0; i < 20 && ai.state === 'not_running'; i++) {
    await new Promise((r) => setTimeout(r, 1000));
    ai = await diagnose(config.ollama);
  }
}

if (binary) ok(`Ollama found: ${binary}`);
else if (ai.version) ok('Ollama is reachable (its program file was not found on PATH)');
else bad('Ollama program not found');
if (ai.version) ok(`Ollama ${ai.version} is running at ${config.ollama.baseUrl}`);
else bad(`Nothing answering at ${config.ollama.baseUrl}`);
if (!ai.ready) { if (ai.version) bad(ai.title); fix(ai); process.exit(1); }
ok(`Model downloaded: ${ai.model}`);

try {
  console.log('  ...loading the model (the first time can take a minute)');
  await warm(config.ollama);
  ok('Model loaded');
  console.log('  ...asking him something');
  const started = Date.now();
  const messages = buildMessages(config, { event: { type: 'player_said', text: 'Hi. Can you come over here?' }, world: { doing: 'standing by the pond' } });
  const { reply, tokensPerSecond } = await chat(config.ollama, messages, SCHEMA);
  const r = sanitizeReply(reply);
  ok(`Reply in ${((Date.now() - started) / 1000).toFixed(1)}s${tokensPerSecond ? ` (${tokensPerSecond} tokens/s)` : ''}`);
  console.log(`\n      He said:  ${r.say || '(nothing)'}\n      He does:  ${r.actions.map((a) => `${a.type} ${a.target}`.trim()).join(', ') || '(nothing)'}\n`);
  if (!r.actions.length) console.log('  Note: he did not include a "go" action. If that keeps happening, try a larger model.');
  const after = await diagnose(config.ollama);
  if (after.gpuPercent === 100) ok('Running entirely on the graphics card');
  else if (after.gpuPercent != null) console.log(`  [WARN] Only ${after.gpuPercent}% of the model is on the graphics card, so replies will be slower.\n         Close games and other GPU-heavy programs, or lower ollama.contextTokens in config.json.`);
  console.log('\n  Everything needed is in place. Start him with start.bat\n');
} catch (err) {
  bad(err.message);
  process.exit(1);
}
