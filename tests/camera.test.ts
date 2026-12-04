import { describe, expect, it } from 'vitest';
import { cameraZoom, isDesktopView, isTabletView } from '../src/game/camera';
describe('camera zoom', () => {
  it('phones sit at 80% of the base zoom (between the old 0.6 and the original 1.0)', () => {
    expect(cameraZoom(390, 780)).toBe(0.8);
    expect(cameraZoom(412, 915)).toBe(0.8);
    expect(cameraZoom(780, 390)).toBe(0.8);
    expect(cameraZoom(600, 580)).toBe(1.2);
  });
  it('coarse-pointer tablets zoom out by 40%', () => {
    expect(isTabletView(768, 1024, true)).toBe(true);
    expect(cameraZoom(768, 1024, true)).toBe(1.25);
    expect(cameraZoom(1024, 768, true)).toBe(0.75);
  });
  it('desktop is zoomed out by 50% then in by 15%: 1.15 at 1280x800, 1.45 at 1920x1080', () => {
    expect(cameraZoom(900, 600)).toBe(0.85);
    expect(isDesktopView(1280, 800)).toBe(true); expect(cameraZoom(1280, 800)).toBe(1.15); expect(cameraZoom(1920, 1080)).toBe(1.45);
  });
  it('always stays on a 0.05 step and at least 0.75 on desktop', () => {
    for (const [w, h] of [[900, 600], [1024, 768], [1366, 768], [1440, 900], [2560, 1440], [3840, 2160]]) { const z = cameraZoom(w, h); expect(z).toBeGreaterThanOrEqual(0.75); expect(Math.abs(z * 20 - Math.round(z * 20))).toBeLessThan(1e-9); }
  });
});
