// Performance: Phaser replays every drawing command of a Graphics object on every frame. Most of the world's
// furniture is drawn once and never changes, so bakeStatic() turns a FINISHED Graphics object into a single
// texture shown by one Image (same position, depth, alpha, blend mode). Only call it on Graphics that are never
// cleared, redrawn or reshaped afterwards. Tweens on alpha / x / y / visible still work on the returned Image.
import type Phaser from 'phaser';

// Phaser's Graphics command ids (Phaser.GameObjects.Graphics.Commands), copied so this file never loads Phaser at import time
// (unit tests import the art modules in plain Node, where Phaser cannot load).
const C = { ARC: 0, BEGIN_PATH: 1, CLOSE_PATH: 2, FILL_RECT: 3, LINE_TO: 4, MOVE_TO: 5, LINE_STYLE: 6, FILL_STYLE: 7, FILL_PATH: 8, STROKE_PATH: 9, FILL_TRIANGLE: 10, STROKE_TRIANGLE: 11, TRANSLATE: 16 } as const;
const MAX_SIDE = 2048;
let counter = 0;

/** Bounding box of everything a Graphics object draws, read from its command buffer. null = empty or unsafe to bake. */
export function graphicsBounds(buf: number[]): { x0: number; y0: number; x1: number; y1: number } | null {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity, lw = 1;
  const add = (x: number, y: number, pad = 0) => { if (x - pad < x0) x0 = x - pad; if (y - pad < y0) y0 = y - pad; if (x + pad > x1) x1 = x + pad; if (y + pad > y1) y1 = y + pad; };
  for (let i = 0; i < buf.length; i++) {
    switch (buf[i]) {
      case C.ARC: add(buf[i + 1], buf[i + 2], buf[i + 3] + lw); i += 7; break;
      case C.LINE_STYLE: lw = buf[i + 1]; i += 3; break;
      case C.FILL_STYLE: i += 2; break;
      case C.BEGIN_PATH: case C.CLOSE_PATH: case C.FILL_PATH: case C.STROKE_PATH: break;
      case C.FILL_RECT: add(buf[i + 1], buf[i + 2]); add(buf[i + 1] + buf[i + 3], buf[i + 2] + buf[i + 4]); i += 4; break;
      case C.LINE_TO: case C.MOVE_TO: add(buf[i + 1], buf[i + 2], lw); i += 2; break;
      case C.FILL_TRIANGLE: case C.STROKE_TRIANGLE:
        add(buf[i + 1], buf[i + 2], lw); add(buf[i + 3], buf[i + 4], lw); add(buf[i + 5], buf[i + 6], lw); i += 6; break;
      default: return null; // transforms, gradients, save/restore: leave this one as a live Graphics object
    }
  }
  return x0 === Infinity ? null : { x0, y0, x1, y1 };
}

/**
 * Replace a finished, static Graphics object with an Image of the same picture.
 * Returns the Image, or the original Graphics object untouched when baking is not safe (empty, transformed, or too big).
 */
export function bakeStatic(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics): Phaser.GameObjects.Graphics | Phaser.GameObjects.Image {
  const b = graphicsBounds(g.commandBuffer);
  if (!b || g.x !== 0 || g.y !== 0 || g.rotation !== 0 || g.scaleX !== 1 || g.scaleY !== 1) return g;
  const ox = Math.floor(b.x0) - 1, oy = Math.floor(b.y0) - 1; // integer origin, 1px margin for antialiasing
  const w = Math.ceil(b.x1) - ox + 1, h = Math.ceil(b.y1) - oy + 1;
  if (w < 1 || h < 1 || w > MAX_SIDE || h > MAX_SIDE) return g;
  const key = `bake_${counter++}`;
  g.commandBuffer.unshift(C.TRANSLATE, -ox, -oy); // shift the picture so its top-left corner lands on the texture's 0,0
  g.generateTexture(key, w, h);
  const img = scene.add.image(ox, oy, key).setOrigin(0, 0).setDepth(g.depth).setAlpha(g.alpha).setBlendMode(g.blendMode as number).setVisible(g.visible);
  g.destroy();
  return img;
}
