// Edits a draft note's cover: a one-bit scene, an uploaded or Unsplash image with optional dither, or none.
/* eslint-disable @next/next/no-img-element -- Unsplash hotlinks must be used as returned, and scene tiles are exact-size pixel art. */
'use client';
import { useState } from 'react';
import {
  DITHER_RANGE,
  SCENE_HEIGHT,
  SCENE_WIDTH,
  ditherDefaults,
  sceneArtwork,
  sceneFor,
  sceneImage,
} from '@/lib/artwork';
import { draftSuggestedScene, type ResearchDraft } from '@/lib/admin/form';
import type { Cover, Dither, ImageCover } from '@/lib/content-schema';
import type { ImageCrop } from '@/lib/image-crop';
import { coverUploadSchema, responseMessage } from '@/lib/admin/client-response';
import { Field } from './fields';
import { ImageCropDialog } from './ImageCropDialog';
import styles from './admin.module.css';
type UnsplashPhoto = {
  id: string;
  description: string;
  imageUrl: string;
  thumbnailUrl: string;
  photoUrl: string;
  downloadLocation: string;
  photographer: string;
  photographerUrl: string;
};

function describeCover(cover: Cover | undefined) {
  if (!cover) return 'No cover. Cards show the note number on a plain panel.';
  if (cover.type === 'scene') return `${sceneFor(cover.scene)?.label ?? 'Scene'} scene.`;
  const source = cover.unsplash
    ? `Unsplash photo by ${cover.unsplash.photographer}`
    : 'Uploaded image';
  return `${source}, one-bit dither ${cover.dither?.enabled ? 'on' : 'off'}.`;
}

