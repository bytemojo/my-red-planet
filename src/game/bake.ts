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

export interface Box { x0: number; y0: number; x1: number; y1: number }
/** One box per drawing command of a Graphics object, read from its command buffer. null = empty or unsafe to bake (transforms, gradients, save/restore). */
export function commandBoxes(buf: number[]): Box[] | null {
  const boxes: Box[] = []; let lw = 1;
  const add = (x0: number, y0: number, x1: number, y1: number, pad = 0) => boxes.push({ x0: Math.min(x0, x1) - pad, y0: Math.min(y0, y1) - pad, x1: Math.max(x0, x1) + pad, y1: Math.max(y0, y1) + pad });
  for (let i = 0; i < buf.length; i++) {
    switch (buf[i]) {
      case C.ARC: add(buf[i + 1], buf[i + 2], buf[i + 1], buf[i + 2], buf[i + 3] + lw); i += 7; break;
      case C.LINE_STYLE: lw = buf[i + 1]; i += 3; break;
      case C.FILL_STYLE: i += 2; break;
      case C.BEGIN_PATH: case C.CLOSE_PATH: case C.FILL_PATH: case C.STROKE_PATH: break;
      case C.FILL_RECT: add(buf[i + 1], buf[i + 2], buf[i + 1] + buf[i + 3], buf[i + 2] + buf[i + 4]); i += 4; break;
      case C.LINE_TO: case C.MOVE_TO: add(buf[i + 1], buf[i + 2], buf[i + 1], buf[i + 2], lw); i += 2; break;
      case C.FILL_TRIANGLE: case C.STROKE_TRIANGLE:
        add(buf[i + 1], buf[i + 2], buf[i + 1], buf[i + 2], lw); add(buf[i + 3], buf[i + 4], buf[i + 3], buf[i + 4], lw); add(buf[i + 5], buf[i + 6], buf[i + 5], buf[i + 6], lw); i += 6; break;
      default: return null;
    }
  }
  return boxes.length ? boxes : null;
}
const unionOf = (boxes: Box[]): Box => boxes.reduce((u, b) => ({ x0: Math.min(u.x0, b.x0), y0: Math.min(u.y0, b.y0), x1: Math.max(u.x1, b.x1), y1: Math.max(u.y1, b.y1) }), { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity });
/** Bounding box of everything a Graphics object draws, read from its command buffer. null = empty or unsafe to bake. */
export function graphicsBounds(buf: number[]): Box | null { const b = commandBoxes(buf); return b ? unionOf(b) : null; }

/** Split a bounding box into blocks of at most `maxSide` x `maxSide` px (integer origins), only the blocks that actually hold a drawing command. Pure. */
export function tileBlocks(bounds: Box, boxes: Box[], maxSide = 1024): { x: number; y: number; w: number; h: number }[] {
  const ox = Math.floor(bounds.x0) - 1, oy = Math.floor(bounds.y0) - 1, ex = Math.ceil(bounds.x1) + 1, ey = Math.ceil(bounds.y1) + 1, out: { x: number; y: number; w: number; h: number }[] = [];
  for (let by = oy; by < ey; by += maxSide) for (let bx = ox; bx < ex; bx += maxSide) {
    const w = Math.min(maxSide, ex - bx), h = Math.min(maxSide, ey - by);
    if (boxes.some(b => b.x1 >= bx - 1 && b.x0 <= bx + w + 1 && b.y1 >= by - 1 && b.y0 <= by + h + 1)) out.push({ x: bx, y: by, w, h });
  }
  return out;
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

/**
 * Like bakeStatic, for drawings wider or taller than one texture may be (the map is 3584 x 2560 px): it bakes the finished Graphics object into a grid of
 * textures of at most `maxSide` px, skipping blocks with nothing in them, and returns every Image. Small drawings take the normal single-texture path.
 * Returns [g] untouched when baking is not safe (empty, transformed).
 */
export function bakeStaticTiled(scene: Phaser.Scene, g: Phaser.GameObjects.Graphics, maxSide = 1024, overlap = 0): (Phaser.GameObjects.Graphics | Phaser.GameObjects.Image)[] {
  const boxes = commandBoxes(g.commandBuffer);
  if (!boxes || g.x !== 0 || g.y !== 0 || g.rotation !== 0 || g.scaleX !== 1 || g.scaleY !== 1) return [g];
  const b = unionOf(boxes);
  if (Math.ceil(b.x1) - Math.floor(b.x0) + 2 <= MAX_SIDE && Math.ceil(b.y1) - Math.floor(b.y0) + 2 <= MAX_SIDE) return [bakeStatic(scene, g)];
  const images: Phaser.GameObjects.Image[] = [];
  for (const blk of tileBlocks(b, boxes, maxSide)) {
    const key = `bake_${counter++}`;
    g.commandBuffer.unshift(C.TRANSLATE, -blk.x, -blk.y); // this block's top-left corner lands on the texture's 0,0 (everything outside the texture is simply clipped)
    g.generateTexture(key, blk.w + overlap, blk.h + overlap); // `overlap` px of the neighbour's picture on the right and bottom: at fractional zoom a hairline of background shows between blocks otherwise (opaque art only: translucent art would double up in the strip)
    g.commandBuffer.splice(0, 3);
    images.push(scene.add.image(blk.x, blk.y, key).setOrigin(0, 0).setDepth(g.depth).setAlpha(g.alpha).setBlendMode(g.blendMode as number).setVisible(g.visible));
  }
  g.destroy();
  return images;
}
