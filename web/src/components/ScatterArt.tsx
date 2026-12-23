// The 404 archway: one-bit pixels that scatter from the pointer and settle back.
'use client';
/* eslint-disable @next/next/no-img-element -- The fallback is a 6 KB bitmap at its native size. */

import { useEffect, useRef } from 'react';
import { motionPaused, reducedMotion } from '@/lib/motion';

const SOURCE = '/images/working-papers/off-the-page.png';
const WIDTH = 240;
const HEIGHT = 186;
const REACH = 26;
const PAPER = [247, 248, 251];
const INK = [15, 23, 48];
/** Edge blocks are 8 px squares; ones near the border drop out by a fixed hash, never at random. */
const BLOCK = 8;
const FADE = 4;

type Dot = { homeX: number; homeY: number; x: number; y: number; vx: number; vy: number };

export function keepsPixel(x: number, y: number) {
  const column = Math.floor(x / BLOCK);
  const row = Math.floor(y / BLOCK);
  const inset = Math.min(
    column,
    row,
    Math.ceil(WIDTH / BLOCK) - 1 - column,
    Math.ceil(HEIGHT / BLOCK) - 1 - row,
  );
  if (inset >= FADE) return true;
  const hash = (((column * 73856093) ^ (row * 19349663)) >>> 0) % 1000;
  return hash / 1000 < ((inset + 0.5) / FADE) * 0.95;
}

export function ScatterArt({ description }: { description: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const image = useRef<HTMLImageElement>(null);

  useEffect(() => {
    const element = canvas.current;
    const source = image.current;
    const context = element?.getContext('2d', { willReadFrequently: true });
    if (!element || !source || !context) return;
    let dots: Dot[] = [];
    let pixels: ImageData;
    let paper: boolean[] = [];
    let pointer: { x: number; y: number } | null = null;
    let frame = 0;
    let stopped = false;

    const draw = () => {
      paper.forEach((lit, index) => pixels.data.set([...(lit ? PAPER : INK), 255], index * 4));
      for (const dot of dots) {
        const x = Math.round(dot.x);
        const y = Math.round(dot.y);
        if (x >= 0 && y >= 0 && x < WIDTH && y < HEIGHT) pixels.data.set(INK, (y * WIDTH + x) * 4);
      }
      context.putImageData(pixels, 0, 0);
    };
    const step = () => {
      frame = 0;
      let moving = false;
      for (const dot of dots) {
        if (pointer) {
          const dx = dot.x - pointer.x;
          const dy = dot.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          if (distance < REACH) {
            const force = ((1 - distance / REACH) * 2.4) / (distance + 0.01);
            dot.vx += dx * force;
            dot.vy += dy * force;
          }
        }
        dot.vx = (dot.vx + (dot.homeX - dot.x) * 0.06) * 0.82;
        dot.vy = (dot.vy + (dot.homeY - dot.y) * 0.06) * 0.82;
        dot.x += dot.vx;
        dot.y += dot.vy;
        moving ||=
          Math.abs(dot.vx) + Math.abs(dot.vy) > 0.06 ||
          Math.abs(dot.x - dot.homeX) + Math.abs(dot.y - dot.homeY) > 0.6;
      }
      if (!moving && !pointer)
        for (const dot of dots) Object.assign(dot, { x: dot.homeX, y: dot.homeY });
      draw();
      if (moving || pointer) frame = requestAnimationFrame(step);
    };
    const wake = () => {
      if (!frame && dots.length) frame = requestAnimationFrame(step);
    };
    const move = (event: PointerEvent) => {
      if (reducedMotion() || motionPaused()) return;
      const box = element.getBoundingClientRect();
      pointer = {
        x: ((event.clientX - box.left) / box.width) * WIDTH,
        y: ((event.clientY - box.top) / box.height) * HEIGHT,
      };
      wake();
    };
    const leave = () => {
      pointer = null;
      wake();
    };

    // The bitmap is read from the plain image, so the art needs no second copy in the script.
    source.decode().then(
      () => {
        if (stopped) return;
        context.drawImage(source, 0, 0, WIDTH, HEIGHT);
        pixels = context.getImageData(0, 0, WIDTH, HEIGHT);
        dots = [];
        paper = [];
        for (let y = 0; y < HEIGHT; y++)
          for (let x = 0; x < WIDTH; x++) {
            const kept = keepsPixel(x, y);
            paper.push(kept);
            if (kept && pixels.data[(y * WIDTH + x) * 4] < 128)
              dots.push({ homeX: x, homeY: y, x, y, vx: 0, vy: 0 });
          }
        draw();
        element.dataset.ready = '';
      },
      () => {
        // The image could not be decoded; its alt text still describes the page's art.
      },
    );
    element.addEventListener('pointermove', move);
    element.addEventListener('pointerleave', leave);
    element.addEventListener('pointercancel', leave);
    element.addEventListener('pointerup', (event) => event.pointerType !== 'mouse' && leave());
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      element.removeEventListener('pointermove', move);
      element.removeEventListener('pointerleave', leave);
      element.removeEventListener('pointercancel', leave);
    };
  }, []);

  return (
    <div className="scatter-art">
      <img ref={image} src={SOURCE} width={WIDTH} height={HEIGHT} alt={description} />
      <canvas ref={canvas} width={WIDTH} height={HEIGHT} aria-hidden="true" />
    </div>
  );
}
