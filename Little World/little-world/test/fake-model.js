// A stand-in for Ollama (and the weather service) for automated tests ONLY.
// The app itself never loads this file.
import http from 'node:http';

export function fakeOllama(log = [], state = {}) {
  Object.assign(state, {
    version: '0.40.26',
    models: [{ name: 'gemma4:12b', size: 7.2e9 }, { name: 'nomic-embed-text:latest', size: 3e8 }],
    running: [{ name: 'gemma4:12b', size: 100, size_vram: 100 }],
    pullFails: false,
    ...state,
  });
  const think = (prompt) => {
    const said = prompt.match(/The player says: "([^"]*)"\nAnswer/)?.[1]?.toLowerCase() || '';
    const actions = [];
    let say = 'test reply to an event';
    if (said) {
      say = `test reply to: ${said}`;
      const act = (type, target = '') => actions.push({ type, target });
      if (/chess/.test(said)) act('play_chess');
      else if (/play with me|tic/.test(said)) act('play_tictactoe');
      else if (/tree/.test(said)) { act('go', 'tree'); act('sit'); }
      else if (/follow/.test(said)) act('follow');
      else if (/come/.test(said)) act('go', 'player');
      else if (/pond/.test(said)) act('go', 'pond');
      else if (/stop/.test(said)) act('stop');
    }
    return { say, actions, remember: /my name is (\w+)/.test(said) ? [`Player's name is ${said.match(/my name is (\w+)/)[1]}`] : [] };
  };
  return http.createServer((req, res) => {
    let raw = '';
    req.on('data', (c) => (raw += c));
    req.on('end', () => {
      const body = raw ? JSON.parse(raw) : null;
      log.push({ url: req.url, headers: req.headers, body });
      const out = (o, status = 200) => { res.writeHead(status, { 'content-type': 'application/json' }); res.end(JSON.stringify(o)); };
      if (req.url.startsWith('/v1/forecast')) return out({
        utc_offset_seconds: -28800,
        current: { temperature_2m: 9, apparent_temperature: 7, weather_code: 63, cloud_cover: 96, wind_speed_10m: 18, is_day: 1 },
        daily: { sunrise: ['2026-12-27T06:56'], sunset: ['2026-12-27T16:52'] },
        hourly: { time: [], precipitation_probability: [], weather_code: [] },
      });
      if (req.url === '/api/version') return out({ version: state.version });
      if (req.url === '/api/tags') return out({ models: state.models });
      if (req.url === '/api/ps') return out({ models: state.running });
      if (req.url === '/api/pull') {
        res.writeHead(200, { 'content-type': 'application/x-ndjson' });
        res.write('{"status":"pulling manifest"}\n');
        if (state.pullFails) return res.end('{"error":"no space left on device"}\n');
        res.write('{"status":"pulling abc","digest":"sha256:abc","total":100,"completed":40}\n{"status":"pulling abc","digest":"sha256:abc","total":100,"completed":100}\n');
        state.models = [...state.models, { name: body.model, size: 7e9 }];
        return res.end('{"status":"success"}\n');
      }
      if (req.url === '/api/chat') {
        if (!state.models.some((m) => m.name === body.model)) return out({ error: `model '${body.model}' not found` }, 404);
        if (!body.messages.length) return out({ done: true, done_reason: 'load' });
        return out({ message: { role: 'assistant', content: JSON.stringify(think(body.messages.at(-1).content)) }, eval_count: 30, eval_duration: 5e8 });
      }
      out({ error: 'not found' }, 404);
    });
  });
}