export function ArtworkEditor({
  draft,
  setDraft,
  issues,
  onBusy,
  onCoverChosen,
  number,
}: {
  /** The note's automatic number, used when no category keyword suggests a scene. */
  number: number;
  draft: ResearchDraft;
  setDraft: React.Dispatch<React.SetStateAction<ResearchDraft>>;
  issues: Map<string, string[]>;
  onBusy: (busy: boolean) => void;
  onCoverChosen: () => void;
}) {
  const selected = draft.cover;
  const [unsplashOpen, setUnsplashOpen] = useState(false);
  const [imageError, setImageError] = useState<string>();
  const [cropFile, setCropFile] = useState<File>();
  const [initialCrop, setInitialCrop] = useState<ImageCrop>();
  const [photos, setPhotos] = useState<UnsplashPhoto[]>([]);
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const suggestion = draftSuggestedScene(draft, number);
  const image = selected?.type === 'image' ? selected : undefined;
  const dither: Dither = image?.dither ?? ditherDefaults;

  function choose(cover: Cover | undefined) {
    onCoverChosen();
    setDraft((current) => ({ ...current, cover }));
  }
  // A new image keeps the dither settings of the image it replaces.
  const imageCover = (patch: Omit<ImageCover, 'type' | 'dither'>): ImageCover => ({
    type: 'image',
    ...patch,
    ...(image?.dither ? { dither: image.dither } : {}),
  });
  function setDither(patch: Partial<Dither>) {
    onCoverChosen();
    setDraft((current) =>
      current.cover?.type === 'image'
        ? {
            ...current,
            cover: {
              ...current.cover,
              dither: { ...ditherDefaults, ...current.cover.dither, ...patch },
            },
          }
        : current,
    );
  }
  function importFile(file?: File) {
    if (!file) return;
    setImageError(undefined);
    if (!/\.(jpe?g|png|webp)$/i.test(file.name) || file.size > 10 * 1024 * 1024) {
      setImageError('Choose a JPEG, PNG or WebP image up to 10 MB.');
      return;
    }
    setInitialCrop(undefined);
    setCropFile(file);
  }
  async function searchPhotos() {
    setPhotoError(undefined);
    setPhotoBusy(true);
    try {
      const response = await fetch(
        `/admin/api/unsplash/?query=${encodeURIComponent(photoQuery.trim())}`,
      );
      const payload = (await response.json()) as {
        results?: UnsplashPhoto[];
        message?: string;
      };
      if (!response.ok) throw new Error(payload.message ?? 'Could not search Unsplash.');
      setPhotos(payload.results ?? []);
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Could not search Unsplash.');
    } finally {
      setPhotoBusy(false);
    }
  }
  async function choosePhoto(photo: UnsplashPhoto) {
    setPhotoError(undefined);
    setPhotoBusy(true);
    try {
      // Unsplash requires the download event to be recorded when a photo is used.
      const response = await fetch('/admin/api/unsplash/', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'X-Portfolio-Admin': '1' },
        body: JSON.stringify({ downloadLocation: photo.downloadLocation }),
      });
      const payload = (await response.json()) as { message?: string };
      if (!response.ok) throw new Error(payload.message ?? 'Could not select photo.');
      choose(
        imageCover({
          unsplash: {
            imageUrl: photo.imageUrl,
            photoUrl: photo.photoUrl,
            photographer: photo.photographer,
            photographerUrl: photo.photographerUrl,
          },
        }),
      );
    } catch (cause) {
      setPhotoError(cause instanceof Error ? cause.message : 'Could not select photo.');
    } finally {
      setPhotoBusy(false);
    }
  }
  async function recrop() {
    setImageError(undefined);
    onBusy(true);
    try {
      const response = await fetch(`/admin/api/images/${image?.imageId}/?original=1`);
      if (!response.ok) throw new Error('Original image is missing. Import it again.');
      setInitialCrop(image?.crop);
      setCropFile(new File([await response.blob()], 'cover.webp', { type: 'image/webp' }));
    } catch (e) {
      setImageError(e instanceof Error ? e.message : 'Could not open image.');
    } finally {
      onBusy(false);
    }
  }
  async function applyCrop(
    crop: ImageCrop,
    aspect: number,
    processed: import('@/lib/image-process').ProcessedImage,
  ) {
    onBusy(true);
    try {
      const body = new FormData();
      body.set('file', cropFile!);
      body.set('crop', JSON.stringify(crop));
      body.set('aspect', String(aspect));
      body.set('original', new File([processed.original], 'original.webp', { type: 'image/webp' }));
      body.set(
        'processed',
        new File([processed.cropped], 'processed.webp', { type: 'image/webp' }),
      );
      body.set('processedWidth', String(processed.width));
      body.set('processedHeight', String(processed.height));
      const response = await fetch('/admin/api/images/', {
        method: 'POST',
        headers: { 'X-Portfolio-Admin': '1' },
        body,
      });
      const responseBody: unknown = await response.json();
      if (!response.ok) throw new Error(responseMessage(responseBody, 'Could not import image.'));
      const result = coverUploadSchema.safeParse(responseBody);
      if (!result.success)
        throw new Error('The admin returned an invalid image response. Try again.');
      choose(imageCover({ imageId: result.data.id, crop: result.data.crop }));
      setCropFile(undefined);
    } finally {
      onBusy(false);
    }
  }
  const scenePressed = (id: string) => selected?.type === 'scene' && selected.scene === id;
  return (
    <fieldset className={styles.fieldset} id="editor-cover">
      <legend className={styles.legend}>Cover</legend>
      <p className={styles.intro}>
        Pick a one-bit scene, or use your own image or an Unsplash photo.
      </p>
      <div className={styles.reSceneGrid} role="group" aria-label="Scene choices">
        {sceneArtwork.map((scene) => (
          <button
            type="button"
            className={styles.reSceneTile}
            key={scene.id}
            title={scene.label}
            aria-label={`Choose ${scene.label} scene`}
            aria-describedby={scene.id === suggestion.id ? 'cover-suggestion' : undefined}
            aria-pressed={scenePressed(scene.id)}
            onClick={() => choose({ type: 'scene', scene: scene.id })}
          >
            {/* A bare bitmap at 1x (not SceneArt), so the card preview stays the aside's only
                .research-art; each tile shows the centre of the scene, as on the board. */}
            <img src={sceneImage(scene.id)} width={SCENE_WIDTH} height={SCENE_HEIGHT} alt="" />
            {scene.id === suggestion.id && (
              <span className={styles.reSuggestedDot} aria-hidden="true" />
            )}
          </button>
        ))}
      </div>
      <p className={styles.hint} id="cover-suggestion">
        <span className={styles.reDotKey} aria-hidden="true" />
        {draft.category.trim()
          ? `Suggested for ${draft.category.trim()}: ${suggestion.label}`
          : `Suggested for this note number: ${suggestion.label}`}
      </p>
      <div className={styles.actions}>
        {/* A label styled as the button opens the visually hidden file picker. */}
        <label className={`${styles.secondary} ${styles.reFileButton}`}>
          Upload an image
          <input
            className={styles.srOnly}
            type="file"
            accept="image/jpeg,image/png,image/webp"
            aria-describedby="cover-upload-hint"
            onChange={(e) => {
              importFile(e.target.files?.[0]);
              e.target.value = '';
            }}
          />
        </label>
        <button
          type="button"
          className={styles.secondary}
          aria-expanded={unsplashOpen}
          aria-controls="cover-unsplash"
          onClick={() => setUnsplashOpen(!unsplashOpen)}
        >
          Search Unsplash
        </button>
        <button
          type="button"
          className={styles.reTextAction}
          aria-pressed={!selected}
          onClick={() => choose(undefined)}
        >
          {selected ? 'Use no cover' : 'No cover'}
        </button>
      </div>
      <p className={styles.hint} id="cover-upload-hint">
        JPEG, PNG or WebP · up to 10 MB. Choose a crop before applying.
      </p>
      {imageError && (
        <p className={styles.reAlert} role="alert">
          {imageError}
        </p>
      )}
      <div id="cover-unsplash" className={styles.reSubPanel} hidden={!unsplashOpen}>
        <div className={styles.unsplashSearch} role="search">
          <label className={styles.field}>
            <span className={styles.label}>Search Unsplash photos</span>
            <input
              className={styles.input}
              type="search"
              value={photoQuery}
              maxLength={100}
              required
              placeholder="Try architecture, markets or nature"
              onChange={(event) => setPhotoQuery(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') {
                  event.preventDefault();
                  void searchPhotos();
                }
              }}
            />
          </label>
          <button
            className={styles.secondary}
            type="button"
            disabled={photoBusy || !photoQuery.trim()}
            onClick={() => void searchPhotos()}
          >
            {photoBusy ? 'Searching…' : 'Search'}
          </button>
        </div>
        <p className={styles.hint}>
          Results are served directly from Unsplash. Selecting a photo records the required download
          event and keeps photographer credit on the public note.
        </p>
        {photoError && (
          <p className={styles.reAlert} role="alert">
            {photoError}
          </p>
        )}
        <div className={styles.unsplashGrid} aria-live="polite">
          {photos.map((photo) => (
            <button
              key={photo.id}
              type="button"
              className={styles.unsplashChoice}
              disabled={photoBusy}
              onClick={() => void choosePhoto(photo)}
            >
              <img src={photo.thumbnailUrl} alt="" />
              <span>{photo.description}</span>
              <small>Photo by {photo.photographer}</small>
            </button>
          ))}
        </div>
        {photos.length === 0 && !photoBusy && !photoError && (
          <p className={styles.hint}>Search to browse landscape photos.</p>
        )}
        <p className={styles.hint}>
          Photos by their respective photographers on{' '}
          <a href="https://unsplash.com/" target="_blank" rel="noreferrer">
            Unsplash
          </a>
          .
        </p>
      </div>
      {image && (
        <div className={styles.reSubPanel} role="group" aria-labelledby="cover-image-heading">
          <p className={styles.label} id="cover-image-heading">
            Image cover
          </p>
          <p className={styles.hint}>
            {image.unsplash ? (
              <>
                Unsplash photo by{' '}
                <a href={image.unsplash.photographerUrl} target="_blank" rel="noreferrer">
                  {image.unsplash.photographer}
                </a>
              </>
            ) : (
              'Uploaded image'
            )}
          </p>
          {image.imageId && (
            <button type="button" className={styles.reTextAction} onClick={() => void recrop()}>
              Adjust image crop
            </button>
          )}
          <fieldset className={styles.ditherControls}>
            <legend className={styles.label}>One-bit dither</legend>
            <label className={styles.check}>
              <input
                type="checkbox"
                checked={dither.enabled}
                onChange={(e) => setDither({ enabled: e.target.checked })}
              />
              <span>
                Show this image in ink and paper
                <small>
                  Renders the image as one-bit dots, like the scenes. Visitors without JavaScript
                  see the plain image.
                </small>
              </span>
            </label>
            {(['brightness', 'contrast'] as const).map((level) => (
              <Field
                key={level}
                field={`cover.dither.${level}`}
                label={level === 'brightness' ? 'Brightness' : 'Contrast'}
                issues={issues}
              >
                {(props) => (
                  <div className={styles.ditherLevel}>
                    <input
                      {...props}
                      type="range"
                      min={DITHER_RANGE.min}
                      max={DITHER_RANGE.max}
                      step={DITHER_RANGE.step}
                      disabled={!dither.enabled}
                      value={dither[level]}
                      aria-valuetext={`${dither[level] > 0 ? '+' : ''}${dither[level]}`}
                      onChange={(e) => setDither({ [level]: Number(e.target.value) })}
                    />
                    <output aria-hidden="true">
                      {dither[level] > 0 ? '+' : ''}
                      {dither[level]}
                    </output>
                  </div>
                )}
              </Field>
            ))}
            <button
              type="button"
              className={styles.reTextAction}
              disabled={!dither.enabled || (!dither.brightness && !dither.contrast)}
              onClick={() => setDither({ brightness: 0, contrast: 0 })}
            >
              Reset levels
            </button>
          </fieldset>
        </div>
      )}
      <p className={styles.hint}>
        Images can use the one-bit dither in ink and paper. The card preview shows the result before
        you save.
      </p>
      <p className={styles.hint} aria-live="polite">
        Selected: {describeCover(selected)} Save the note to keep it.
      </p>
      {cropFile && (
        <ImageCropDialog
          file={cropFile}
          initialCrop={initialCrop}
          onCancel={() => setCropFile(undefined)}
          onApply={applyCrop}
        />
      )}
    </fieldset>
  );
}
