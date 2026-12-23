<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="assets/banner-dark.svg">
    <img alt="SMASH.RM — Juego 3D tipo smashroom en WebGL2 inspirado en git.gp" src="assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <img alt="Motor Three.js WebGL2" src="https://img.shields.io/badge/motor-Three.js%20%C2%B7%20WebGL2-d2ff47?style=flat-square&labelColor=092922">
  <img alt="Un solo HTML sin CDNs" src="https://img.shields.io/badge/bundle-1%20HTML%20%C2%B7%200%20CDNs-fcfcf9?style=flat-square&labelColor=092922">
  <img alt="4 cuartos y 20 objetos 3D" src="https://img.shields.io/badge/cuartos-4%20cuartos%20%C2%B7%2020%20objetos-f33919?style=flat-square&labelColor=092922">
  <a href="LICENSE"><img alt="Licencia MIT" src="https://img.shields.io/badge/licencia-MIT-d2ff47?style=flat-square&labelColor=092922"></a>
</p>

<p align="center">
  <a href="README.md">English</a> · <b>Español</b>
</p>

<p align="center">
  <b>Tu estrés construye el cuarto. Destroza escritorios de vidrio, monitores ultrawide, pirámides de botellas y cilindros CO₂ en 3D — sin CDNs, en un solo archivo HTML.</b>
</p>

```bash
git clone https://github.com/wincrack07/smash-rm.git
cd smash-rm && npm install && npm run build
```

Luego abre **`dist/index.html`** directamente en tu navegador (todo el juego, Three.js, texturas procedurales, sintetizador Web Audio y fuentes `@fontsource` vienen empaquetados inline para funcionar offline).

