// Exercise the delivered game with real input handlers and WebGL. Keep the
// browser, viewport and renderer identical when comparing two builds.
import assert from 'node:assert/strict';
import { pathToFileURL } from 'node:url';
import { chromium } from 'playwright';

const [html = 'dist/index.html', graphics = 'auto'] = process.argv.slice(2);
assert.ok(['auto', 'low', 'high'].includes(graphics));
const browser = await chromium.launch({
  args: process.env.SMASH_NATIVE_GL ? [] : ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
try {
  const errors = [];
  const page = await browser.newPage({ viewport: { width: 1100, height: 700 } });
  page.on('pageerror', e => errors.push(e.message));
  page.on('console', msg => { if (msg.type() === 'error') errors.push(msg.text()); });
  await page.addInitScript(mode => {
    localStorage.setItem('smash_rm_settings_v1', JSON.stringify({ graphics: mode, sound: false, lang: 'es' }));
    const stats = window.benchmark = { draws: 0, triangles: 0, compiles: 0, broken: 0 };
    const gl = WebGL2RenderingContext.prototype;
    for (const name of ['drawArrays', 'drawElements', 'drawArraysInstanced', 'drawElementsInstanced', 'compileShader']) {
      const original = gl[name];
      gl[name] = function (...args) {
        if (name === 'compileShader') stats.compiles++;
        else {
          stats.draws++;
          const indexed = name.startsWith('drawElements');
          const instances = name.endsWith('Instanced') ? args[indexed ? 4 : 3] : 1;
          if (args[0] === this.TRIANGLES) stats.triangles += args[indexed ? 1 : 2] * instances / 3;
        }
        return original.apply(this, args);
      };
    }
    const text = CanvasRenderingContext2D.prototype.fillText;
    CanvasRenderingContext2D.prototype.fillText = function (...args) {
      const match = /^(\d+)\/\d+ OBJ/.exec(args[0]);
      if (match) stats.broken = Number(match[1]);
      return text.apply(this, args);
    };
  }, graphics);
  await page.goto(pathToFileURL(html).href);
  await page.waitForSelector('#room-chips button');
  const result = await page.evaluate(async () => {
    const stats = window.benchmark;
    const tick = () => new Promise(requestAnimationFrame);
    const key = (key, down = true) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { key }));
    const tap = k => { key(k); key(k, false); };
    const canvas = document.getElementById('screen');
    const gl = canvas.getContext('webgl2');
    const frames = [];
    await tick();
    document.querySelector('#room-chips button').click();
    stats.compiles = stats.draws = stats.triangles = 0;
    const start = performance.now();
    document.getElementById('enter-btn').click();
    let last = start;
    for (let i = 0; i < 54; i++) {
      if (i === 14) { tap('2'); tap(' '); }
      if (i === 22) { key('w'); key('ArrowRight'); }
      if (i === 30) { key('ArrowRight', false); key('ArrowLeft'); }
      if (i === 38) { key('w', false); key('ArrowLeft', false); key('a'); }
      if (i === 46) key('a', false);
      await tick();
      // Drain queued GPU work once at the end instead of stalling each frame.
      if (i === 53) gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, new Uint8Array(4));
      const now = performance.now();
      frames.push({ ...stats, duration: now - last });
      last = now;
      stats.draws = stats.triangles = stats.compiles = 0;
    }
    return { frames, width: canvas.width, height: canvas.height, elapsed: Math.round(last - start) };
  });
  assert.deepEqual(errors, []);
  const { frames, width, height, elapsed } = result;
  const median = values => values.sort((a, b) => a - b)[values.length >> 1];
  const stages = { office: frames.slice(2, 14), impact: frames.slice(14, 22), movement: frames.slice(22) };
  console.log({ html, graphics, frames: frames.length, elapsedMs: elapsed, finalBuffer: [width, height], broken: frames.at(-1).broken });
  console.table(Object.entries(stages).map(([stage, rows]) => ({
    stage,
    medianDraws: median(rows.map(r => r.draws)),
    medianTriangles: Math.round(median(rows.map(r => r.triangles))),
    shaderCompiles: rows.reduce((sum, r) => sum + r.compiles, 0),
    averageMs: Math.round(rows.reduce((sum, r) => sum + r.duration, 0) / rows.length),
    worstMs: Math.round(Math.max(...rows.map(r => r.duration))),
  })));
  assert.ok(frames.at(-1).broken > 0, 'The hammer did not destroy any objects');
  assert.ok(frames.every(f => f.draws > 0), 'Expected every frame to render');
} finally {
  await browser.close();
}
