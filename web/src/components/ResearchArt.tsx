// Selects a note's cover art: a one-bit scene, an image cover, the note banner or the number tile.
/* eslint-disable @next/next/no-img-element -- Covers are pre-sized uploads or Unsplash hotlinks. */
import type { Cover, ImageCover } from '@/lib/content-schema';
import { noteBanner, sceneBanner, type ArtSurface } from '@/lib/artwork';
import { visitorAssetUrl } from '@/lib/cloud/assets';
import { runtimeSetting } from '@/lib/runtime-env';
import { DitheredImage } from './DitheredImage';
import { SceneArt } from './SceneArt';

/** Where an image cover is served from in the private preview, the Worker, the admin or the export. */
export function coverImageUrl(cover: ImageCover, privatePreview = false) {
  if (cover.unsplash) return cover.unsplash.imageUrl;
  if (privatePreview) return `/admin/api/images/${cover.imageId}/`;
  if (runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare')
    return visitorAssetUrl(`/images/covers/${cover.imageId}.webp`);
  if (runtimeSetting('PORTFOLIO_ADMIN') === '1') return `/media/images/${cover.imageId}/`;
  return `/images/covers/${cover.imageId}.webp`;
}

/**
 * `surface="card"` is the 16:10 art in cards, the next-note thumbnail and admin previews.
 * `surface="band"` is the note page band: a wide drawing of the card's own scene, the image cover,
 * or the shared banner when the note has no cover. All art is decorative (aria-hidden).
 */
export function ResearchArt({
  cover,
  number = '01',
  surface = 'card',
  privatePreview = false,
}: {
  cover?: Cover;
  number?: string;
  surface?: ArtSurface;
  privatePreview?: boolean;
}) {
  if (cover?.type === 'image')
    return (
      <ImageArt cover={cover} number={number} surface={surface} privatePreview={privatePreview} />
    );
  if (surface === 'band')
    return (
      <div
        className="research-art art-band art-banner"
        aria-hidden="true"
        data-note-number={number}
        data-cover-type={cover?.type ?? 'none'}
        data-cover-scene={cover?.scene}
      >
        <img
          src={cover ? sceneBanner(cover.scene) : noteBanner.src}
          width={noteBanner.width}
          height={noteBanner.height}
          alt=""
        />
      </div>
    );
  if (cover?.type === 'scene') return <SceneArt scene={cover.scene} number={number} />;
  return (
    <div className="research-art art-fallback" aria-hidden="true" data-note-number={number}>
      <span className="art-number">{number}</span>
      <span className="art-empty">No cover image</span>
    </div>
  );
}

function ImageArt({
  cover,
  number,
  surface,
  privatePreview,
}: {
  cover: ImageCover;
  number: string;
  surface: ArtSurface;
  privatePreview: boolean;
}) {
  const src = coverImageUrl(cover, privatePreview);
  const dither = cover.dither?.enabled ? cover.dither : undefined;
  // The band sits above the fold on note pages, so it should not wait for lazy loading.
  const eager = surface === 'band';
  return (
    <div
      className={[
        'research-art art-image',
        surface === 'band' && 'art-band',
        dither && 'art-dithered',
      ]
        .filter(Boolean)
        .join(' ')}
      aria-hidden="true"
      data-note-number={number}
      data-cover-type="image"
      data-cover-image={cover.imageId}
      data-dither={dither ? 'on' : 'off'}
    >
      {dither ? (
        <DitheredImage
          src={src}
          surface={surface}
          brightness={dither.brightness}
          contrast={dither.contrast}
          eager={eager}
        />
      ) : (
        // Anonymous CORS matches the dithered request, so a cached copy is reusable by the canvas.
        <img
          className="cover-image"
          crossOrigin="anonymous"
          src={src}
          alt=""
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
        />
      )}
    </div>
  );
}