> La estética editorial, la dualidad Día / Noche Neón, el Modo Foto (`F`) y el Mapa del Cuarto (`M`) toman inspiración directa de [git.gp](https://www.git.gp/) — reinterpretado como un laboratorio de demolición 3D con reacciones en cadena y fragmentos instanciados.

---

## ✦ Míralo en acción

![SMASH.RM en modo Día dentro del cuarto Oficina Corporativa](assets/screen-day.png)

<p align="center"><sub>Bahía 01 en modo Día — monitores ultrawide con pantallas de error en vivo, mamparas de cristal, ventanal urbano y el bate de aluminio <code>||| SMASH.RM |||</code> encuadrado en primera persona.</sub></p>

<table>
<tr>
<td width="50%"><img src="assets/screen-landing.png" alt="Pantalla de inicio editorial de SMASH.RM en papel cálido con logotipo SVG inclinado"></td>
<td width="50%"><img src="assets/screen-night.png" alt="SMASH.RM en Modo Noche Neón con tiras LED cyan, skyline nocturno y mazo forjado"></td>
</tr>
<tr>
<td><sub><b>Portada editorial.</b> Papel cálido, wordmark inclinado con mosaico fracturado, campo de código/estrés, 4 cuartos y 3 modos de juego.</sub></td>
<td><sub><b>Modo Noche Neón (<code>N</code>).</b> Piso reflectivo, tiras LED cyan perimetrales, reflejos procedurales PMREM y mazo de demolición completo.</sub></td>
</tr>
<tr>
<td width="50%"><img src="assets/screen-photo.png" alt="Modo Foto congelado orbitando al operador con casco rojo y franja lima curva"></td>
<td width="50%"><img src="assets/screen-map.png" alt="Mapa del Cuarto aéreo sin techo con marcas de piso visibles"></td>
</tr>
<tr>
<td><sub><b>Modo Foto (<code>F</code>).</b> Congela física y escombros en el aire con órbita libre, 4 ángulos instantáneos y descarga PNG directa.</sub></td>
<td><sub><b>Mapa del Cuarto (<code>M</code>).</b> Oculta el techo para vista aérea con tooltips por objeto, contador de intactos y presets de cámara.</sub></td>
</tr>
</table>

---

## ✦ Qué hace

SMASH.RM es un smashroom 3D autocontenido pensado para respuesta ágil, 60 FPS constantes y máximo cuidado visual.

|   |   |
|---|---|
| **4 cuartos curados** | *Oficina Corporativa*, *Bar de Cristal*, *Salón Retro & Música* y *Cuarto del Caos* — generados con semilla determinista a partir del texto que escribas (`#LUNES`, `#DEPLOY`). |
| **20 objetos 3D compuestos** | Modelos multi-parte (no cajas simples): monitores ultrawide y CRT con grietas reales al recibir impacto, torres PC RGB, impresoras que disparan hojas, teclados que sueltan teclas, botellas y jarrones `LatheGeometry`, mamparas de vidrio, arcades, guitarras, dispensador de agua, lámparas colgantes y cilindros CO₂ explosivos. |
| **Física en cadena** | Rompe una mesa o estante para derribar todo lo que está encima; golpea los cilindros rojos CO₂ para activar su siseo y desatar una onda expansiva radial. |
| **Pools de escombros instanciados** | `InstancedMesh` persistentes para vidrio, astillas de madera, cerámica, restos electrónicos, hojas planeando, chispas aditivas, polvo y marcas de impacto/agua en el piso. |
| **Día y Noche Neón (`N`)** | Cambio inmediato entre tragaluces de día y tiras LED cyan nocturnas con reflejos `PMREMGenerator` y rascacielos iluminados afuera. |
| **Modo Foto (`F`)** | Congela la explosión, orbita alrededor del operador de casco rojo, salta entre *Acción / Frontal / Detalle / Panorámica* y guarda una captura PNG desde WebGL. |
| **Mapa del Cuarto (`M`)** | Quita el techo para inspeccionar desde arriba el estado, material y valor de cada objeto restante al pasar el cursor. |
| **Audio procedural Web Audio** | Sin MP3 externos — foley sintetizado por material (vidrio, cerámica, electrónica, metal, madera, siseo CO₂, explosión) más pulso rítmico reactivo al combo. |
| **Un solo archivo HTML** | `scripts/build.mjs` empaqueta Three.js, CSS, JS y fuentes `@fontsource` en base64 (`Anton`, `Instrument Sans`, `IBM Plex Mono`) en ~751 KB con **0 URLs externas**. |

---

## ✦ Cómo fluye la destrucción

```mermaid
%%{init: {'theme':'base','themeVariables':{'primaryColor':'#fcfcf9','primaryTextColor':'#092922','primaryBorderColor':'#092922','lineColor':'#4b615b','edgeLabelBackground':'#fcfcf9','fontFamily':'ui-sans-serif, system-ui, sans-serif','fontSize':'15px'}}}%%
flowchart TB
  subgraph inicio [" "]
    direction LR
    A([1 · Semilla + Cuarto<br/>layout PRNG · 20 objetos]) --> B([2 · Arma y Mira<br/>1–4 armas · raycast híbrido]) --> C{{3 · Carga o Lanza<br/>anillo lima = crítico · bola der.}}
  end
  subgraph caos [" "]
    direction LR
    D([4 · Impacto Físico<br/>grietas · colapso · CO₂]) --> E([5 · Escombros Instanciados<br/>vidrio · papel · chispas · marcas]) --> F([6 · Juice y Puntaje<br/>foley Web Audio · hitstop · Furia ×2])
    E -. F / M .-> G([Modo Foto · Mapa<br/>congelar · orbitar · PNG])
  end
  inicio --> caos

  classDef base fill:#fcfcf9,stroke:#092922,stroke-width:2px,color:#092922;
  classDef lead fill:#d2ff47,stroke:#092922,stroke-width:2px,color:#092922;
  classDef accent fill:#dff4ee,stroke:#092922,stroke-width:2px,color:#092922;
  class A,B,D,E,F base;
  class C lead;
  class G accent;
  style inicio fill:none,stroke:none;
  style caos fill:none,stroke:none;
```

---

## ✦ Cuartos, arsenal y modos

### Cuartos

| Cuarto | Ambientación y piezas clave |
|---|---|
| **Oficina Corporativa** | Escritorio ejecutivo de vidrio, monitores ultrawide (`HTTP 500` / `-98.4%`), cubículos con mamparas, impresoras, dispensador de agua y cuadros marcados con tu semilla. |
| **Bar de Cristal** | Pirámide central de botellas sobre mesa templada, tres estantes industriales cargados, jarrones, pilas de platos, cajas de vino y tanques CO₂. |
| **Salón Retro & Música** | Tres arcades `SMASH GP` encendidos, torre de CRT retro, guitarras acústicas, torres PC RGB, vitrinas y lámparas colgantes. |
| **Cuarto del Caos** | Mezcla densa de todos los setpieces alrededor de 3 cilindros CO₂ colocados para reacciones en cadena masivas. |

### Arsenal

| Tecla | Arma | Especialidad |
|---|---|---|
| `1` | **Bate** | Arco horizontal rápido con gran empuje (`||| SMASH.RM |||`). |
| `2` | **Mazo** | Cabeza octogonal forjada con onda expansiva de `2.1m` y mayor hitstop. |
| `3` | **Palanca** | Golpes rapidísimos con bono crítico `1.8×` contra vidrio y electrónica. |
| `4` | **Bola de Acero** | Lanzador a distancia con vista previa de arco parabólico al cargar. |

### Modos

- **Libre** — Sin límite de tiempo; suelta cajas extra con `G`.
- **60s** — Carrera de un minuto para maximizar `$` destruido y rachas de Furia ×2.
- **100%** — Demolición total cronometrada hasta romper el último objeto.

---

## ✦ Controles

| Acción | Entrada |
|---|---|
| Moverse / Sprint | `W` `A` `S` `D` o `↑` `↓` + `Shift` |
| Golpear / Cargar crítico | `Clic izq.` o `Espacio` (mantén hasta anillo lima) |
| Agarrar objeto / Lanzar bola | `Clic der.` o `T` |
| Girar cámara | `←` `→`, arrastrar clic der. o `L` (Pointer Lock opcional) |
| Cambiar arma | `1` `2` `3` `4` |
| Activar Furia ×2 (al 100 %) | `E` |
| Modo Foto / Mapa / Noche Neón | `F` / `M` / `N` |
| Cambiar cámara (1ª / 3ª / Panorámica) | `V` |
| Soltar caja *(modo Libre)* / Reiniciar / Pausa | `G` / `R` / `Esc` o `P` |

En dispositivos táctiles aparecen botones de cristal translúcido (`GOLPE` / `LANZA` / `FURIA`). Los ajustes y récords se guardan en `localStorage`, incluyendo selector de **idioma ES / EN**, sonido, música, movimiento reducido y calidad gráfica (`Auto` / `Alta` / `Baja`).

---

## ✦ Arquitectura y compilación

```text
smash-rm/
├── assets/                 # Banners SVG claro/oscuro y capturas verificadas
├── dist/index.html         # Compilación offline lista para jugar (~751 KB)
├── scripts/build.mjs       # Bundler esbuild IIFE + fuentes @fontsource en base64
└── src/
    ├── engine/             # Escena WebGL2, luces Día/Noche PMREM y texturas PBR
    ├── props/              # 20 arquetipos 3D compuestos y daño visual con grietas
    ├── rooms/              # Generadores PRNG de los 4 cuartos y cajas sorpresa
    ├── physics/            # Pools InstancedMesh y colapsos/explosiones en cadena
    ├── weapons/            # 4 armas 3D, estela de golpe y rig del operador
    ├── audio/              # Sintetizador foley Web Audio API y música reactiva
    ├── ui/                 # HUD 2D en canvas (cronómetro, mira, medidor Furia)
    ├── utils/              # PRNG determinista y textos bilingües ES/EN
    ├── styles.css          # Sistema editorial papel + cristal verde oscuro
    ├── template.html       # Portada, HUD, Modo Foto, Mapa y modales
    └── main.js             # Bucle principal, apuntado híbrido y récords locales
```

```bash
npm install
npm run build   # genera dist/index.html y valida 0 URLs externas
```

<p align="center"><sub>Licencia MIT · Construido con Three.js, esbuild y @fontsource · Inspirado en <a href="https://www.git.gp/">git.gp</a></sub></p>
