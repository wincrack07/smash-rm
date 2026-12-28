import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';
import {
  createGrafanaTvTexture,
  createRealMonitorTexture,
  createAquamanPosterTexture,
} from '../engine/realOfficeTextures.js';

let cachedOfficeAssets = null;

function getOfficeAssets(seedText) {
  if (cachedOfficeAssets && cachedOfficeAssets.seedText === seedText) return cachedOfficeAssets;
  cachedOfficeAssets?.dispose();
  const screens = [];
  const screensCracked = new Array(5).fill(null);
  for (let i = 0; i < 5; i++) {
    screens.push(createRealMonitorTexture(i, seedText, false));
  }
  const grafanaTex = createGrafanaTvTexture(false);
  let grafanaCracked = null;

  cachedOfficeAssets = {
    seedText,
    dispose() {
      for (const t of [grafanaTex, grafanaCracked, this.aquamanTex, ...screens, ...screensCracked]) t?.dispose();
    },
    whiteDeskMat: new THREE.MeshStandardMaterial({ color: '#f1f0ec', roughness: 0.42, metalness: 0.04 }),
    whiteMetalMat: new THREE.MeshStandardMaterial({ color: '#e6e6e2', roughness: 0.36, metalness: 0.42 }),
    dividerMat: new THREE.MeshStandardMaterial({ color: '#759895', roughness: 0.88, metalness: 0.02 }),
    pipingMat: new THREE.MeshStandardMaterial({ color: '#92e1c2', roughness: 0.44, metalness: 0.25 }),
    shellMat: new THREE.MeshStandardMaterial({ color: '#394652', roughness: 0.38, metalness: 0.35 }),
    deskPadDarkMat: new THREE.MeshStandardMaterial({ color: '#1b1d20', roughness: 0.82, metalness: 0.04 }),
    deskPadGrayMat: new THREE.MeshStandardMaterial({ color: '#8f9498', roughness: 0.85, metalness: 0.02 }),
    blackMeshMat: new THREE.MeshStandardMaterial({ color: '#212326', roughness: 0.78, metalness: 0.08 }),
    blackMatteMat: new THREE.MeshStandardMaterial({ color: '#191b1d', roughness: 0.45, metalness: 0.32 }),
    leatherMat: new THREE.MeshStandardMaterial({ color: '#1d1f22', roughness: 0.36, metalness: 0.14 }),
    aluMat: new THREE.MeshStandardMaterial({ color: '#cfd3d6', roughness: 0.24, metalness: 0.85 }),
    chromeMat: new THREE.MeshStandardMaterial({ color: '#e6e9ec', roughness: 0.16, metalness: 0.94 }),
    alienMat: new THREE.MeshStandardMaterial({ color: '#9cd645', roughness: 0.38, metalness: 0.06 }),
    alienEyeMat: new THREE.MeshStandardMaterial({ color: '#121512', roughness: 0.12, metalness: 0.6 }),
    redCupMat: new THREE.MeshStandardMaterial({ color: '#cc3528', roughness: 0.34, metalness: 0.06 }),
    cardboardMat: new THREE.MeshStandardMaterial({ color: '#c49d6e', roughness: 0.88, metalness: 0.02 }),
    receiptMat: new THREE.MeshStandardMaterial({ color: '#fafaf6', roughness: 0.9, side: THREE.DoubleSide }),
    coffeeMat: new THREE.MeshStandardMaterial({ color: '#6b472d', roughness: 0.28, transparent: true, opacity: 0.88 }),
    clearCupMat: new THREE.MeshStandardMaterial({ color: '#e6f0f2', roughness: 0.12, transparent: true, opacity: 0.45 }),
    frostedMat: new THREE.MeshStandardMaterial({ color: '#e4e8e7', roughness: 0.56, transparent: true, opacity: 0.78, side: THREE.DoubleSide }),
    screens,
    screenMats: screens.map((tex) => new THREE.MeshStandardMaterial({
      map: tex,
      emissiveMap: tex,
      emissive: new THREE.Color('#ffffff'),
      emissiveIntensity: 0.54,
      roughness: 0.18,
    })),
    getCrackedScreen(idx) {
      const i = idx % 5;
      if (!screensCracked[i]) screensCracked[i] = createRealMonitorTexture(i, seedText, true);
      return screensCracked[i];
    },
    grafanaTex,
    getCrackedGrafana() {
      if (!grafanaCracked) grafanaCracked = createGrafanaTvTexture(true);
      return grafanaCracked;
    },
    aquamanTex: createAquamanPosterTexture(),
  };
  return cachedOfficeAssets;
}

