// Step 28g: the Mars truck art. Original Humvee-style design, metal and glass only: a boxy amber body, cab with glass, short hood, roof rack,
// a small roof solar panel, whip antenna, rear cargo bed with metal crates, big knobby oversized tyres, headlights that glow at night.
// Local drawing coords: (0,0) = ground centre under the truck, the front faces +x (side view). setPlacement() moves it, picks one of 8 views from the heading
// (E, SE, S, SW, W, NW, N, NE) and mirrors the drawing for the west-facing ones. Only 5 are drawn: side (E), 3/4 front (SE), front (S), back (N), 3/4 back (NE);
// W, SW and NW are the mirror images of E, SE and NE.
// Layers: STATIC body (drawn once), DYNAMIC (wheels, panel shimmer, dust puffs), GLOW (additive: headlights + panel sheen).
// States: parked idle = the roof panel shimmers; driving = wheels turn and dust puffs trail behind. Reduced motion = still wheels, no puffs, steady panel.
import type Phaser from 'phaser';

const T = 32;
/** Where the truck is parked at the start: the middle of the truck bay pad (tiles x32-37, y30-33). */
export const TRUCK_PARK = { x: 34.5 * T, y: 32 * T } as const;
export const TRUCK_SIZE = { w: 96, h: 70 } as const;   // body + antenna, in px
export const WHEEL_X = [-29, 29] as const, WHEEL_R = 13, WHEEL_Y = -13;
export const WHEEL_RAD_PER_S = 7;                        // wheels turn this fast while driving

const VIEW_COUNT = 8;
/** Which of the 8 views for a heading (radians, 0 = east, PI/2 = south): 0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE. Same maths as core/truck.ts truckView. */
export const viewOfHeading = (heading: number): number => { const w = ((heading + Math.PI) % (Math.PI * 2) + Math.PI * 2) % (Math.PI * 2) - Math.PI; return ((Math.round(w / (Math.PI / 4)) % VIEW_COUNT) + VIEW_COUNT) % VIEW_COUNT; };
/** The 5 drawn shapes: side, 3/4 front, front, back, 3/4 back; and whether the drawing is mirrored (the three west-facing views). */
export const shapeOfView = (view: number): 'side' | 'front34' | 'front' | 'back' | 'back34' => (['side', 'front34', 'front', 'front34', 'side', 'back34', 'back', 'back34'] as const)[view];
export const mirrorOfView = (view: number): 1 | -1 => (view === 3 || view === 4 || view === 5 ? -1 : 1);

export interface TruckPose { /** 0..1 position of the sheen sweeping over the roof panel (steady 0.5 when reduced) */ shimmer: number; /** dust puffs behind the truck (empty unless driving) */ puffs: { x: number; y: number; r: number; a: number }[] }
/** Pure animation. Puffs rise and fade behind the rear tyre; none when parked or with reduced motion. */
export function truckPose(nowMs: number, driving: boolean, reduced = false, heading = 0): TruckPose {
  if (reduced) return { shimmer: 0.5, puffs: [] };
  const shimmer = (nowMs % 2400) / 2400;
  const puffs: TruckPose['puffs'] = [];
  const bx = -Math.cos(heading), by = -Math.sin(heading) * 0.5; // screen direction away from where the truck is heading (2.5D: up and down the screen count half)
  if (driving) for (let i = 0; i < 6; i++) { const ph = ((nowMs / 700) + i / 6) % 1, along = 44 + ph * 30; puffs.push({ x: bx * along, y: -3 - ph * 12 - (i % 2) * 3 + by * along, r: 3 + ph * 7, a: 0.5 * (1 - ph) }); }
  return { shimmer, puffs };
}
/** Pure: the wheel angle after dt seconds (only turns while driving). */
export const stepWheel = (angle: number, dtS: number, driving: boolean): number => driving ? (angle + WHEEL_RAD_PER_S * dtS) % (Math.PI * 2) : angle;
/** Pure: the wheel angle after dt seconds at a signed ground speed (px/s, negative = reversing). Full speed (150) turns as fast as the old constant. */
export const stepWheelBySpeed = (angle: number, dtS: number, speed: number): number => { const a = (angle + (speed / 150) * WHEEL_RAD_PER_S * dtS) % (Math.PI * 2); return a < 0 ? a + Math.PI * 2 : a; };

