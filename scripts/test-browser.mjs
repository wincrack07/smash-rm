// Run after npm run build, with the local Worker running. Optional screenshots
// go in SMASH_SCREENSHOTS. Only browser inputs and public wire data are used.
import assert from 'node:assert/strict';
import { join } from 'node:path';
import { chromium } from 'playwright';

const url = new URL(process.argv[2] || 'http://127.0.0.1:8787/');
const graphics = process.argv[3] || 'low';
assert.ok(['auto', 'low', 'high'].includes(graphics));
const browser = await chromium.launch({
  args: ['--enable-unsafe-swiftshader', '--use-gl=angle', '--use-angle=swiftshader'],
});
const errors = [];
const directory = process.env.SMASH_SCREENSHOTS;
const positions = [null, null];
const contact = Promise.withResolvers();
async function capture(page, label) {
  if (directory) await page.screenshot({ path: join(directory, label + '.png') });
}

async function client(mobile, lang) {
  const page = await browser.newPage({
    viewport: mobile ? { width: 390, height: 844 } : { width: 1110, height: 740 },
    hasTouch: mobile, isMobile: mobile, permissions: ['clipboard-read', 'clipboard-write'],
  });
  page.setDefaultTimeout(45000);
  page.on('pageerror', (err) => { errors.push(err.message); console.error(err); });
  await page.addInitScript(({ lang, graphics }) => {
    localStorage.setItem('smash_rm_settings_v1', JSON.stringify({ sound: false, graphics, lang }));
  }, { lang, graphics });
  const incoming = [];
  page.on('websocket', (ws) => {
    ws.on('framereceived', ({ payload }) => incoming.push(JSON.parse(payload)));
    ws.on('framesent', ({ payload }) => {
      const msg = JSON.parse(payload);
      if (msg.type !== 'move') return;
      positions[mobile ? 1 : 0] = msg.pose;
      const [a, b] = positions;
      if (a && b && Math.hypot(a[0] - b[0], a[1] - b[1]) < 2) contact.resolve();
    });
  });

  // Approach each other, even when the two devices reach the center at
  // different times. Hold forward a few more frames to exercise contact.
  async function approach() {
    let release;
    if (mobile) {
      const cdp = await page.context().newCDPSession(page);
      const { x, y, width, height } = await page.locator('#touch-joy').boundingBox();
      const touch = (type, dy) => cdp.send('Input.dispatchTouchEvent', {
        type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + width / 2, y: y + height / 2 + dy }],
      });
      await touch('touchStart', 0);
      await touch('touchMove', -32);
      release = () => touch('touchEnd');
    } else {
      if (!await page.evaluate(() => Boolean(document.pointerLockElement))) {
        await page.mouse.click(555, 370);
      }
      await page.waitForFunction(() => document.pointerLockElement?.id === 'screen');
      await page.keyboard.down('w');
      release = () => page.keyboard.up('w');
    }
    let timer;
    try {
      await Promise.race([contact.promise, new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error('Players did not meet: ' + JSON.stringify(positions))), 45000);
      })]);
      await frames(page, 3);
    } finally {
      clearTimeout(timer);
      await release();
    }
  }
  return { page, incoming, approach };
}

const visible = (page, selector) => page.locator(selector).waitFor({ state: 'visible' });
const text = (page, selector) => page.locator(selector).innerText();
const pick = (page, name, list = '#operator-picker') => page.click(list + ' [data-operator="' + name + '"]');
const frames = (page, n) => page.evaluate((n) => new Promise((resolve) => {
  const frame = () => --n === 0 ? resolve() : requestAnimationFrame(frame);
  requestAnimationFrame(frame);
}), n);

