// Camera zoom for the world view (pure, tested). Phones zoom out by about 55%, then in by 20%; desktop by 50%.
// Desktop and tablet zoom stay on 0.25 steps; the phone-only 20% adjustment uses 0.05 increments.
// Coarse-pointer tablets zoom out another 40% (x 0.6) for the larger, touch-friendly play field.
export const DESKTOP_MIN_W = 900, DESKTOP_MIN_H = 600, DESKTOP_ZOOM_FACTOR = 0.5, PHONE_ZOOM_FACTOR = 0.7 * 0.65, PHONE_MIN_ZOOM = 0.5, PHONE_ZOOM_IN_FACTOR = 1.2;
export const TABLET_MIN_SIDE = 600, TABLET_ZOOM_FACTOR = 0.6;
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v));
const q = (z: number) => Math.round(z * 4) / 4;
export const isDesktopView = (w: number, h: number): boolean => w >= DESKTOP_MIN_W && h >= DESKTOP_MIN_H;
export const isTabletView = (w: number, h: number, coarse = false): boolean =>
  coarse && w >= TABLET_MIN_SIDE && h >= TABLET_MIN_SIDE;
/** The old rule (one 12-tile band fits the short side, 0.25 steps, 1 to 2.5), then 50% further out on desktop. */
export function cameraZoom(w: number, h: number, coarse = false): number {
  const base = clamp(q(Math.min(w, h) / (32 * 12)), 1, 2.5);
  if (isTabletView(w, h, coarse)) {
    const current = isDesktopView(w, h) ? Math.max(0.75, q(base * DESKTOP_ZOOM_FACTOR)) : base;
    return Math.max(0.75, q(current * TABLET_ZOOM_FACTOR));
  }
  if (isDesktopView(w, h)) return Math.max(0.75, q(base * DESKTOP_ZOOM_FACTOR));
  const phoneZoom = Math.max(PHONE_MIN_ZOOM, q(base * PHONE_ZOOM_FACTOR));
  return Math.round(phoneZoom * PHONE_ZOOM_IN_FACTOR * 100) / 100;
}
