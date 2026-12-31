// Stockfish (UCI) running in a Web Worker. One search at a time, queued.
export class Engine {
  constructor() {
    this.queue = Promise.resolve();
    this.listener = null;
    this.current = null;
    this.ready = this.#boot();
  }

  async #boot() {
    const threaded = globalThis.crossOriginIsolated;
    try {
      await this.#start(threaded ? 'stockfish-19-lite.js' : 'stockfish-19-lite-single.js', threaded);
    } catch (err) {
      if (!threaded) throw err;
      this.worker.terminate();
      await this.#start('stockfish-19-lite-single.js', false);
    }
  }

  async #start(file, threaded) {
    this.worker = new Worker(`vendor/${file}`);
    this.worker.onmessage = (e) => this.listener?.(String(e.data));
    const failed = new Promise((_, reject) => {
      this.worker.onerror = (e) => reject(new Error(e.message || 'Stockfish failed to load'));
      setTimeout(() => reject(new Error('Stockfish did not respond')), 20000);
    });
    failed.catch(() => {});
    await Promise.race([this.#until('uci', 'uciok'), failed]);
    if (threaded) {
      const threads = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
      this.worker.postMessage(`setoption name Threads value ${threads}`);
    }
    this.worker.postMessage('setoption name Hash value 64');
    await Promise.race([this.#until('isready', 'readyok'), failed]);
  }

  #until(command, token) {
    return new Promise((resolve) => {
      this.listener = (line) => { if (line.startsWith(token)) resolve(); };
      this.worker.postMessage(command);
    });
  }

  /**
   * Analyse a position. Scores are from the side to move.
   * @returns {Promise<{fen:string, depth:number, lines:{uci:string, pv:string[], cp:number, mate:number|null}[]}>}
   */
  search(fen, { depth = 14, movetime = 2000, multipv = 1, searchmoves = null } = {}) {
    const run = async () => {
      await this.ready;
      const lines = [];
      let reached = 0;
      return new Promise((resolve) => {
        this.current = fen;
        this.listener = (line) => {
          if (line.startsWith('info ') && line.includes(' pv ') && !/ (lower|upper)bound/.test(line)) {
            const d = Number(/ depth (\d+)/.exec(line)?.[1] || 0);
            const k = Number(/ multipv (\d+)/.exec(line)?.[1] || 1);
            const score = / score (cp|mate) (-?\d+)/.exec(line);
            if (!score) return;
            const n = Number(score[2]);
            const mate = score[1] === 'mate' ? n : null;
            // Mate scores become large centipawn values so they sort correctly.
            const cp = mate === null ? n : (n > 0 ? 100000 - n * 100 : -100000 - n * 100);
            const pv = line.split(' pv ')[1].trim().split(' ');
            lines[k - 1] = { uci: pv[0], pv, cp, mate };
            reached = Math.max(reached, d);
          } else if (line.startsWith('bestmove')) {
            this.listener = null;
            this.current = null;
            resolve({ fen, depth: reached, lines: lines.filter(Boolean) });
          }
        };
        this.worker.postMessage(`setoption name MultiPV value ${multipv}`);
        this.worker.postMessage(`position fen ${fen}`);
        const only = searchmoves ? ` searchmoves ${searchmoves.join(' ')}` : '';
        this.worker.postMessage(`go depth ${depth} movetime ${movetime}${only}`);
      });
    };
    const result = this.queue.then(run);
    this.queue = result.catch(() => {});
    return result;
  }

  stop() {
    if (this.current) this.worker.postMessage('stop');
  }
}
