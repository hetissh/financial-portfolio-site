// Edits a draft note's cover: a one-bit scene, an uploaded or Unsplash image with optional dither, or none.
/* eslint-disable @next/next/no-img-element -- Unsplash requires using its returned hotlink URLs directly. */
'use client';
import { noteNumber } from '@/lib/research-order';
import { useState } from 'react';
import { DITHER_RANGE, ditherDefaults, sceneArtwork, sceneFor } from '@/lib/artwork';
import { draftSuggestedScene, type ResearchDraft } from '@/lib/admin/form';
import type { Cover, Dither, ImageCover } from '@/lib/content-schema';
import type { ImageCrop } from '@/lib/image-crop';
import { coverUploadSchema, responseMessage } from '@/lib/admin/client-response';
import { ResearchArt } from '@/components/ResearchArt';
import { SceneArt } from '@/components/SceneArt';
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
type Picker = 'scene' | 'image' | 'unsplash';
const pickerLabels: Record<Picker, string> = {
  scene: 'One-bit scenes',
  image: 'Upload image',
  unsplash: 'Unsplash',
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
  followsSuggestion = false,
}: {
  number: number;
  /** A new note whose author has not picked artwork re-suggests its scene as the number changes. */
  followsSuggestion?: boolean;
  draft: ResearchDraft;
  setDraft: React.Dispatch<React.SetStateAction<ResearchDraft>>;
  issues: Map<string, string[]>;
  onBusy: (busy: boolean) => void;
  onCoverChosen: () => void;
}) {
  const selected = draft.cover;
  const [picker, setPicker] = useState<Picker>(
    selected?.type === 'image' ? (selected.unsplash ? 'unsplash' : 'image') : 'scene',
  );
  const [imageError, setImageError] = useState<string>();
  const [cropFile, setCropFile] = useState<File>();
  const [initialCrop, setInitialCrop] = useState<ImageCrop>();
  const [photos, setPhotos] = useState<UnsplashPhoto[]>([]);
  const [photoQuery, setPhotoQuery] = useState('');
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState<string>();
  const displayNumber = noteNumber(
    { noteNumber: draft.noteNumber.trim() ? Number(draft.noteNumber) : undefined },
    number,
  );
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
  return (
    <fieldset className={styles.fieldset} id="editor-cover">
      <legend className={styles.legend}>Cover artwork</legend>
      <p className={styles.intro}>
        Choose a one-bit scene, or use your own image or an Unsplash photo. Images can take the same
        ink-on-paper look with the dither. The preview updates as you choose.
      </p>
      <div className={styles.artworkCustomize} id="artwork-customize">
        <div className={styles.artworkPreview}>
          <span className={styles.label}>Selected artwork</span>
          <ResearchArt cover={selected} privatePreview number={displayNumber} />
          {selected && (
            <button type="button" className={styles.sheetAction} onClick={() => choose(undefined)}>
              Remove cover
            </button>
          )}
        </div>
        <div>
          <Field
            field="noteNumber"
            label="Note number"
            optional
            hint="Leave blank to number this note automatically from its position in the notebook."
            issues={issues}
          >
            {(props) => (
              <input
                {...props}
                className={styles.input}
                type="number"
                min={1}
                max={9999}
                step={1}
                inputMode="numeric"
                placeholder={`Automatic (${String(number).padStart(2, '0')})`}
                value={draft.noteNumber}
                onChange={(e) => {
                  const value = e.target.value;
                  setDraft((current) => {
                    const next = { ...current, noteNumber: value };
                    if (!followsSuggestion) return next;
                    const scene = draftSuggestedScene(next, number).id;
                    return { ...next, cover: { type: 'scene', scene } };
                  });
                }}
              />
            )}
          </Field>
          {image ? (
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
                className={styles.sheetAction}
                disabled={!dither.enabled || (!dither.brightness && !dither.contrast)}
                onClick={() => setDither({ brightness: 0, contrast: 0 })}
              >
                Reset levels
              </button>
            </fieldset>
          ) : (
            <p className={styles.hint}>
              Scenes use the site’s ink and paper colours. Upload an image or choose an Unsplash
              photo to set a one-bit dither.
            </p>
          )}
        </div>
      </div>
      <div className={styles.artworkTabs} role="group" aria-label="Artwork sources">
        {(Object.keys(pickerLabels) as Picker[]).map((p) => (
          <button type="button" key={p} aria-pressed={picker === p} onClick={() => setPicker(p)}>
            {pickerLabels[p]}
          </button>
        ))}
      </div>
      {picker === 'scene' && (
        <div className={styles.artworkGrid} role="group" aria-label="Scene choices">
          {sceneArtwork.map((scene) => (
            <button
              type="button"
              className={styles.artworkChoice}
              key={scene.id}
              aria-label={`Choose ${scene.label} scene`}
              aria-pressed={selected?.type === 'scene' && selected.scene === scene.id}
              onClick={() => choose({ type: 'scene', scene: scene.id })}
            >
              <SceneArt scene={scene.id} />
              <span>{scene.label}</span>
              {scene.id === suggestion.id && (
                <small>
                  {draft.category.trim()
                    ? `Suggested for ${draft.category.trim()}`
                    : 'Suggested for this note number'}
                </small>
              )}
            </button>
          ))}
        </div>
      )}
      {picker === 'image' && (
        <div className={styles.imageImport}>
          <label className={styles.group}>
            <span className={styles.label}>Choose an image</span>
            <input
              className={styles.input}
              aria-label="Import cover image"
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => {
                importFile(e.target.files?.[0]);
                e.target.value = '';
              }}
            />
          </label>
          <p className={styles.hint}>
            JPEG, PNG or WebP · up to 10 MB. Choose a crop before applying.
          </p>
          {image?.imageId && (
            <button type="button" className={styles.addButton} onClick={() => void recrop()}>
              Adjust image crop
            </button>
          )}
          {imageError && (
            <p className={styles.error} role="alert">
              {imageError}
            </p>
          )}
        </div>
      )}
      {picker === 'unsplash' && (
        <div className={styles.imageImport}>
          <div className={styles.unsplashSearch} role="search">
            <label className={styles.group}>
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
              className={styles.addButton}
              type="button"
              disabled={photoBusy || !photoQuery.trim()}
              onClick={() => void searchPhotos()}
            >
              {photoBusy ? 'Searching…' : 'Search'}
            </button>
          </div>
          <p className={styles.hint}>
            Results are served directly from Unsplash. Selecting a photo records the required
            download event and keeps photographer credit on the public note.
          </p>
          {photoError && (
            <p className={styles.error} role="alert">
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
      )}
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