const host = await client(false, 'es'), guest = await client(true, 'en');
const a = host.page, b = guest.page;
try {
  await a.goto(url.href);
  await visible(a, '#room-chips button:first-child');
  await capture(a, 'home');
  await a.click('#create-room');
  assert.equal(await a.locator('#operator-picker button').count(), 6);
  await a.fill('#player-name', 'Nora');
  await pick(a, 'luna');
  await capture(a, 'duel');
  await a.click('#room-submit');
  await visible(a, '#room-code');
  const code = await text(a, '#room-code');
  await a.click('#room-lobby [data-copy="link"]');
  const invite = await a.evaluate(() => navigator.clipboard.readText());
  assert.equal(invite, url.origin + '/?sala=' + code);
  await b.goto(invite);
  await visible(b, '#room-code-input');
  assert.equal(await b.inputValue('#room-code-input'), code);
  await b.fill('#player-name', 'Kai');
  await pick(b, 'glitch');
  await capture(b, 'invite');
  await b.tap('#room-submit');
  await visible(a, '#lobby-players li:nth-child(2)');
  await visible(b, '#lobby-players li:nth-child(2)');
  await b.tap('#change-operator summary');
  await pick(b, 'echo', '#lobby-picker');
  await visible(a, '#lobby-players [title="Echo"]');
  await b.reload();
  await visible(b, '#lobby-players [title="Echo"]');
  assert.equal(await b.locator('#lobby-start').isVisible(), false);
  assert.equal(await b.locator('#lobby-players li').count(), 2);
  assert.equal(guest.incoming.filter((m) => m.type === 'welcome').at(-1).self,
    guest.incoming.find((m) => m.type === 'welcome').self);
  await capture(b, 'waiting');
  console.log('OK · invite, mobile character change, reload and seat recovery');

  await a.click('#lobby-start');
  await Promise.all([visible(a, '#game-ui.active'), visible(b, '#game-ui.active')]);
  await Promise.all([visible(a, '#life-label'), visible(b, '#life-label')]);
  assert.equal(await a.getAttribute('#my-operator', 'data-character'), 'luna');
  assert.equal(await b.getAttribute('#my-operator', 'data-character'), 'echo');
  await Promise.all([host.approach(), guest.approach()]);
  await Promise.all([frames(a, 4), frames(b, 4)]);
  assert.ok(positions[0][1] > positions[1][1], 'Players ran through each other');
  assert.ok(positions[0][1] < 4.55 && positions[1][1] > -4.55, 'Both players must advance');
  await capture(a, 'vs-host');
  await capture(b, 'vs-guest');
  await b.tap('#touch-smash');
  await a.waitForFunction(() => document.querySelector('#life-label').textContent !== 'Vida 100');
  console.log('OK · desktop movement and touch joystick, mobile hit', await text(a, '#life-label'));
  await a.keyboard.press('2');
  await a.mouse.down();
  await a.mouse.up();
  await b.waitForFunction(() => document.querySelector('#life-label').textContent !== 'HP 100');
  await capture(b, 'vs-hit');
  await a.waitForTimeout(650);
  await a.mouse.down();
  await a.mouse.up();
  await a.waitForFunction(() => document.querySelector('#ko-count').textContent.startsWith('1/'));
  await capture(a, 'vs-ko');
  await b.waitForFunction(() => ['Shield', 'HP 100'].includes(document.querySelector('#life-label').textContent));
  const combat = (client) => client.incoming.flatMap((m) => m.combat || []);
  assert.ok(combat(guest).some((ev) => ev.ko));
  assert.ok(combat(guest).some((ev) => ev.type === 'spawn'));
  assert.deepEqual(combat(host), combat(guest));
  console.log('OK · desktop hit, KO, respawn and matching combat events');

  await a.keyboard.press('Escape');
  await a.waitForFunction(() => !document.pointerLockElement);
  await a.click('#room-end');
  await Promise.all([visible(a, '#modal-invoice.open'), visible(b, '#modal-invoice.open')]);
  assert.equal(await text(a, '#inv-total'), await text(b, '#inv-total'));
  assert.match(await text(b, '#duel-winner'), /Nora/);
  await capture(a, 'vs-result');
  await capture(b, 'vs-mobile-result');
  await a.click('#inv-home-btn');
  await visible(b, '#inv-again-btn');
  assert.match(await text(b, '#duel-winner'), /Nora/);
  await b.tap('#inv-again-btn');
  await visible(b, '#game-ui.active');
  assert.equal(await text(b, '#ko-count'), '0/5 KO');
  await b.tap('#room-hud');
  await b.tap('#pause-leave-btn');
  assert.equal(a.url(), url.href);
  assert.equal(b.url(), url.href);
  assert.deepEqual(errors, []);
  console.log('OK · winner preserved on host exit, rematch and clean exit');
} catch (err) {
  for (const [client, label] of [[host, 'host'], [guest, 'guest']]) {
    console.error(label, client.incoming.slice(-5).map((m) => [m.type, m.pose, m.combat]));
    await capture(client.page, 'failure-' + label).catch(() => {});
  }
  throw err;
} finally {
  await browser.close();
}
