// Real desktop input, including the browser's native Pointer Lock API.
import assert from 'node:assert/strict';
import { readFile, stat } from 'node:fs/promises';
import { chromium } from 'playwright';
import { CAMPAIGN_LEVELS } from '../src/gameplay/levels.js';

const game = process.argv[2] || 'dist/index.html';
const remote = /^https?:/.test(game);
const url = remote ? game : 'https://smash.test/';
const settings = 'smash_rm_settings_v1';
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
try {
  // file: URLs have browser-specific storage behavior. Give the standalone
  // build an HTTPS origin and seed preferences only once, before navigation.
  const page = await browser.newPage({
    viewport: { width: 1000, height: 680 },
    storageState: {
      cookies: [],
      origins: [{
        origin: new URL(url).origin,
        localStorage: [{ name: settings, value: JSON.stringify({ graphics: 'auto', sound: false, lang: 'es' }) }],
      }],
    },
  });
  if (!remote) {
    await page.route(url, route => route.fulfill({ path: game, contentType: 'text/html; charset=utf-8' }));
  }
  const errors = [];
  page.setDefaultTimeout(60000);
  page.on('pageerror', error => errors.push(error.message));
  page.on('console', msg => {
    if (msg.type() === 'error') errors.push(msg.text());
  });
  await page.addInitScript(() => {
    // Observe what reached WebGL, independent of how many objects happen to
    // be visible on either side of the player.
    window.probe = { compiles: 0 };
    const gl = WebGL2RenderingContext.prototype;
    const { getUniformLocation, uniformMatrix4fv, uniform3f, compileShader } = gl;
    const names = new WeakMap();
    gl.getUniformLocation = function (program, name) {
      const loc = getUniformLocation.call(this, program, name);
      if (loc) names.set(loc, name);
      return loc;
    };
    gl.uniformMatrix4fv = function (loc, transpose, value, ...rest) {
      if (names.get(loc) === 'viewProjection') probe.forward = [value[3], value[7], value[11]];
      return uniformMatrix4fv.call(this, loc, transpose, value, ...rest);
    };
    gl.uniform3f = function (loc, x, y, z) {
      if (names.get(loc) === 'eye') {
        probe.eye = [x, y, z];
        if (probe.origin && !probe.step && (x !== probe.origin[0] || z !== probe.origin[2])) {
          probe.step = probe.eye;
        }
      }
      return uniform3f.call(this, loc, x, y, z);
    };
    gl.compileShader = function (shader) {
      probe.compiles++;
      return compileShader.call(this, shader);
    };
  });
  const press = key => page.keyboard.press(key);
  const sensitivity = () => page.evaluate(key => JSON.parse(localStorage.getItem(key))?.mouseSensitivity, settings);
  const click = id => page.locator('#' + id).click();
  const active = () =>
    page.waitForFunction(
      () => document.pointerLockElement?.id === 'screen' && document.body.classList.contains('fps-active')
    );
  const unlocked = () =>
    page.waitForFunction(() => !document.pointerLockElement && !document.body.classList.contains('fps-active'));
  const frame = () => page.evaluate(() => new Promise(requestAnimationFrame));
  const checkGL = async () => {
    assert.equal(await page.evaluate(() => document.querySelector('#screen').getContext('webgl2').getError()), 0);
    assert.deepEqual(errors, []);
  };
  await page.goto(url);
  await page.waitForSelector('#level-chips button');
  const checkLevels = async lang => {
    const captions = await page.locator('#level-chips button').allTextContents();
    assert.equal(captions.length, CAMPAIGN_LEVELS.length);
    CAMPAIGN_LEVELS.forEach((level, index) => {
      assert.ok(level.name[lang] && captions[index].includes(level.name[lang]), captions[index]);
    });
  };
  await checkLevels('es');
  assert.equal(await page.locator('#repository-link').getAttribute('href'), 'https://github.com/wincrack07/smash-rm');
  assert.match(await page.locator('.landing-foot').innerText(), /@wincrack07/);
  await click('license-open');
  await page.waitForSelector('#license-dialog[open]');
  const license = await readFile(new URL('../LICENSE', import.meta.url), 'utf8');
  assert.equal((await page.locator('#license-text').textContent()).trim(), license.trim().replaceAll('\r\n', '\n'));
  await press('Escape');
  await page.waitForSelector('#license-dialog[open]', { state: 'detached' });
  await click('menu-toggle');
  await click('menu-settings');
  await page.selectOption('#sel-lang', 'en');
  await checkLevels('en');
  assert.equal(await page.locator('#license-open').textContent(), 'MIT License');
  await page.selectOption('#sel-lang', 'es');
  await press('Escape');
  console.log('OK · campaign titles in both languages, repository, credit and bundled license');
  await click('enter-btn');
  await active();
  await page.waitForFunction(() => window.probe.eye && window.probe.forward);
  await page.waitForFunction(name => document.querySelector('#boss-lvl-title').textContent === name,
    CAMPAIGN_LEVELS[0].name.es);
  assert.equal(await page.locator('#hint-bar').getAttribute('data-mode'), 'fps');
  const view = () => page.evaluate(() => window.probe);
  const before = await view();
  // Continue turning after passing the edge of the viewport.
  await page.mouse.move(590, 340);
  await frame();
  const center = await view();
  await page.mouse.move(1790, 266);
  await frame();
  const after = await view();
  const [x, y, z] = after.forward;
  assert.ok(x * center.forward[0] + z * center.forward[2] < -0.5, 'turn past the edge');
  assert.ok(y > center.forward[1], 'moving the mouse up should look up');
  assert.deepEqual(after.eye, before.eye, 'looking alone should never walk');
  // After turning around, the player faces the nearby wall. Sample the
  // first step before collision clamps the next one to the room boundary.
  await page.evaluate(() => { probe.origin = probe.eye; });
  await page.keyboard.down('w');
  await page.waitForFunction(() => window.probe.step);
  await page.keyboard.up('w');
  const { step } = await view();
  const dx = step[0] - after.eye[0],
    dz = step[2] - after.eye[2];
  assert.ok(dx * x + dz * z > 0 && Math.abs(dx * z - dz * x) < 0.001, 'W moves along the view');
  await page.mouse.wheel(0, 120);
  await page.waitForFunction(() => document.querySelector('.weapon-slot.active').textContent.includes('Mazo'));
  await page.mouse.down();
  await page.mouse.up();
  await frame();
  assert.equal((await view()).compiles, before.compiles, 'changing weapons and striking must reuse shaders');
  await press('Escape');
  await unlocked();
  await page.waitForSelector('#modal-pause.open');
  await click('pause-settings-btn');
  await page.locator('#sensitivity').focus();
  await press('ArrowRight');
  assert.equal(await page.locator('#sensitivity-value').innerText(), '105%');
  assert.equal(await sensitivity(), 1.05);
  await press('Escape');
  await click('pause-resume-btn');
  await active();
  console.log('OK · FPS, relative movement, wheel, Escape, sensitivity and resume');
  for (const [key, mode] of [
    ['m', 'map'],
    ['f', 'photo'],
  ]) {
    await press(key);
    await unlocked();
    await page.waitForSelector('#' + mode + '-ui.active');
    if (mode === 'photo') {
      const [download] = await Promise.all([page.waitForEvent('download'), click('photo-save-btn')]);
      assert.match(download.suggestedFilename(), /\.png$/);
      assert.ok((await stat(await download.path())).size > 10000, 'non-empty photo');
    }
    await click(mode + '-resume-btn');
    await active();
  }
  await press('c');
  await unlocked();
  await page.waitForSelector('#modal-characters.open');
  await press('Escape');
  await click('pause-resume-btn');
  await active();
  await page.evaluate(() => document.exitPointerLock());
  await page.waitForSelector('#modal-pause.open');
  await checkGL();
  console.log('OK · map, photo, names, browser-initiated unlock');
  await page.addInitScript(() => {
    HTMLCanvasElement.prototype.requestPointerLock = undefined;
  });
  await page.reload();
  assert.equal(await sensitivity(), 1.05);
  await click('menu-toggle');
  await click('menu-settings');
  assert.equal(await page.locator('#sensitivity').inputValue(), '105');
  await press('Escape');
  await click('enter-btn');
  await page.waitForSelector('#hint-bar[data-mode="drag"]');
  await page.mouse.move(500, 340);
  await page.mouse.down();
  await page.mouse.move(940, 310);
  await page.mouse.up();
  await frame();
  await press('Escape');
  await page.waitForSelector('#modal-pause.open');
  await click('pause-leave-btn');
  await page.waitForSelector('#landing:not(.hidden)');
  await checkGL();
  console.log('OK · settings persist, drag fallback, clean exit');
} finally {
  await browser.close();
}
