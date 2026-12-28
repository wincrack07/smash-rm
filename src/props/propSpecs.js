import { Vector3 } from 'three';

// Shared by the browser and the room simulation. No textures, DOM or WebGL here.
export const PROP_SPECS = {
  office_desk: { nameEs: 'Escritorio de Roble', nameEn: 'Oak Desk', material: 'wood', value: 450, maxHp: 90, mass: 36, liftable: false, supportTopY: 0.78, halfExtents: [1.1, 0.39, 0.5] },
  glass_table: { nameEs: 'Mesa de Cristal', nameEn: 'Glass Table', material: 'glass', value: 520, maxHp: 42, mass: 26, liftable: false, supportTopY: 0.76, halfExtents: [1.05, 0.38, 0.58] },
  metal_shelf: { nameEs: 'Estantería Industrial', nameEn: 'Industrial Shelf', material: 'metal', value: 380, maxHp: 82, mass: 28, liftable: false, supportTopY: 1.56, halfExtents: [0.92, 0.85, 0.28] },
  glass_wall: { nameEs: 'Mampara de Cristal', nameEn: 'Glass Partition', material: 'glass', value: 600, maxHp: 38, mass: 34, liftable: false, halfExtents: [1.15, 1.1, 0.09] },
  ultrawide_monitor: { nameEs: 'Monitor Ultrawide', nameEn: 'Ultrawide Monitor', material: 'electronics', value: 580, maxHp: 28, mass: 7.5, halfExtents: [0.46, 0.28, 0.14] },
  crt_monitor: { nameEs: 'Monitor CRT Retro', nameEn: 'Retro CRT TV', material: 'electronics', value: 320, maxHp: 38, mass: 16, halfExtents: [0.28, 0.25, 0.26] },
  pc_tower: { nameEs: 'Torre Gaming RGB', nameEn: 'Gaming PC Tower', material: 'electronics', value: 640, maxHp: 46, mass: 12, halfExtents: [0.14, 0.26, 0.25] },
  office_printer: { nameEs: 'Impresora de Oficina', nameEn: 'Office Printer', material: 'electronics', value: 490, maxHp: 42, mass: 14, halfExtents: [0.32, 0.21, 0.26], extraDebris: 'paper' },
  mechanical_keyboard: { nameEs: 'Teclado Mecánico', nameEn: 'Mech Keyboard', material: 'electronics', value: 160, maxHp: 18, mass: 1.8, halfExtents: [0.22, 0.03, 0.09], extraDebris: 'keys' },
  glass_bottle: { nameEs: 'Botella de Cristal', nameEn: 'Glass Bottle', material: 'glass', value: 35, maxHp: 10, mass: 0.9, halfExtents: [0.055, 0.165, 0.055] },
  wine_crate_rack: { nameEs: 'Caja de Botellas', nameEn: 'Bottle Crate', material: 'wood', value: 180, maxHp: 34, mass: 9, halfExtents: [0.26, 0.16, 0.19], extraDebris: 'glass' },
  ceramic_vase: { nameEs: 'Jarrón de Porcelana', nameEn: 'Ceramic Vase', material: 'ceramic', value: 240, maxHp: 20, mass: 4.5, halfExtents: [0.14, 0.26, 0.14] },
  plate_stack: { nameEs: 'Pila de Platos', nameEn: 'Plate Stack', material: 'ceramic', value: 140, maxHp: 16, mass: 3.5, halfExtents: [0.16, 0.11, 0.16] },
  coffee_mug: { nameEs: 'Taza de Café', nameEn: 'Coffee Mug', material: 'ceramic', value: 28, maxHp: 8, mass: 0.45, halfExtents: [0.06, 0.06, 0.06] },
  arcade_cabinet: { nameEs: 'Máquina Arcade', nameEn: 'Arcade Cabinet', material: 'electronics', value: 950, maxHp: 78, mass: 58, liftable: false, halfExtents: [0.42, 0.92, 0.4] },
  acoustic_guitar: { nameEs: 'Guitarra Acústica', nameEn: 'Acoustic Guitar', material: 'wood', value: 420, maxHp: 22, mass: 3.2, halfExtents: [0.22, 0.56, 0.14] },
  water_cooler: { nameEs: 'Dispensador de Agua', nameEn: 'Water Cooler', material: 'glass', value: 290, maxHp: 34, mass: 18, halfExtents: [0.2, 0.65, 0.2], extraDebris: 'water' },
  pressurized_canister: { nameEs: 'Cilindro CO₂ Explosivo', nameEn: 'Pressurized CO₂ Canister', material: 'metal', value: 210, maxHp: 14, mass: 11, halfExtents: [0.16, 0.42, 0.16], explosive: true },
  hanging_lamp: { nameEs: 'Lámpara Industrial', nameEn: 'Hanging Lamp', material: 'glass', value: 195, maxHp: 14, mass: 3.5, liftable: false, hanging: true, halfExtents: [0.28, 0.28, 0.28] },
  framed_kpi_art: { nameEs: 'Cuadro Corporativo', nameEn: 'Framed Wall Art', material: 'glass', value: 175, maxHp: 16, mass: 4, liftable: false, wallMounted: true, halfExtents: [0.54, 0.72, 0.08] },
  bar_stool: { nameEs: 'Banco de Acero', nameEn: 'Steel Bar Stool', material: 'metal', value: 145, maxHp: 50, mass: 6.5, halfExtents: [0.22, 0.36, 0.22] },
  bench_desk_white: { nameEs: 'Escritorio Bench Blanco', nameEn: 'White Bench Desk', material: 'wood', value: 680, maxHp: 95, mass: 46, liftable: false, supportTopY: 0.76, halfExtents: [1.4, 0.38, 0.68] },
  ergo_chair: { nameEs: 'Silla Ergonómica', nameEn: 'Ergonomic Mesh Chair', material: 'metal', value: 310, maxHp: 44, mass: 13, halfExtents: [0.32, 0.58, 0.32] },
  gaming_chair: { nameEs: 'Silla Gaming Negra', nameEn: 'Black Gaming Chair', material: 'metal', value: 440, maxHp: 52, mass: 17, halfExtents: [0.35, 0.65, 0.35] },
  grafana_tv: { nameEs: 'TV Grafana 65"', nameEn: '65" Grafana TV', material: 'electronics', value: 1850, maxHp: 48, mass: 26, liftable: false, wallMounted: true, halfExtents: [0.95, 0.56, 0.1] },
  ceiling_tv: { nameEs: 'TV Colgante', nameEn: 'Ceiling-Mounted TV', material: 'electronics', value: 1200, maxHp: 38, mass: 18, liftable: false, hanging: true, halfExtents: [0.75, 0.45, 0.14] },
  pos_kiosk: { nameEs: 'Kiosco POS Vertical', nameEn: 'POS Touch Kiosk', material: 'electronics', value: 890, maxHp: 36, mass: 14, extraDebris: 'paper', halfExtents: [0.18, 0.36, 0.16] },
  pos_tablet: { nameEs: 'Tablet POS', nameEn: 'POS Tablet Stand', material: 'electronics', value: 540, maxHp: 22, mass: 4.2, halfExtents: [0.18, 0.2, 0.15] },
  dev_monitor_real: { nameEs: 'Monitor de Oficina', nameEn: 'Office Monitor', material: 'electronics', value: 620, maxHp: 26, mass: 6.8, halfExtents: [0.38, 0.27, 0.15] },
  macbook_pro: { nameEs: 'MacBook Pro', nameEn: 'MacBook Pro', material: 'electronics', value: 1450, maxHp: 22, mass: 2.0, extraDebris: 'keys', halfExtents: [0.18, 0.12, 0.14] },
  white_cabinet: { nameEs: 'Archivador Blanco', nameEn: 'White Tall Cabinet', material: 'wood', value: 420, maxHp: 88, mass: 40, liftable: false, supportTopY: 1.88, halfExtents: [0.42, 0.94, 0.3] },
  green_alien: { nameEs: 'Alien Verde', nameEn: 'Peeking Green Alien', material: 'ceramic', value: 250, maxHp: 18, mass: 2.6, halfExtents: [0.18, 0.22, 0.18] },
  aquaman_poster: { nameEs: 'Póster Aquaman', nameEn: 'Aquaman Wall Poster', material: 'paper', value: 80, maxHp: 10, mass: 0.5, liftable: false, wallMounted: true, extraDebris: 'paper', halfExtents: [0.24, 0.34, 0.03] },
  iced_coffee_cup: { nameEs: 'Café Helado', nameEn: 'Iced Coffee Cup', material: 'glass', value: 12, maxHp: 6, mass: 0.4, extraDebris: 'water', halfExtents: [0.055, 0.09, 0.055] },
  red_bucket_cup: { nameEs: 'Vaso Rojo Grande', nameEn: 'Large Red Tumbler', material: 'plastic', value: 35, maxHp: 12, mass: 0.9, halfExtents: [0.11, 0.14, 0.11] },
  shipping_boxes: { nameEs: 'Cajas de Envío', nameEn: 'Shipping Boxes', material: 'wood', value: 45, maxHp: 18, mass: 3.2, extraDebris: 'paper', halfExtents: [0.24, 0.22, 0.2] },
  frosted_glass_panel: { nameEs: 'Panel de Vidrio Esmerilado', nameEn: 'Frosted Glass Divider', material: 'glass', value: 650, maxHp: 36, mass: 30, liftable: false, halfExtents: [1.0, 1.15, 0.07] },
};

export function createBody(type, { seedText = 'DEMO', variant = 0 } = {}) {
  const spec = PROP_SPECS[type];
  return {
    type, seedText, variant,
    liftable: true, hanging: false, wallMounted: false, explosive: false,
    ...spec,
    halfExtents: new Vector3(...spec.halfExtents),
    hp: spec.maxHp, destroyed: false, hissing: false, hissTimer: 0,
    grounded: !spec.hanging && !spec.wallMounted, supportedBy: null,
    heldBy: null, owner: null, thrown: false,
    position: new Vector3(), rotation: new Vector3(),
    vel: new Vector3(), angVel: new Vector3(),
  };
}