export interface TruckDraw { driving: boolean; /** signed ground speed in px/s (negative = reversing); the wheels turn with it. Missing = full speed while `driving`. */ speed?: number; /** 0..1 night-light strength (core daylight().lamp) */ lamp: number; reduced?: boolean }
export interface TruckArt {
  /** Move the truck (feet position in world px) and set which way it points. `heading` (radians, 0 = east) picks one of the 8 views; without it only `facing` is known (east or west). Depth follows y so the player sorts correctly. */
  setPlacement(x: number, y: number, facing: 1 | -1, heading?: number): void;
  /** The view (0 E, 1 SE, 2 S, 3 SW, 4 W, 5 NW, 6 N, 7 NE) currently drawn. */
  view(): number;
  /** Cheap to call every frame. */
  update(nowMs: number, d: TruckDraw): void;
  /** The small faint energy bar floating above the truck. `energy` is 0..1. Shown while someone is in the cab or the battery is not full (charging); hidden when parked and full. */
  setEnergy(energy: number, show: boolean, inCab: boolean): void;
}

export function buildTruck(scene: Phaser.Scene): TruckArt {
  const st = scene.add.graphics(), dy = scene.add.graphics(), glow = scene.add.graphics().setBlendMode(1 as unknown as Phaser.BlendModes); // ADD
  const layers = [st, dy, glow];
  const bar = scene.add.graphics(); // created LAST and kept out of `layers`: it is never mirrored with the truck, so it always fills left to right
  const rect = (g: Phaser.GameObjects.Graphics, k: number) => (x: number, y: number, w: number, h: number, c: number, a = 1) => { g.fillStyle(c, a); g.fillRect(x * k, y, w * k, h); };

  /** Side view (E). `k` squeezes it sideways for the 3/4 views (0.78): the same truck seen at an angle. */
  const drawSide = (k: number) => {
    const R = rect(st, k);
    // ground shadow
    st.fillStyle(0x000000, 0.3); st.fillEllipse(0, -1, 108 * (k === 1 ? 1 : 0.92), 12);
  // cargo bed (rear, left): dark floor, ribbed side, two metal crates with straps
  R(-48, -26, 34, 14, 0x3b4560); R(-48, -26, 34, 2, 0x8d99b3); for (let i = 0; i < 6; i++) R(-46 + i * 6, -24, 1, 10, 0x24365a);
  R(-44, -36, 14, 12, 0x6f7f9c); R(-44, -36, 14, 2, 0xc9d5ea); R(-44, -26, 14, 2, 0x24365a); R(-38, -36, 2, 12, 0xffb340);
  R(-28, -32, 12, 8, 0x93a8cc); R(-28, -32, 12, 2, 0xe3ecff); R(-28, -26, 12, 2, 0x24365a); R(-23, -32, 2, 8, 0x24365a);
  // body: lower hull (shadow edge, main amber panel, lit top edge, dark rocker)
  R(-14, -26, 62, 16, 0x7a3f12); R(-14, -26, 62, 12, 0xd9822b); R(-14, -26, 62, 2, 0xf2b45c); R(-14, -16, 62, 2, 0xa8601d);
  R(-14, -12, 62, 3, 0x24365a);                                      // rocker guard
  R(-14, -24, 2, 12, 0xf2b45c); R(46, -24, 2, 12, 0x8a4a14);         // lit rear edge, shaded front edge
  for (const sx of [6, 22, 36]) R(sx, -24, 1, 10, 0xa8601d, 0.9);    // panel seams
  R(10, -21, 6, 2, 0x24100a); R(11, -20, 4, 1, 0xf2b45c);            // door handle
  // hood (front): short and boxy with vents
  R(30, -32, 18, 8, 0xd9822b); R(30, -32, 18, 2, 0xf2b45c); R(30, -26, 18, 2, 0xa8601d);
  for (let i = 0; i < 3; i++) R(34 + i * 4, -30, 2, 3, 0x7a3f12);
  // cab: pillars, windscreen and side windows (cyan-tinted glass), roof
  R(-10, -46, 42, 22, 0xd9822b); R(-10, -46, 42, 2, 0xf2b45c); R(-10, -46, 2, 22, 0xf2b45c); R(30, -44, 2, 20, 0x8a4a14);
  R(-6, -42, 14, 12, 0x24365a); R(-5, -41, 12, 10, 0x2a8fb0); R(-5, -41, 12, 2, 0x8ceaff); R(-5, -39, 3, 8, 0x5fc7e3);   // rear window
  R(11, -42, 15, 12, 0x24365a); R(12, -41, 13, 10, 0x2a8fb0); R(12, -41, 13, 2, 0x8ceaff); R(13, -39, 3, 8, 0x5fc7e3);    // door window
  R(26, -42, 5, 12, 0x24365a); R(27, -41, 3, 10, 0x2a8fb0);                                                               // windscreen edge
  // roof rack: rails on posts, with cross bars
  for (const px of [-8, 8, 28]) R(px, -50, 2, 5, 0x56627c);
  R(-9, -52, 40, 2, 0x8d99b3); R(-9, -52, 40, 1, 0xe3ecff); for (const px of [0, 14, 24]) R(px, -53, 2, 3, 0x6f7f9c);
  // whip antenna on the rear of the roof with a tiny base
  R(-12, -52, 5, 3, 0x24365a); R(-11, -70, 1, 18, 0xc9d5ea); R(-12, -72, 3, 3, 0xff5a4a);
  // roof solar panel (static frame; the sheen is dynamic)
  R(-4, -57, 30, 6, 0x24365a); R(-3, -56, 28, 4, 0x1a2a55); for (let i = 1; i < 6; i++) R(-3 + i * 4.6, -56, 1, 4, 0x39528a); R(-3, -54, 28, 1, 0x39528a);
  // bumpers, grille, winch plate
  R(44, -18, 6, 8, 0x24365a); R(44, -18, 6, 2, 0x8d99b3); R(46, -26, 3, 8, 0x3b4560); for (let i = 0; i < 3; i++) R(46, -25 + i * 2.5, 3, 1, 0x0c1830);
  R(-50, -16, 4, 6, 0x24365a); R(-50, -16, 4, 2, 0x8d99b3);
  // lamps: front headlight housing and rear tail light
  R(45, -27, 4, 5, 0x24365a); R(46, -26, 3, 3, 0xfff3c9);
  R(-50, -24, 3, 4, 0x24365a); R(-49, -23, 2, 2, 0xff5a4a);
    // wheel arches (dark half discs the tyres sit in)
    for (const wx of WHEEL_X) { st.fillStyle(0x24100a, 1); if (k === 1) st.fillCircle(wx, WHEEL_Y, WHEEL_R + 3); else st.fillEllipse(wx * k, WHEEL_Y, (WHEEL_R + 3) * 2 * (0.5 + 0.5 * k), (WHEEL_R + 3) * 2); }
  };
  /** The end of the truck that shows in a 3/4 view: the front (grille, lamp, bumper) or the rear (tailgate, crates, tail lights). Drawn at the near end of the squeezed side. */
  const drawFrontSlice = (k: number) => {
    const R = rect(st, 1), x0 = 48 * k;
    R(x0, -28, 15, 20, 0x7a3f12); R(x0, -28, 15, 20, 0xb9691f, 0.55); R(x0, -28, 15, 2, 0xf2b45c);        // shaded front panel
    R(x0 + 2, -25, 11, 9, 0x3b4560); for (let i = 0; i < 3; i++) R(x0 + 2, -24 + i * 3, 11, 1, 0x0c1830); // grille slats
    R(x0 + 9, -27, 5, 5, 0x24365a); R(x0 + 10, -26, 3, 3, 0xfff3c9);                                       // headlight
    R(x0 - 1, -17, 16, 7, 0x24365a); R(x0 - 1, -17, 16, 2, 0x8d99b3);                                      // bumper
  };
  const drawRearSlice = (k: number) => {
    const R = rect(st, 1), x0 = -50 * k - 15;
    R(x0, -34, 15, 24, 0x3b4560); R(x0, -34, 15, 2, 0x8d99b3); for (let i = 0; i < 3; i++) R(x0 + 2 + i * 4, -31, 1, 18, 0x24365a);   // tailgate ribs
    R(x0 + 1, -42, 10, 8, 0x6f7f9c); R(x0 + 1, -42, 10, 2, 0xc9d5ea); R(x0 + 5, -42, 2, 8, 0xffb340);                                // crate peeking over the gate
    R(x0, -26, 4, 5, 0x24365a); R(x0 + 1, -25, 2, 3, 0xff5a4a);                                                                      // tail light
    R(x0 - 1, -17, 16, 7, 0x24365a); R(x0 - 1, -17, 16, 2, 0x8d99b3);                                                                 // bumper
  };
  /** Straight at the camera (S): hood, grille, headlights, windscreen, roof rack and panel. */
  const drawFront = () => {
    const R = rect(st, 1);
    st.fillStyle(0x000000, 0.3); st.fillEllipse(0, -1, 70, 12);
    R(-26, -26, 52, 14, 0x7a3f12); R(-26, -26, 52, 11, 0xd9822b); R(-26, -26, 52, 2, 0xf2b45c); R(-26, -14, 52, 2, 0xa8601d);   // lower body
    R(-29, -14, 58, 7, 0x24365a); R(-29, -14, 58, 2, 0x8d99b3);                                                               // front bumper
    R(-14, -25, 28, 11, 0x3b4560); for (let i = 0; i < 4; i++) R(-14, -24 + i * 2.6, 28, 1, 0x0c1830);                      // grille
    for (const sx of [-24, 15]) { R(sx, -26, 9, 7, 0x24365a); R(sx + 1, -25, 7, 5, 0xfff3c9); R(sx + 1, -25, 7, 1, 0xffffff, 0.6); }   // headlights
    R(-22, -36, 44, 10, 0xd9822b); R(-22, -36, 44, 2, 0xf2b45c); R(-22, -28, 44, 2, 0xa8601d); for (let i = 0; i < 4; i++) R(-9 + i * 5, -34, 2, 4, 0x7a3f12);   // hood
    R(-24, -52, 48, 18, 0xd9822b); R(-24, -52, 48, 2, 0xf2b45c); R(-24, -52, 2, 18, 0xf2b45c); R(22, -52, 2, 18, 0x8a4a14);   // cab front
    R(-20, -49, 40, 13, 0x24365a); R(-19, -48, 38, 11, 0x2a8fb0); R(-19, -48, 38, 2, 0x8ceaff); R(-17, -46, 8, 8, 0x5fc7e3, 0.8); R(-1, -48, 2, 11, 0x24365a);   // windscreen
    for (const px of [-20, 18]) R(px, -57, 2, 6, 0x56627c); R(-21, -59, 42, 2, 0x8d99b3); R(-21, -59, 42, 1, 0xe3ecff);          // roof rack
    R(-17, -66, 34, 7, 0x24365a); R(-16, -65, 32, 5, 0x1a2a55); for (let i = 1; i < 7; i++) R(-16 + i * 4.6, -65, 1, 5, 0x39528a); R(-16, -63, 32, 1, 0x39528a);   // roof solar panel
    R(14, -84, 1, 18, 0xc9d5ea); R(13, -86, 3, 3, 0xff5a4a);                                                                  // antenna
  };
  /** Straight away from the camera (N): the cab's back, cargo crates, tailgate, tail lights, rear bumper. */
  const drawBack = () => {
    const R = rect(st, 1);
    st.fillStyle(0x000000, 0.3); st.fillEllipse(0, -1, 70, 12);
    R(-24, -58, 48, 20, 0xd9822b); R(-24, -58, 48, 2, 0xf2b45c); R(-24, -58, 2, 20, 0xf2b45c); R(22, -58, 2, 20, 0x8a4a14);   // cab back, standing above the bed
    R(-18, -54, 36, 12, 0x24365a); R(-17, -53, 34, 10, 0x2a8fb0); R(-17, -53, 34, 2, 0x8ceaff); R(-1, -53, 2, 10, 0x24365a);   // rear window
    for (const px of [-20, 18]) R(px, -63, 2, 6, 0x56627c); R(-21, -65, 42, 2, 0x8d99b3); R(-21, -65, 42, 1, 0xe3ecff);          // roof rack
    R(-17, -72, 34, 7, 0x24365a); R(-16, -71, 32, 5, 0x1a2a55); for (let i = 1; i < 7; i++) R(-16 + i * 4.6, -71, 1, 5, 0x39528a); R(-16, -69, 32, 1, 0x39528a);   // roof solar panel
    R(-17, -90, 1, 18, 0xc9d5ea); R(-18, -92, 3, 3, 0xff5a4a);                                                                // antenna
    R(-22, -44, 18, 12, 0x6f7f9c); R(-22, -44, 18, 2, 0xc9d5ea); R(-22, -34, 18, 2, 0x24365a); R(-14, -44, 2, 12, 0xffb340);   // crates in the bed
    R(2, -41, 18, 9, 0x93a8cc); R(2, -41, 18, 2, 0xe3ecff); R(2, -34, 18, 2, 0x24365a); R(10, -41, 2, 9, 0x24365a);
    R(-26, -32, 52, 16, 0x3b4560); R(-26, -32, 52, 2, 0x8d99b3); for (let i = 0; i < 9; i++) R(-23 + i * 5.6, -29, 1, 11, 0x24365a);   // tailgate
    for (const sx of [-25, 17]) { R(sx, -29, 8, 7, 0x24365a); R(sx + 1, -28, 6, 5, 0xff5a4a); R(sx + 1, -28, 6, 1, 0xffb0a0); }   // tail lights
    R(-29, -16, 58, 7, 0x24365a); R(-29, -16, 58, 2, 0x8d99b3);                                                               // rear bumper
  };

  let angle = 0, lastMs = -1, lastKey = '', px = TRUCK_PARK.x, py = TRUCK_PARK.y, mirror: 1 | -1 = 1, curView = 0, curHeading = 0;
  const place = () => { layers.forEach((g, i) => { g.setPosition(px, py); g.setScale(mirror, 1); g.setDepth(py + i); }); bar.setPosition(px, py).setDepth(py + 3); };
  const K34 = 0.78; // the 3/4 views squeeze the side sideways
  const paint = () => {
    st.clear(); const shape = shapeOfView(curView);
    if (shape === 'side') drawSide(1); else if (shape === 'front34') { drawSide(K34); drawFrontSlice(K34); } else if (shape === 'back34') { drawSide(K34); drawRearSlice(K34); } else if (shape === 'front') drawFront(); else drawBack();
  };
  paint(); place();
  const BAR_W = 40, BAR_Y = -92; let barKey = '';
  /** Wheel positions for the current shape: side/3-4 views show the near-side pair, front/back show the two tyres seen end-on. */
  const wheel = (g: Phaser.GameObjects.Graphics, wx: number, shape: ReturnType<typeof shapeOfView>) => {
    if (shape === 'front' || shape === 'back') {
      const dir = shape === 'front' ? 1 : -1, ph = ((angle / (Math.PI * 2)) * dir % 1 + 1) % 1, top = -25, h = 25;
      g.fillStyle(0x0d0a08, 1); g.fillRect(wx - 5.5, top, 11, h); g.fillStyle(0x1a1512, 1); g.fillRect(wx - 3, top + 2, 6, h - 4);       // tyre end-on
      for (let k = 0; k < 6; k++) { const y = top + ((k + ph) % 6) * (h / 6); g.fillStyle(0x3b3530, 1); g.fillRect(wx - 5.5, y, 11, 2); g.fillStyle(0x6b6258, 1); g.fillRect(wx - 5.5, y, 11, 0.8); }   // treads roll past
      return;
    }
    const kx = shape === 'side' ? 1 : K34, rx = shape === 'side' ? 1 : 0.5 + 0.5 * K34, cx0 = wx * kx; // 3/4: squeezed positions, slightly narrower tyres
    const sq = (v: number) => v * rx;
    if (rx === 1) { g.fillStyle(0x0d0a08, 1); g.fillCircle(cx0, WHEEL_Y, WHEEL_R); } else { g.fillStyle(0x0d0a08, 1); g.fillEllipse(cx0, WHEEL_Y, WHEEL_R * 2 * rx, WHEEL_R * 2); }
    for (let k = 0; k < 12; k++) { const a = angle + (k * Math.PI) / 6, cx = cx0 + Math.cos(a) * sq(WHEEL_R - 1), cy = WHEEL_Y + Math.sin(a) * (WHEEL_R - 1); g.fillStyle(0x3b3530, 1); g.fillRect(cx - 2.5 * rx, cy - 2.5, 5 * rx, 5); g.fillStyle(0x6b6258, 1); g.fillRect(cx - 2.5 * rx, cy - 2.5, 5 * rx, 1); }
    g.fillStyle(0x1a1512, 1); if (rx === 1) g.fillCircle(cx0, WHEEL_Y, WHEEL_R - 5); else g.fillEllipse(cx0, WHEEL_Y, (WHEEL_R - 5) * 2 * rx, (WHEEL_R - 5) * 2);
    g.fillStyle(0x56627c, 1); if (rx === 1) g.fillCircle(cx0, WHEEL_Y, 5); else g.fillEllipse(cx0, WHEEL_Y, 10 * rx, 10); g.fillStyle(0x93a8cc, 1); g.fillCircle(cx0, WHEEL_Y, 2.4 * rx);
    for (let k = 0; k < 5; k++) { const a = angle + (k * Math.PI * 2) / 5; g.fillStyle(0xe3ecff, 1); g.fillRect(cx0 + Math.cos(a) * sq(3.6) - 0.5, WHEEL_Y + Math.sin(a) * 3.6 - 0.5, 1.5, 1.5); }
  };
  const wheelXs = (shape: ReturnType<typeof shapeOfView>): readonly number[] => (shape === 'front' || shape === 'back' ? [-25, 25] : WHEEL_X);
  /** Where the lamps are in this view (local px, before mirroring): bulbs, and the centre of the ground cone. `null` cone = heading away from the camera, nothing lit ahead to see. */
  const lamps = (shape: ReturnType<typeof shapeOfView>): { bulbs: [number, number][]; tails: [number, number][]; cone: [number, number][] } => {
    const dxs = Math.cos(curHeading) * mirror, dys = Math.sin(curHeading) * 0.5; // screen direction of travel, in local (mirrored) x
    switch (shape) {
      case 'side': return { bulbs: [[48, -24]], tails: [[-49, -22]], cone: [[68, -8], [84, -6]] };
      case 'front34': return { bulbs: [[48 * K34 + 11.5, -24]], tails: [], cone: [[48 * K34 + 11 + dxs * 40, -8 + dys * 40], [48 * K34 + 11 + dxs * 60, -6 + dys * 60]] };
      case 'front': return { bulbs: [[-20.5, -23], [19.5, -23]], tails: [], cone: [[0, 10], [0, 24]] };
      case 'back34': return { bulbs: [], tails: [[-50 * K34 - 12, -23]], cone: [] };
      case 'back': return { bulbs: [], tails: [[-21, -25], [21, -25]], cone: [] };
    }
  };
  return {
    setPlacement(x, y, f, heading) {
      px = x; py = y;
      const h = typeof heading === 'number' && Number.isFinite(heading) ? heading : f < 0 ? Math.PI : 0, v = viewOfHeading(h);
      curHeading = h; mirror = mirrorOfView(v);
      if (v !== curView) { curView = v; paint(); lastKey = ''; }
      place();
    },
    view: () => curView,
    setEnergy(energy, show, inCab) {
      const e = Math.max(0, Math.min(1, energy)), key = show ? `${Math.round(e * BAR_W)}|${inCab ? 1 : 0}` : 'off'; if (key === barKey) return; barKey = key;
      bar.clear(); if (!show) return;
      const a = inCab ? 0.55 : 0.32, low = e < 0.2, c = low ? 0xff7a4a : e < 0.5 ? 0xffb340 : 0x8ceaff;   // faint on purpose: just enough to read at a glance
      bar.fillStyle(0x0c1830, a * 0.7); bar.fillRect(-BAR_W / 2 - 1, BAR_Y - 1, BAR_W + 2, 5);
      bar.fillStyle(c, a); bar.fillRect(-BAR_W / 2, BAR_Y, Math.round(e * BAR_W), 3);
    },
    update(nowMs, d) {
      const dt = lastMs < 0 ? 0 : Math.min(0.1, (nowMs - lastMs) / 1000); lastMs = nowMs;
      const speed = typeof d.speed === 'number' ? d.speed : d.driving ? 150 : 0;
      if (!d.reduced) angle = stepWheelBySpeed(angle, dt, speed);
      const moving = d.driving || Math.abs(speed) > 5, shape = shapeOfView(curView);
      const p = truckPose(nowMs, moving, d.reduced, curHeading);
      const key = `${curView}|${Math.round(curHeading * 10)}|${moving ? Math.round(angle * 10) : 'p'}|${Math.round(p.shimmer * 24)}|${Math.round(d.lamp * 8)}|${p.puffs.length ? Math.round(nowMs / 60) : 0}`;
      if (key === lastKey) return; lastKey = key;
      dy.clear(); glow.clear();
      for (const wx of wheelXs(shape)) wheel(dy, wx, shape);
      // roof panel sheen: a bright diagonal band sweeping left to right (front/back views: across the panel as seen)
      if (shape === 'front' || shape === 'back') { const top = shape === 'front' ? -65 : -71, sx = -16 + p.shimmer * 30; dy.fillStyle(0x8ceaff, 0.55); dy.fillRect(sx, top, 3, 5); dy.fillStyle(0xffffff, 0.35); dy.fillRect(sx + 1, top, 1, 5); }
      else { const sx = (-3 + p.shimmer * 28) * (shape === 'side' ? 1 : K34); dy.fillStyle(0x8ceaff, 0.55); dy.fillRect(sx, -56, 3, 4); dy.fillStyle(0xffffff, 0.35); dy.fillRect(sx + 1, -56, 1, 4); }
      for (const q of p.puffs) { const qx = q.x * mirror; dy.fillStyle(0xb5693f, q.a); dy.fillCircle(qx, q.y, q.r); dy.fillStyle(0xd9a070, q.a * 0.5); dy.fillCircle(qx + 1, q.y - 1, q.r * 0.6); }
      // lamps at night: warm bulb glows and soft cones on the ground ahead (additive), red tail glows; they follow the view and the heading
      if (d.lamp > 0.02) {
        const L = lamps(shape);
        for (const [bx, by] of L.bulbs) { glow.fillStyle(0xfff3c9, 0.5 * d.lamp); glow.fillCircle(bx, by, 6); }
        if (L.cone[0]) { glow.fillStyle(0xfff3c9, 0.25 * d.lamp); glow.fillEllipse(L.cone[0][0], L.cone[0][1], 56, 16); }
        if (L.cone[1]) { glow.fillStyle(0xfff3c9, 0.12 * d.lamp); glow.fillEllipse(L.cone[1][0], L.cone[1][1], 70, 22); }
        for (const [tx, ty] of L.tails) { glow.fillStyle(0xff5a4a, 0.4 * d.lamp); glow.fillCircle(tx, ty, 4); }
      }
    },
  };
}