export function buildRealOfficeProp(type, g, variant, seedText, addCrack) {
  const a = getOfficeAssets(seedText);
  let onCrackScreen = null;

  switch (type) {
    case 'bench_desk_white': {
      // Double white office bench desk (2.8m x 1.35m) with central privacy divider, desk pads & mesh bin

      const top = new THREE.Mesh(new RoundedBoxGeometry(2.8, 0.045, 1.35, 1, 0.009), a.whiteDeskMat);
      top.position.y = 0.737;
      g.add(top);

      // Square white steel legs
      for (const lx of [-1.32, 1.32]) {
        for (const lz of [-0.58, 0.58]) {
          const leg = new THREE.Mesh(new THREE.BoxGeometry(0.055, 0.72, 0.055), a.whiteMetalMat);
          leg.position.set(lx, 0.36, lz);
          g.add(leg);
        }
        const cross = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.04, 1.16), a.whiteMetalMat);
        cross.position.set(lx, 0.67, 0);
        g.add(cross);
      }
      // Central fabric privacy screen divider
      const divider = new THREE.Mesh(new RoundedBoxGeometry(2.74, 0.34, 0.04, 1, 0.02), a.dividerMat);
      divider.position.set(0, 0.93, 0);
      const channel = new THREE.Mesh(new THREE.BoxGeometry(2.76, 0.045, 0.085), a.aluMat);
      channel.position.y = 0.782;
      g.add(divider, channel);
      for (const x of [-1.25, 0, 1.25]) {
        const clip = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.103, 0.062), a.shellMat);
        clip.position.set(x, 0.856, 0);
        g.add(clip);
      }
      // Black/gray desk pads
      for (const px of [-0.68, 0.68]) {
        const pad1 = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.006, 0.4), variant % 2 === 0 ? a.deskPadDarkMat : a.deskPadGrayMat);
        pad1.position.set(px, 0.763, 0.42);
        const pad2 = pad1.clone();
        pad2.position.z = -0.42;
        g.add(pad1, pad2);
      }
      // Small mesh trash bin underneath
      const bin = new THREE.Mesh(new THREE.CylinderGeometry(0.14, 0.11, 0.32, 18), a.aluMat);
      bin.position.set(-0.9, 0.16, 0.35);
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.146, 0.146, 0.022, 18), a.shellMat);
      rim.position.set(-0.9, 0.32, 0.35);
      const opening = new THREE.Mesh(new THREE.CircleGeometry(0.13, 18), a.blackMatteMat);
      opening.rotation.x = -Math.PI / 2;
      opening.position.set(-0.9, 0.332, 0.35);
      g.add(bin, rim, opening);
      return { handled: true, onCrackScreen };
    }

    case 'ergo_chair': {

      // 5-star chrome base + casters
      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.032, 0.036), a.chromeMat);
        spoke.position.set(Math.cos(ang) * 0.14, 0.075, Math.sin(ang) * 0.14);
        spoke.rotation.y = -ang;
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.025, 8), a.blackMatteMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(Math.cos(ang) * 0.27, 0.032, Math.sin(ang) * 0.27);
        g.add(spoke, wheel);
      }
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.028, 0.032, 0.38, 10), a.blackMatteMat);
      piston.position.y = 0.28;
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.085, 0.48, 1, 0.04), a.blackMeshMat);
      seat.position.y = 0.48;
      const back = new THREE.Group();
      back.add(new THREE.Mesh(new RoundedBoxGeometry(0.46, 0.56, 0.078, 1, 0.038), a.shellMat));
      back.position.set(0, 0.81, 0.22);
      back.rotation.x = 0.08;
      // Ribbed upholstery and a split lumbar brace follow the tilted back.
      const cushion = new THREE.Mesh(new RoundedBoxGeometry(0.4, 0.49, 0.055, 1, 0.027), a.blackMeshMat);
      cushion.position.z = -0.027;
      back.add(cushion);
      for (let i = -2; i <= 2; i++) {
        const seam = new THREE.Mesh(new THREE.BoxGeometry(0.366, 0.006, 0.004), a.blackMatteMat);
        seam.position.set(0, i * 0.075, -0.055);
        back.add(seam);
      }
      for (const side of [-1, 1]) {
        const brace = new THREE.Group();
        brace.add(new THREE.Mesh(new THREE.BoxGeometry(0.037, 0.38, 0.026), a.blackMatteMat));
        brace.position.set(side * 0.085, -0.089, 0.045);
        brace.rotation.z = -side * 0.43;
        const trim = new THREE.Mesh(new THREE.BoxGeometry(0.016, 0.12, 0.028), a.pipingMat);
        trim.position.y = 0.12;
        brace.add(trim);
        back.add(brace);
      }
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.14, 0.04), a.blackMatteMat);
      neck.position.set(0, 1.12, 0.24);
      const head = new THREE.Mesh(new RoundedBoxGeometry(0.29, 0.13, 0.092, 1, 0.04), a.leatherMat);
      head.position.set(0, 1.2, 0.22);
      const accent = new THREE.Mesh(new THREE.BoxGeometry(0.094, 0.012, 0.094), a.pipingMat);
      accent.position.y = 1.2;
      accent.position.z = 0.22;
      g.add(accent);
      for (const sx of [-0.27, 0.27]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.22, 0.04), a.blackMatteMat);
        post.position.set(sx, 0.58, 0.04);
        const rest = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.028, 0.24), a.blackMatteMat);
        rest.position.set(sx, 0.69, 0.02);
        g.add(post, rest);
      }
      g.add(piston, seat, back, neck, head);
      return { handled: true, onCrackScreen };
    }

    case 'gaming_chair': {

      for (let i = 0; i < 5; i++) {
        const ang = (i / 5) * Math.PI * 2;
        const spoke = new THREE.Mesh(new THREE.BoxGeometry(0.33, 0.035, 0.042), a.blackMatteMat);
        spoke.position.set(Math.cos(ang) * 0.15, 0.075, Math.sin(ang) * 0.15);
        spoke.rotation.y = -ang;
        const wheel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.026, 8), a.blackMatteMat);
        wheel.rotation.x = Math.PI / 2;
        wheel.position.set(Math.cos(ang) * 0.29, 0.032, Math.sin(ang) * 0.29);
        g.add(spoke, wheel);
      }
      const piston = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, 0.38, 10), a.blackMatteMat);
      piston.position.y = 0.27;
      const seat = new THREE.Mesh(new RoundedBoxGeometry(0.54, 0.09, 0.52, 1, 0.04), a.leatherMat);
      seat.position.y = 0.48;
      // High bucket backrest with iconic double white shoulder harness cutouts (Frame 6)
      const back = new THREE.Mesh(new RoundedBoxGeometry(0.5, 0.78, 0.09, 1, 0.04), a.leatherMat);
      back.position.set(0, 0.89, 0.24);
      back.rotation.x = 0.1;
      for (const hx of [-0.11, 0.11]) {
        const hole = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.075, 0.095), a.whiteDeskMat);
        hole.position.set(hx, 1.12, 0.26);
        hole.rotation.x = 0.1;
        g.add(hole);
      }
      for (const sx of [-0.29, 0.29]) {
        const post = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.22, 0.04), a.blackMatteMat);
        post.position.set(sx, 0.58, 0.05);
        const rest = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.03, 0.26), a.blackMatteMat);
        rest.position.set(sx, 0.69, 0.03);
        g.add(post, rest);
      }
      g.add(piston, seat, back);
      return { handled: true, onCrackScreen };
    }

    case 'grafana_tv': {

      const frame = new THREE.Mesh(new THREE.BoxGeometry(1.88, 1.08, 0.065), a.blackMatteMat);
      const scrMat = new THREE.MeshStandardMaterial({
        map: a.grafanaTex,
        emissiveMap: a.grafanaTex,
        emissive: new THREE.Color('#ffffff'),
        emissiveIntensity: 0.72,
        roughness: 0.16,
      });
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.0), scrMat);
      scr.position.z = 0.036;
      scr.userData.noMerge = true;
      // Subtle hanging HDMI/power cable loop underneath (Frames 4, 5, 6)
      const cord = new THREE.Mesh(new THREE.TorusGeometry(0.18, 0.012, 6, 16, Math.PI), a.blackMatteMat);
      cord.position.set(0, -0.52, -0.01);
      cord.rotation.z = Math.PI;
      g.add(frame, scr, cord);
      addCrack(1.5, 0.9, 0, 0, 0.045, 0);
      onCrackScreen = () => {
        const ct = a.getCrackedGrafana();
        scrMat.map = ct;
        scrMat.emissiveMap = ct;
        scrMat.emissiveIntensity = 0.25;
        scrMat.needsUpdate = true;
      };
      return { handled: true, onCrackScreen };
    }

    case 'ceiling_tv': {

      const pivot = new THREE.Group();
      const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.75, 10), a.blackMatteMat);
      pole.position.y = 0.62;
      const body = new THREE.Mesh(new THREE.BoxGeometry(1.42, 0.82, 0.06), a.blackMatteMat);
      body.rotation.x = 0.22;
      const glossy = new THREE.Mesh(
        new THREE.PlaneGeometry(1.36, 0.76),
        new THREE.MeshStandardMaterial({ color: '#14171a', roughness: 0.1, metalness: 0.65 })
      );
      glossy.position.set(0, 0.008, 0.033);
      glossy.rotation.x = 0.22;
      pivot.add(pole, body, glossy);
      g.add(pivot);
      addCrack(1.1, 0.66, 0, 0, 0.05, 0);
      return { handled: true, onCrackScreen };
    }

    case 'pos_kiosk': {
      // White vertical self-order POS kiosk with thermal receipt strips (Frame 5)

      const base = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.24, 0.28), a.whiteDeskMat);
      base.position.y = 0.12;
      const slot = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.025, 0.02), a.blackMatteMat);
      slot.position.set(0, 0.15, 0.145);
      const bezel = new THREE.Mesh(new THREE.BoxGeometry(0.29, 0.5, 0.035), a.whiteDeskMat);
      bezel.position.set(0, 0.44, -0.02);
      bezel.rotation.x = -0.14;
      let scrMat = a.screenMats[2];
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.25, 0.42), scrMat);
      scr.position.set(0, 0.44, 0.002);
      scr.rotation.x = -0.14;
      scr.userData.noMerge = true;
      // Spilled curling white thermal receipt ribbons in front of kiosk
      for (let i = 0; i < 3; i++) {
        const paper = new THREE.Mesh(new THREE.PlaneGeometry(0.08, 0.28), a.receiptMat);
        paper.rotation.x = -Math.PI / 2 + 0.08 * (i - 1);
        paper.rotation.z = (i - 1) * 0.45;
        paper.position.set((i - 1) * 0.08, 0.015 + i * 0.005, 0.24);
        g.add(paper);
      }
      g.add(base, slot, bezel, scr);
      let kioskCracked = false;
      onCrackScreen = () => {
        if (kioskCracked) return;
        kioskCracked = true;
        const ct = a.getCrackedScreen(2);
        scrMat = scrMat.clone();
        scrMat.map = ct;
        scrMat.emissiveMap = ct;
        scrMat.emissiveIntensity = 0.2;
        scr.material = scrMat;
      };
      return { handled: true, onCrackScreen };
    }

    case 'pos_tablet': {
      // Compact white POS tablet stand with handheld scanner (Frame 11)

      const stand = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.18, 0.16), a.blackMatteMat);
      stand.position.y = 0.09;
      const body = new THREE.Mesh(new THREE.BoxGeometry(0.28, 0.21, 0.022), a.whiteDeskMat);
      body.position.set(0, 0.25, 0.02);
      body.rotation.x = -0.22;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.24, 0.17), a.screenMats[2]);
      scr.position.set(0, 0.25, 0.034);
      scr.rotation.x = -0.22;
      // Handheld barcode scanner
      const scanHandle = new THREE.Mesh(new THREE.BoxGeometry(0.036, 0.12, 0.04), a.blackMatteMat);
      scanHandle.position.set(-0.22, 0.05, 0.06);
      scanHandle.rotation.z = 0.85;
      const scanHead = new THREE.Mesh(new THREE.BoxGeometry(0.065, 0.055, 0.09), a.blackMatteMat);
      scanHead.position.set(-0.18, 0.11, 0.05);
      g.add(stand, body, scr, scanHandle, scanHead);
      return { handled: true, onCrackScreen };
    }

    case 'dev_monitor_real': {

      const scrIdx = variant % 5;
      let scrMat = a.screenMats[scrIdx];
      // V-shaped gaming/Acer stand
      const footL = new THREE.Mesh(new THREE.BoxGeometry(0.032, 0.018, 0.22), a.blackMatteMat);
      footL.position.set(-0.1, 0.009, 0);
      footL.rotation.y = 0.45;
      const footR = footL.clone();
      footR.position.x = 0.1;
      footR.rotation.y = -0.45;
      const neck = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.24, 0.04), a.blackMatteMat);
      neck.position.set(0, 0.12, -0.05);
      const chassis = new THREE.Mesh(new RoundedBoxGeometry(0.68, 0.38, 0.034, 1, 0.012), a.blackMatteMat);
      chassis.position.set(0, 0.33, 0.01);
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.64, 0.34), scrMat);
      scr.position.set(0, 0.33, 0.03);
      scr.userData.noMerge = true;
      const mount = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.19, 0.068), a.shellMat);
      mount.position.set(0, 0.313, -0.033);
      const led = new THREE.Mesh(new THREE.BoxGeometry(0.045, 0.004, 0.002), a.pipingMat);
      led.position.set(0.276, 0.151, 0.027);
      g.add(footL, footR, neck, mount, chassis, led, scr);
      addCrack(0.56, 0.3, 0, 0.33, 0.036, 0);
      let monCracked = false;
      onCrackScreen = () => {
        if (monCracked) return;
        monCracked = true;
        const ct = a.getCrackedScreen(scrIdx);
        scrMat = scrMat.clone();
        scrMat.map = ct;
        scrMat.emissiveMap = ct;
        scrMat.emissiveIntensity = 0.2;
        scr.material = scrMat;
      };
      return { handled: true, onCrackScreen };
    }

    case 'macbook_pro': {

      const deck = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.015, 0.24), a.aluMat);
      deck.position.y = 0.008;
      const keys = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.006, 0.13), a.blackMatteMat);
      keys.position.set(0, 0.017, -0.02);
      const trackpad = new THREE.Mesh(new THREE.BoxGeometry(0.11, 0.004, 0.07), a.chromeMat);
      trackpad.position.set(0, 0.017, 0.08);
      const lid = new THREE.Mesh(new THREE.BoxGeometry(0.35, 0.23, 0.012), a.aluMat);
      lid.position.set(0, 0.118, -0.145);
      lid.rotation.x = -0.24;
      const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.2), a.screenMats[(variant + 1) % 5]);
      scr.position.set(0, 0.118, -0.136);
      scr.rotation.x = -0.24;
      g.add(deck, keys, trackpad, lid, scr);
      return { handled: true, onCrackScreen };
    }

    case 'white_cabinet': {
      // Tall white storage cabinet where the green alien peeks over (Frames 9, 10)

      const box = new THREE.Mesh(new THREE.BoxGeometry(0.84, 1.88, 0.56), a.whiteDeskMat);
      box.position.y = 0.94;
      const seam = new THREE.Mesh(new THREE.BoxGeometry(0.015, 1.8, 0.012), a.dividerMat);
      seam.position.set(0, 0.94, 0.282);
      g.add(box, seam);
      return { handled: true, onCrackScreen };
    }

    case 'green_alien': {
      // Iconic peeking green alien head & hand from IMG_8865.MOV Frame 10!

      const head = new THREE.Mesh(new THREE.SphereGeometry(0.13, 18, 16), a.alienMat);
      head.scale.set(0.88, 1.18, 1.05);
      head.position.set(0, 0.25, 0.02);
      const neck = new THREE.Mesh(new THREE.CylinderGeometry(0.045, 0.055, 0.18, 10), a.alienMat);
      neck.position.set(0, 0.09, -0.02);
      // Iconic large tilted glossy black almond eyes
      for (const sx of [-0.056, 0.056]) {
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.044, 12, 12), a.alienEyeMat);
        eye.scale.set(0.85, 1.35, 0.48);
        eye.position.set(sx, 0.25, 0.13);
        eye.rotation.z = sx < 0 ? 0.35 : -0.35;
        g.add(eye);
      }
      // Peeking alien hand with outstretched fingers
      const palm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.045, 0.12), a.alienMat);
      palm.position.set(0.14, 0.035, 0.08);
      g.add(head, neck, palm);
      for (let f = 0; f < 3; f++) {
        const finger = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.01, 0.11, 8), a.alienMat);
        finger.rotation.x = Math.PI / 2;
        finger.position.set(0.11 + f * 0.032, 0.035, 0.18);
        g.add(finger);
      }
      return { handled: true, onCrackScreen };
    }

    case 'aquaman_poster': {

      const sheet = new THREE.Mesh(
        new THREE.PlaneGeometry(0.46, 0.64),
        new THREE.MeshStandardMaterial({ map: a.aquamanTex, roughness: 0.78, side: THREE.DoubleSide })
      );
      g.add(sheet);
      return { handled: true, onCrackScreen };
    }

    case 'iced_coffee_cup': {

      const cup = new THREE.Mesh(new THREE.CylinderGeometry(0.048, 0.034, 0.15, 12), a.clearCupMat);
      cup.position.y = 0.075;
      const liquid = new THREE.Mesh(new THREE.CylinderGeometry(0.043, 0.032, 0.11, 12), a.coffeeMat);
      liquid.position.y = 0.06;
      const lid = new THREE.Mesh(new THREE.SphereGeometry(0.049, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), a.clearCupMat);
      lid.position.y = 0.15;
      const straw = new THREE.Mesh(new THREE.CylinderGeometry(0.006, 0.006, 0.18, 6), a.blackMatteMat);
      straw.position.set(0.005, 0.18, 0);
      straw.rotation.z = 0.12;
      g.add(cup, liquid, lid, straw);
      return { handled: true, onCrackScreen };
    }

    case 'red_bucket_cup': {
      // Iconic red bucket/tumbler seen in Frames 4 & 5

      const body = new THREE.Mesh(new THREE.CylinderGeometry(0.105, 0.088, 0.25, 16), a.redCupMat);
      body.position.y = 0.125;
      const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.112, 0.112, 0.025, 16), a.redCupMat);
      rim.position.y = 0.255;
      const stripe = new THREE.Mesh(new THREE.CylinderGeometry(0.102, 0.095, 0.06, 16, 1, true), a.whiteDeskMat);
      stripe.position.y = 0.13;
      g.add(body, rim, stripe);
      return { handled: true, onCrackScreen };
    }

    case 'shipping_boxes': {

      const b1 = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.2, 0.34), a.cardboardMat);
      b1.position.y = 0.1;
      const b2 = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.18, 0.26), a.cardboardMat);
      b2.position.set(0.03, 0.29, -0.02);
      b2.rotation.y = 0.28;
      const tape = new THREE.Mesh(new THREE.BoxGeometry(0.425, 0.01, 0.05), a.whiteDeskMat);
      tape.position.y = 0.2;
      g.add(b1, b2, tape);
      return { handled: true, onCrackScreen };
    }

    case 'frosted_glass_panel': {

      const pane = new THREE.Mesh(new THREE.BoxGeometry(1.9, 2.1, 0.035), a.frostedMat);
      pane.position.y = 1.1;
      const top = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.09), a.blackMatteMat);
      top.position.y = 2.18;
      const bot = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.08, 0.1), a.blackMatteMat);
      bot.position.y = 0.04;
      for (const sx of [-0.97, 0.97]) {
        const side = new THREE.Mesh(new THREE.BoxGeometry(0.08, 2.22, 0.09), a.blackMatteMat);
        side.position.set(sx, 1.1, 0);
        g.add(side);
      }
      g.add(pane, top, bot);
      addCrack(1.4, 1.5, 0, 1.1, 0.03, 0);
      return { handled: true, onCrackScreen };
    }

    default:
      return { handled: false, onCrackScreen: null };
  }
}
