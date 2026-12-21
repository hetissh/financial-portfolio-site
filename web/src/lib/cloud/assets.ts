// Resolves approved visitor asset paths to Worker media routes or the public R2 bucket.
import { runtimeSetting } from '@/lib/runtime-env';

export const cloudMode = () => runtimeSetting('PORTFOLIO_DATA_SOURCE') === 'cloudflare';

// The public bucket's custom domain, once configured; until then the Worker serves it.
function publicMediaOrigin() {
  const value = runtimeSetting('PUBLIC_MEDIA_ORIGIN');
  if (!value) return;
  const url = new URL(value);
  if (url.origin !== value || (url.protocol !== 'https:' && url.hostname !== 'localhost'))
    throw new Error('PUBLIC_MEDIA_ORIGIN must be an HTTPS origin.');
  return url;
}

export function visitorAssetUrl(path: string) {
  if (!cloudMode()) return path;
  if (!/^\/(?!\/)[a-zA-Z0-9_./-]+$/.test(path) || path.split('/').includes('..'))
    throw new Error('Invalid public asset path.');
  const managedImage = /^\/images\/(?:covers|articles)\/([0-9a-f-]{36})\.webp$/.exec(path);
  if (managedImage) return `/media/images/${managedImage[1]}/`;
  const workbook = /^\/downloads\/workbooks\/([0-9a-f-]{36})\.xlsx$/.exec(path);
  if (workbook) return `/media/workbooks/${workbook[1]}/`;
  const resume = /^\/downloads\/resumes\/([0-9a-f-]{36})\.pdf$/.exec(path);
  if (resume) return `/media/credentials/resume/${resume[1]}/`;
  const certification = /^\/downloads\/certifications\/([0-9a-f-]{36})\.pdf$/.exec(path);
  if (certification) return `/media/credentials/certification/${certification[1]}/`;
  const origin = publicMediaOrigin();
  // The trailing slash matches the site's trailingSlash routing like the other media routes.
  return origin ? new URL(path, origin).href : `/media/files${path}/`;
}
