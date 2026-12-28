// Bake one lightweight character sheet from the in-game models. This is only
// needed when the models change, never during a normal build or a match.
import { chromium } from 'playwright';
import { build } from 'esbuild';
import { writeFile } from 'node:fs/promises';

const bundle = await build({
  stdin: {
    resolveDir: process.cwd(),
    contents: `
      import * as THREE from 'three';
      import { OPERATORS } from './src/multiplayer/protocol.js';
      import { equipOperator } from './src/characters/operators.js';
      const size = 216;
      const scene = new THREE.Scene();
      const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true });
      renderer.setSize(size * OPERATORS.length, size);
      const camera = new THREE.OrthographicCamera(-0.48, 0.48, 0.48, -0.48, 0.1, 20);
      camera.position.set(1.28, 2.15, -3.6);
      camera.lookAt(0, 1.567, 0);
      scene.add(new THREE.HemisphereLight(0xf1fcff, 0xafc6c9, 1.2));
      function light(x, y, z, color, intensity) {
        const lamp = new THREE.DirectionalLight(color, intensity);
        lamp.position.set(x, y, z);
        scene.add(lamp);
      }
      light(2, 4, -4, 0xfff5ef, 2.2);
      light(-3, 4, 2, 0xcceeff, 4.1);
      light(-1, -1, -1, 0x8ebdff, 0.3);
      const rig = new THREE.Group(), stock = new THREE.Group();
      stock.name = 'stock';
      rig.add(stock);
      scene.add(rig);
      renderer.setScissorTest(true);
      for (const [i, {id}] of OPERATORS.entries()) {
        equipOperator(rig, id);
        renderer.setScissor(size*i, 0, size, size);
        renderer.setViewport(size*i, 0, size, size);
        renderer.render(scene, camera);
      }
      window.portraits = renderer.domElement.toDataURL('image/webp', 0.92).split(',')[1];
    `,
  },
  bundle: true, write: false, format: 'iife',
});
const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader'] });
try {
  const page = await browser.newPage();
  await page.addScriptTag({ content: bundle.outputFiles[0].text });
  const b64 = await page.evaluate(() => window.portraits);
  await writeFile('assets/operators.webp', Buffer.from(b64, 'base64'));
} finally {
  await browser.close();
}
