// Chunk 4: the glints themselves. A small four-point twinkle (white core, a tint per kind, drawn additively) on every research spot that has not been collected today.
// ~30 tiny Images, one texture, updated with a sine each frame. prefers-reduced-motion = a steady, gentle light (no pulsing). Never blocks anything: purely visual.
import type Phaser from 'phaser';
import type { ResearchSpot, SpotKind } from '../core/research';

const T = 32;
export const GLINT_TINT: Record<SpotKind, number> = { rock: 0xffd79a, dust: 0xfff1cf, dune: 0xffe6b0, crater: 0xd9c2ff, ice: 0x9deaff };
const KEY = 'glint_star';

export interface GlintArt { /** Call every frame. `done(id)` says whether the spot was collected today. */ update(nowMs: number, done: (id: string) => boolean, reduced?: boolean): void; spots: ResearchSpot[] }

export function buildGlints(scene: Phaser.Scene, spots: ResearchSpot[]): GlintArt {
  if (!scene.textures.exists(KEY)) {
    const g = scene.add.graphics(); g.fillStyle(0xffffff, 0.22); g.fillCircle(16, 16, 9); g.fillStyle(0xffffff, 0.9);
    g.fillTriangle(16, 1, 13, 16, 19, 16); g.fillTriangle(16, 31, 13, 16, 19, 16); g.fillTriangle(1, 16, 16, 13, 16, 19); g.fillTriangle(31, 16, 16, 13, 16, 19);
    g.fillStyle(0xffffff, 1); g.fillCircle(16, 16, 2.5); g.generateTexture(KEY, 32, 32); g.destroy();
  }
  const imgs = spots.map(sp => scene.add.image((sp.x + 0.5) * T, (sp.y + 0.5) * T, KEY).setTint(GLINT_TINT[sp.kind]).setBlendMode(1 as unknown as Phaser.BlendModes).setDepth(3.5));
  return {
    spots,
    update(nowMs, done, reduced = false) {
      imgs.forEach((im, i) => {
        const sp = spots[i], off = done(sp.id);
        if (im.visible === off) im.setVisible(!off);
        if (off) return;
        const ph = (Math.sin(nowMs / 420 + i * 1.7) + 1) / 2;
        im.setAlpha(reduced ? 0.75 : 0.45 + 0.5 * ph).setScale(reduced ? 0.75 : 0.55 + 0.35 * ph).setAngle(reduced ? 0 : ph * 12);
      });
    },
  };
}
