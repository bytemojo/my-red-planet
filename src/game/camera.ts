// Camera zoom for the world view (pure, tested). Phones now sit at 80% of the base zoom: close enough to see the player and
// nearby rooms clearly, far enough to still show the surroundings (0.6 was too far out, 1.0 too tight). Desktop zooms out by 50%.
// Desktop is 15% closer than before (0.05 steps); tablets keep the old 0.25 steps; phones use 0.05 steps.
// Coarse-pointer tablets zoom out another 40% (x 0.6) for the larger, touch-friendly play field.
export const DESKTOP_MIN_W = 900, DESKTOP_MIN_H = 600, DESKTOP_ZOOM_FACTOR = 0.5, PHONE_ZOOM_FACTOR = 0.8, PHONE_MIN_ZOOM = 0.5;
export const DESKTOP_ZOOM_IN = 1.15; // desktop gameplay is 15% closer than the old 0.5x view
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
  if (isDesktopView(w, h)) return Math.max(0.75, Math.round(q(base * DESKTOP_ZOOM_FACTOR) * DESKTOP_ZOOM_IN * 20) / 20);
  return Math.max(PHONE_MIN_ZOOM, Math.round(base * PHONE_ZOOM_FACTOR * 20) / 20);
}
