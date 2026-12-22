// Shows only the résumé and certifications the owner has made visible, beside the still life.
import Image from 'next/image';
import type { Profile } from '@/lib/content-schema';
import { visitorAssetUrl } from '@/lib/cloud/assets';

const previewCount = 3;

/** Long month and year in UTC, e.g. "March 2026", so the stored date never shifts a day. */
export function monthYear(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

function CertificationRows({ entries }: { entries: Profile['certifications'] }) {
  return (
    <ul className="professional-certifications">
      {entries.map((item, index) => (
        <li className="credential-row" key={`${item.name}-${item.issuer}-${index}`}>
          <div>
            <strong>{item.name}</strong>
            <span>{item.issuer}</span>
            <div className="credential-meta">
              {item.issuedAt && <span>Issued {monthYear(item.issuedAt)}</span>}
              {item.credentialId && <span>Credential ID {item.credentialId}</span>}
              {item.expiresAt && <span>Expires {monthYear(item.expiresAt)}</span>}
            </div>
          </div>
          {(item.url || item.pdf) && (
            <div className="professional-certificate-actions">
              {/* Each label starts with the visible text (WCAG 2.5.3) and names the row, so a
                  list of links stays unambiguous. */}
              {item.pdf && (
                <a
                  className="text-link"
                  href={visitorAssetUrl(item.pdf)}
                  target="_blank"
                  rel="noopener noreferrer"
                  aria-label={`View certificate for ${item.name}`}
                >
                  View certificate
                </a>
              )}
              {item.url && (
                <a className="text-link" href={item.url} aria-label={`Verify ${item.name}`}>
                  Verify
                </a>
              )}
            </div>
          )}
        </li>
      ))}
    </ul>
  );
}

export function HomeCredentials({ profile }: { profile: Profile }) {
  const certifications = profile.certifications.filter((item) => item.visible);
  const resume = profile.resumeVisible ? profile.resume : undefined;
  if (!resume && certifications.length === 0) return null;

  return (
    <section id="credentials" className="public-section" aria-labelledby="credentials-title">
      {/* The list comes first in the DOM, so the heading is read first and phones show the
          list before the art; wide screens place the figure on the left with CSS. */}
      <div className="public-frame home-credentials">
        <div className="credentials-body">
          <div className="credentials-heading">
            <h2 id="credentials-title">Credentials</h2>
            <p>
              {certifications.length && resume
                ? 'Résumé and certifications, with links to check each one.'
                : certifications.length
                  ? 'Professional certifications and verification links.'
                  : 'Education, experience and skills in one document.'}
            </p>
          </div>
          <div className="credential-panel">
            {resume && (
              <div className="credential-row">
                <div>
                  <strong>Résumé</strong>
                  <span>
                    {profile.resumeUpdatedAt
                      ? `PDF, updated ${monthYear(profile.resumeUpdatedAt)}`
                      : 'PDF'}
                  </span>
                </div>
                <a
                  className="button-secondary"
                  href={visitorAssetUrl(resume)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {profile.resumeLabel || 'View résumé'}
                </a>
              </div>
            )}
            {certifications.length > 0 && (
              <CertificationRows entries={certifications.slice(0, previewCount)} />
            )}
          </div>
          {certifications.length > previewCount && (
            <details className="credential-more">
              <summary className="button-secondary">
                <span className="when-closed">Show all {certifications.length} certifications</span>
                <span className="when-open">Show fewer certifications</span>
              </summary>
              <div className="credential-panel">
                <CertificationRows entries={certifications.slice(previewCount)} />
              </div>
            </details>
          )}
        </div>
        <figure className="credentials-art">
          <div className="credentials-art-frame">
            <Image
              src="/images/working-papers/still-life.png"
              width={280}
              height={320}
              alt="A one-bit dithered still life: an arched window, a magic square, an hourglass, a balance, a polyhedron, a sphere and dividers on a chequered floor."
              loading="lazy"
            />
          </div>
          <figcaption>
            Still life after Dürer’s <cite>Melencolia I</cite> (1514), an original render dithered
            to one bit.
          </figcaption>
        </figure>
      </div>
    </section>
  );
}
