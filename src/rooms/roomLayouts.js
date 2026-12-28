import { createBody } from '../props/propSpecs.js';
import { createRng, rngRange, rngPick } from '../utils/prng.js';
import { ROOM_W, ROOM_D } from './dimensions.js';

export function buildRoomLayout(presetId = 'office', seedText = 'DEMO') {
  const rng = createRng(`${presetId}::${seedText}`);
  const props = [];

  const place = (type, x, y, z, ry = 0, opts = {}) => {
    const p = createBody(type, { seedText, ...opts });
    p.position.set(x, y, z);
    p.rotation.y = ry;
    p.id = props.length + 1;
    if (y > 0.05 && !p.hanging && !p.wallMounted) {
      p.grounded = false;
    }
    props.push(p);
    return p;
  };

  const attachSupport = (child, support) => {
    child.supportedBy = support.id;
    child.grounded = true;
  };

  if (presetId === 'real_office') {
    // === IMG_8865.MOV REAL PANAMA OFFICE LAYOUT ===
    // 1) Left-central double white workstation row (north-south along aisle)
    const benchFront = place('bench_desk_white', -2.55, 0, 1.45, Math.PI / 2, { variant: 0 });
    const benchBack = place('bench_desk_white', -2.55, 0, -1.45, Math.PI / 2, { variant: 1 });

    // Front bench (West side: Ana; East side: Mateo)
    attachSupport(place('dev_monitor_real', -2.92, benchFront.supportTopY, 1.85, -Math.PI / 2, { variant: 1 }), benchFront);
    attachSupport(place('iced_coffee_cup', -2.95, benchFront.supportTopY, 2.38, 0), benchFront);
    attachSupport(place('macbook_pro', -2.2, benchFront.supportTopY, 1.55, Math.PI / 2, { variant: 0 }), benchFront);
    attachSupport(place('pos_tablet', -2.25, benchFront.supportTopY, 0.92, Math.PI / 2 - 0.15), benchFront);
    attachSupport(place('dev_monitor_real', -2.2, benchFront.supportTopY, 0.25, Math.PI / 2, { variant: 3 }), benchFront);
    attachSupport(place('coffee_mug', -2.05, benchFront.supportTopY, 2.15, 0, { variant: 0 }), benchFront);

    // Back bench by the west wall.
    attachSupport(place('macbook_pro', -2.92, benchBack.supportTopY, -0.35, -Math.PI / 2, { variant: 1 }), benchBack);
    attachSupport(place('dev_monitor_real', -2.92, benchBack.supportTopY, -1.05, -Math.PI / 2, { variant: 0 }), benchBack);
    attachSupport(place('dev_monitor_real', -2.92, benchBack.supportTopY, -1.95, -Math.PI / 2, { variant: 0 }), benchBack);
    attachSupport(place('dev_monitor_real', -2.92, benchBack.supportTopY, -2.55, -Math.PI / 2, { variant: 4 }), benchBack);
    attachSupport(place('dev_monitor_real', -2.18, benchBack.supportTopY, -1.55, Math.PI / 2, { variant: 1 }), benchBack);
    attachSupport(place('iced_coffee_cup', -2.25, benchBack.supportTopY, -0.95, 0), benchBack);
    attachSupport(place('mechanical_keyboard', -2.92, benchBack.supportTopY, -1.5, Math.PI / 2), benchBack);

    // Ergonomic chairs aligned cleanly with characters
    place('ergo_chair', -3.72, 0, 2.0, -Math.PI / 2);     // Ana
    place('ergo_chair', -3.72, 0, -0.35, -Math.PI / 2);   // Sofía
    place('ergo_chair', -3.72, 0, -2.15, -Math.PI / 2);   // Valeria
    place('ergo_chair', -1.38, 0, 1.45, Math.PI / 2);     // Mateo

    // 2) Right-side island desk with POS kiosk, receipt strips, red bucket cup & monitors (Frames 4, 5)
    const island = place('bench_desk_white', 1.65, 0, 0.75, 0, { variant: 1 });
    attachSupport(place('pos_kiosk', 2.25, island.supportTopY, 0.96, -0.14), island);
    attachSupport(place('red_bucket_cup', 1.52, island.supportTopY, 0.65, 0), island);
    attachSupport(place('dev_monitor_real', 0.85, island.supportTopY, 0.92, 0.12, { variant: 3 }), island);
    attachSupport(place('dev_monitor_real', 2.55, island.supportTopY, 0.35, Math.PI - 0.18, { variant: 1 }), island);
    attachSupport(place('dev_monitor_real', 1.05, island.supportTopY, 0.38, Math.PI, { variant: 0 }), island);
    attachSupport(place('coffee_mug', 0.55, island.supportTopY, 1.08, 0, { variant: 1 }), island);
    place('ergo_chair', 0.9, 0, 1.9, Math.PI);
    place('ergo_chair', 2.35, 0, -0.45, 0);

    // 3) 65" Grafana monitoring TV on central white column (Frames 2, 4, 5, 6)
    place('grafana_tv', 2.35, 2.52, -2.07, 0);

    // 4) Ceiling-mounted angled black TV above west glass partition (Frames 1, 11, 12)
    place('ceiling_tv', -5.25, 2.86, 0.9, Math.PI / 2 - 0.18);

    // 5) Iconic tall white cabinet + Peeking Green Alien + Aquaman poster (Frame 10!)
    const cab = place('white_cabinet', -2.22, 0, -5.56, 0);
    attachSupport(place('green_alien', -2.22, cab.supportTopY, -5.56, 0.18), cab);
    place('aquaman_poster', -1.25, 2.02, -5.79, 0);

    // 6) Curved panoramic window corner details (Frames 4, 6, 8)
    place('gaming_chair', 4.35, 0, -2.95, 2.35);
    place('shipping_boxes', 4.85, 0, -0.75, -0.35);
    place('ergo_chair', 4.35, 0, 0.45, -0.55);

    // Subtle bonus explosive CO₂ canister near back corridor
    place('pressurized_canister', 0.08, 0, -3.55, 0);
    return props;
  }

  // Wall-mounted editorial posters in every stylized bay room
  place('framed_kpi_art', -ROOM_W / 2 + 0.08, 2.35, -1.8, Math.PI / 2, { variant: 0 });
  place('framed_kpi_art', ROOM_W / 2 - 0.08, 2.35, -1.8, -Math.PI / 2, { variant: 1 });
  place('framed_kpi_art', -4.8, 2.35, -ROOM_D / 2 + 0.08, 0, { variant: 1 });
  place('framed_kpi_art', 4.8, 2.35, -ROOM_D / 2 + 0.08, 0, { variant: 0 });

  // Overhead hanging lamps across the room
  place('hanging_lamp', -3.0, 3.25, -1.5, 0);
  place('hanging_lamp', 0.0, 3.15, -2.0, 0);
  place('hanging_lamp', 3.0, 3.25, -1.5, 0);

  if (presetId === 'office') {
    // Central executive glass table hero piece
    const heroGlass = place('glass_table', 0, 0, -1.6, 0);
    attachSupport(place('ultrawide_monitor', -0.45, heroGlass.supportTopY, -1.65, 0.08, { variant: 0 }), heroGlass);
    attachSupport(place('ultrawide_monitor', 0.45, heroGlass.supportTopY, -1.65, -0.1, { variant: 1 }), heroGlass);
    attachSupport(place('mechanical_keyboard', -0.35, heroGlass.supportTopY, -1.28, 0.05), heroGlass);
    attachSupport(place('coffee_mug', 0.82, heroGlass.supportTopY, -1.24, 0, { variant: 0 }), heroGlass);
    attachSupport(place('ceramic_vase', 0.0, heroGlass.supportTopY, -1.9, 0, { variant: 1 }), heroGlass);

    // Side oak desks
    const deskL = place('office_desk', -3.8, 0, -2.1, 0.28);
    attachSupport(place('crt_monitor', -3.95, deskL.supportTopY, -2.25, 0.4, { variant: 4 }), deskL);
    attachSupport(place('office_printer', -3.22, deskL.supportTopY, -2.0, 0.25), deskL);
    attachSupport(place('mechanical_keyboard', -3.95, deskL.supportTopY, -1.8, 0.28), deskL);
    attachSupport(place('coffee_mug', -3.45, deskL.supportTopY, -1.66, 0, { variant: 1 }), deskL);
    place('pc_tower', -4.5, 0, -2.25, 0.28);

    const deskR = place('office_desk', 3.8, 0, -2.1, -0.28);
    attachSupport(place('ultrawide_monitor', 3.65, deskR.supportTopY, -2.2, -0.32, { variant: 2 }), deskR);
    attachSupport(place('office_printer', 4.35, deskR.supportTopY, -1.95, -0.25), deskR);
    attachSupport(place('plate_stack', 3.15, deskR.supportTopY, -1.9, 0, { variant: 0 }), deskR);
    place('pc_tower', 4.5, 0, -2.25, -0.28);

    // Glass partition cubicles flanking
    place('glass_wall', -2.25, 0, -3.7, 0.35);
    place('glass_wall', 2.25, 0, -3.7, -0.35);
    place('glass_wall', 0, 0, -4.3, 0);

    // Corner utility & shelf
    place('water_cooler', -5.4, 0, -0.2, 0.5);
    place('pressurized_canister', 5.1, 0, -3.6, 0);
    place('pressurized_canister', -1.85, 0, -0.7, 0);
    const shelf = place('metal_shelf', 4.9, 0, 0.6, -Math.PI / 2);
    for (let i = 0; i < 4; i++) {
      attachSupport(place('glass_bottle', 4.9, 0.85, 0.0 + i * 0.36 - 0.5, 0, { variant: i }), shelf);
      attachSupport(place('ceramic_vase', 4.9, 1.55, 0.2 + (i % 2) * 0.7 - 0.55, 0, { variant: i }), shelf);
    }
    place('bar_stool', -0.9, 0, 0.05, 0, { variant: 0 });
    place('bar_stool', 0.9, 0, 0.05, 0, { variant: 1 });
    place('wine_crate_rack', -4.2, 0, 0.8, 0.3);
  } else if (presetId === 'bar') {
    // Center pyramid of 18 glass bottles on glass table
    const table = place('glass_table', 0, 0, -1.4, 0);
    for (let row = 0; row < 4; row++) {
      const count = 5 - row;
      for (let i = 0; i < count; i++) {
        const bx = (i - (count - 1) / 2) * 0.14;
        const by = table.supportTopY + row * 0.335;
        attachSupport(place('glass_bottle', bx, by, -1.4, rng() * Math.PI, { variant: row + i }), table);
      }
    }
    attachSupport(place('plate_stack', -0.75, table.supportTopY, -1.4, 0, { variant: 0 }), table);
    attachSupport(place('ceramic_vase', 0.75, table.supportTopY, -1.4, 0, { variant: 2 }), table);

    // Three industrial shelves loaded with bottles & porcelain
    const shelves = [
      [-3.8, -3.5, 0.25],
      [0, -4.4, 0],
      [3.8, -3.5, -0.25],
    ];
    for (const [sx, sz, ry] of shelves) {
      const sh = place('metal_shelf', sx, 0, sz, ry);
      for (let k = -2; k <= 2; k++) {
        const offX = Math.cos(ry) * k * 0.28;
        const offZ = -Math.sin(ry) * k * 0.28;
        attachSupport(place('glass_bottle', sx + offX, 0.85, sz + offZ, rng() * 3, { variant: k + 3 }), sh);
        if (Math.abs(k) === 1) {
          attachSupport(place('ceramic_vase', sx + offX, 1.55, sz + offZ, 0, { variant: k + 2 }), sh);
        } else if (k === 0) {
          attachSupport(place('plate_stack', sx + offX, 1.55, sz + offZ, 0, { variant: 1 }), sh);
        }
      }
    }

    // Flanking crates, glass walls, stools & CO2 tanks
    place('glass_wall', -4.2, 0, -0.5, Math.PI / 2 - 0.15);
    place('glass_wall', 4.2, 0, -0.5, -Math.PI / 2 + 0.15);
    const bottomRack = place('wine_crate_rack', -2.2, 0, -0.8, 0.2);
    place('wine_crate_rack', 2.2, 0, -0.8, -0.2);
    bottomRack.supportTopY = 0.36;
    attachSupport(place('wine_crate_rack', -2.2, bottomRack.supportTopY, -0.8, 0.4), bottomRack);
    place('pressurized_canister', -0.95, 0, -2.5, 0);
    place('pressurized_canister', 0.95, 0, -2.5, 0);
    place('bar_stool', -1.2, 0, 0.3, 0, { variant: 0 });
    place('bar_stool', 0, 0, 0.55, 0, { variant: 1 });
    place('bar_stool', 1.2, 0, 0.3, 0, { variant: 0 });
    place('water_cooler', 3.4, 0, 0.8, -0.5);
  } else if (presetId === 'arcade') {
    // Trio of lit arcade cabinets
    place('arcade_cabinet', -2.4, 0, -3.5, 0.22);
    place('arcade_cabinet', 0, 0, -3.9, 0);
    place('arcade_cabinet', 2.4, 0, -3.5, -0.22);

    // Center retro CRT stack
    const tbl = place('glass_table', 0, 0, -1.1, 0);
    attachSupport(place('crt_monitor', -0.52, tbl.supportTopY, -1.1, 0.1, { variant: 3 }), tbl);
    attachSupport(place('crt_monitor', 0.0, tbl.supportTopY, -1.1, 0, { variant: 5 }), tbl);
    attachSupport(place('crt_monitor', 0.52, tbl.supportTopY, -1.1, -0.1, { variant: 2 }), tbl);
    attachSupport(place('crt_monitor', -0.26, tbl.supportTopY + 0.46, -1.1, 0.08, { variant: 0 }), tbl);
    attachSupport(place('crt_monitor', 0.26, tbl.supportTopY + 0.46, -1.1, -0.06, { variant: 4 }), tbl);

    // Acoustic guitars on flank stands
    place('acoustic_guitar', -3.6, 0, -1.1, 0.48);
    place('acoustic_guitar', 3.6, 0, -1.1, -0.48);
    place('acoustic_guitar', -4.5, 0, 0.8, 0.8);

    // PC towers & glass showcases
    place('pc_tower', -3.8, 0, -2.5, 0.3);
    place('pc_tower', 3.8, 0, -2.5, -0.3);
    place('glass_wall', -4.4, 0, -2.1, Math.PI / 2 - 0.3);
    place('glass_wall', 4.4, 0, -2.1, -Math.PI / 2 + 0.3);
    place('pressurized_canister', 1.45, 0, -2.2, 0);
    place('pressurized_canister', -1.45, 0, -2.2, 0);
    place('bar_stool', -1.4, 0, 0.5, 0, { variant: 0 });
    place('bar_stool', 1.4, 0, 0.5, 0, { variant: 1 });
    attachSupport(place('coffee_mug', 0.85, tbl.supportTopY, -0.75, 0, { variant: 0 }), tbl);
    place('water_cooler', 4.7, 0, 0.6, -0.7);
  } else {
    // Total Chaos Vault: dense chain-reaction sandbox with 3 canisters
    const center = place('glass_table', 0, 0, -1.4, 0);
    attachSupport(place('ultrawide_monitor', 0, center.supportTopY, -1.65, 0, { variant: 0 }), center);
    attachSupport(place('crt_monitor', -0.68, center.supportTopY, -1.5, 0.25, { variant: 5 }), center);
    attachSupport(place('crt_monitor', 0.68, center.supportTopY, -1.5, -0.25, { variant: 3 }), center);
    for (let i = 0; i < 6; i++) {
      attachSupport(place('glass_bottle', -0.75 + i * 0.3, center.supportTopY, -1.02, 0, { variant: i }), center);
    }

    place('arcade_cabinet', -3.6, 0, -3.5, 0.32);
    place('arcade_cabinet', 3.6, 0, -3.5, -0.32);
    place('glass_wall', -1.5, 0, -3.7, 0.16);
    place('glass_wall', 1.5, 0, -3.7, -0.16);

    const dL = place('office_desk', -3.7, 0, -0.6, 0.55);
    attachSupport(place('office_printer', -3.85, dL.supportTopY, -0.6, 0.5), dL);
    attachSupport(place('plate_stack', -3.3, dL.supportTopY, -0.5, 0, { variant: 1 }), dL);
    attachSupport(place('ceramic_vase', -4.2, dL.supportTopY, -0.7, 0, { variant: 0 }), dL);

    const dR = place('office_desk', 3.7, 0, -0.6, -0.55);
    attachSupport(place('ultrawide_monitor', 3.85, dR.supportTopY, -0.65, -0.55, { variant: 1 }), dR);
    attachSupport(place('mechanical_keyboard', 3.75, dR.supportTopY, -0.3, -0.55), dR);
    place('acoustic_guitar', 2.45, 0, 1.05, -0.55);

    place('pc_tower', -2.6, 0, -2.5, 0.3);
    place('pc_tower', 2.6, 0, -2.5, -0.3);
    place('water_cooler', 0, 0, -4.5, 0);
    place('wine_crate_rack', -1.8, 0, 0.2, 0.35);
    place('wine_crate_rack', 1.8, 0, 0.2, -0.35);

    // 3 strategic CO2 chain-reaction canisters
    place('pressurized_canister', -1.15, 0, -2.15, 0);
    place('pressurized_canister', 1.15, 0, -2.15, 0);
    place('pressurized_canister', 0, 0, 0.15, 0);
  }

  return props;
}

export function spawnSupplyDrop(seedText, rngSeed = Date.now()) {
  const rng = createRng(rngSeed);
  const pool = [
    'glass_bottle',
    'glass_bottle',
    'ceramic_vase',
    'plate_stack',
    'crt_monitor',
    'pc_tower',
    'office_printer',
    'mechanical_keyboard',
    'coffee_mug',
    'wine_crate_rack',
    'pressurized_canister',
  ];
  const spawned = [];
  const count = 4;
  for (let i = 0; i < count; i++) {
    const type = rngPick(rng, pool);
    const prop = createBody(type, { seedText, variant: Math.floor(rng() * 6) });
    const x = rngRange(rng, -2.8, 2.8);
    const z = rngRange(rng, -2.4, 0.6);
    prop.position.set(x, 3.6 + i * 0.45, z);
    prop.rotation.y = rng() * Math.PI * 2;
    prop.grounded = false;
    prop.vel.set((rng() - 0.5) * 1.1, 0, (rng() - 0.5) * 1.1);
    spawned.push(prop);
  }
  return spawned;
}
