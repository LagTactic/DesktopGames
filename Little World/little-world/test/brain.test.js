import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Brain } from '../public/js/brain.js';

test('what you say interrupts his musing, and is answered', async () => {
  globalThis.document = { hidden: false };
  const asked = [], said = [];
  globalThis.fetch = (url, { body, signal }) => {
    const { event } = JSON.parse(body);
    asked.push(event.type);
    if (event.type === 'player_said') return Promise.resolve(Response.json({ say: 'Yes?', actions: [], remember: [] }));
    return new Promise((resolve, reject) => signal.addEventListener('abort', () => reject(new Error('aborted'))));
  };
  const notes = [];
  const ui = { typing: false, log() {}, say: (t) => said.push(t), thinking() {}, note: (t) => notes.push(t) };
  const brain = new Brain({ ui, world: () => ({}), perform() {}, fallback() {}, inGame: () => false });
  brain.configure({ ai: { ready: true } });

  const musing = brain.notice('idle_thought', '', { important: true });
  await brain.talk('hello?');
  assert.equal(await musing, false);
  await new Promise((r) => setTimeout(r, 20));
  assert.deepEqual(asked, ['idle_thought', 'player_said']);
  assert.deepEqual(said, ['Yes?']);
  assert.deepEqual(notes, []);
  assert.deepEqual(brain.history.map((h) => h.who), ['player', 'you']);
});
