// Paints an image cover as a one-bit dither on a canvas, keeping the plain image as the fallback.
/* eslint-disable @next/next/no-img-element -- Covers are pre-sized uploads or Unsplash hotlinks. */
'use client';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import { ditherGrids, type ArtSurface } from '@/lib/artwork';
import { ditherLevels, paintBits, sampleLuminance } from '@/lib/dither';
import { createDitherCache } from '@/lib/dither-cache';

// One cache per page session; it tells every instance when its grid is ready.
const sampled = createDitherCache<Float32Array>(24);
// Sources wider than this are reduced by the browser first; uploads and Unsplash URLs are smaller.
const MAX_SOURCE_EDGE = 2400;

function readLevels(image: HTMLImageElement, surface: ArtSurface) {
  const grid = ditherGrids[surface];
  const scale = Math.min(1, MAX_SOURCE_EDGE / Math.max(image.naturalWidth, image.naturalHeight));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
  canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
  const context = canvas.getContext('2d', { willReadFrequently: true });
  if (!context) return;
  context.drawImage(image, 0, 0, canvas.width, canvas.height);
  // Throws a SecurityError when a cross-origin image arrived without CORS headers.
  const pixels = context.getImageData(0, 0, canvas.width, canvas.height);
  canvas.width = canvas.height = 0;
  return sampleLuminance(pixels, grid);
}

/**
 * The server-rendered <img> stays visible without JavaScript or if the pixels cannot be read
 * (for example a cross-origin image without CORS). Once the dither is painted, the canvas
 * covers it in the same fixed box, so nothing shifts.
 */
export function DitheredImage({
  src,
  surface,
  brightness,
  contrast,
  eager = false,
}: {
  src: string;
  surface: ArtSurface;
  brightness: number;
  contrast: number;
  eager?: boolean;
}) {
  const key = `${surface}|${src}`;
  const imageRef = useRef<HTMLImageElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  // The server snapshot is empty, so hydration matches the HTML before the canvas is painted.
  const levels = useSyncExternalStore(
    sampled.subscribe,
    () => sampled.get(key),
    () => undefined,
  );
  const [painted, setPainted] = useState<Float32Array>();
  const grid = ditherGrids[surface];

  // Declared first so the key counts as in use before any sampling can evict it.
  useEffect(() => sampled.retain(key), [key]);

  useEffect(() => {
    if (sampled.has(key)) return;
    const image = imageRef.current;
    if (!image) return;
    let active = true;
    const read = () => {
      if (!active || !image.naturalWidth) return;
      try {
        const result = readLevels(image, surface);
        if (result) sampled.remember(key, result);
      } catch {
        // Keep the plain image: an unreadable source is not worth an error on a public page.
      }
    };
    // A server-rendered image may finish loading before hydration attaches the listener.
    if (image.complete) read();
    else image.addEventListener('load', read, { once: true });
    return () => {
      active = false;
      image.removeEventListener('load', read);
    };
  }, [key, surface]);

  useEffect(() => {
    const canvas = canvasRef.current;
    const context = canvas?.getContext('2d');
    if (!levels || !context) return;
    const bits = ditherLevels(levels, grid, { brightness, contrast });
    const pixels = context.createImageData(grid.width, grid.height);
    paintBits(bits, pixels.data);
    context.putImageData(pixels, 0, 0);
    setPainted(levels);
  }, [levels, grid, brightness, contrast]);

  return (
    <>
      <canvas
        ref={canvasRef}
        className="cover-dither"
        width={grid.width}
        height={grid.height}
        data-ready={levels && painted === levels ? '' : undefined}
        aria-hidden="true"
      />
      <img
        ref={imageRef}
        className="cover-image"
        crossOrigin="anonymous"
        src={src}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
    </>
  );
}
