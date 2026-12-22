// Renders one of the one-bit scene bitmaps, integer-scaled and centred on paper.
/* eslint-disable @next/next/no-img-element -- 3 KB pixel art needs exact sizes, not optimisation. */
import { SCENE_HEIGHT, SCENE_WIDTH, sceneImage, type SceneId } from '@/lib/artwork';

/**
 * Decorative: the card's category, number and title carry the meaning, and the design keeps
 * text off the art. CSS shows the bitmap at 2x in cards and 1x in small boxes.
 */
export function SceneArt({
  scene,
  number,
  eager = false,
}: {
  scene: SceneId;
  number?: string;
  eager?: boolean;
}) {
  return (
    <div
      className="research-art art-scene"
      aria-hidden="true"
      data-note-number={number}
      data-cover-type="scene"
      data-cover-scene={scene}
    >
      <img
        src={sceneImage(scene)}
        width={SCENE_WIDTH}
        height={SCENE_HEIGHT}
        alt=""
        loading={eager ? 'eager' : 'lazy'}
        decoding="async"
      />
    </div>
  );
}
