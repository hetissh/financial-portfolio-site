// Shows only the résumé and certifications the owner has made visible, beside the still life.
import Image from 'next/image';
import type { ReactNode } from 'react';
import type { Profile } from '@/lib/content-schema';
import { visitorAssetUrl } from '@/lib/cloud/assets';
import { TiltGroup } from './PointerDepth';

const previewCount = 3;

/** Short month and year in UTC, e.g. "Mar 2026", so the stored date never shifts a day. */
export function monthYear(value: string) {
  return new Intl.DateTimeFormat('en-GB', {
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(`${value}T00:00:00Z`));
}

/** One ledger line: what it is, who issued it, when, and how to check it. */
function LedgerRow({
  name,
  issuer,
  issued,
  details,
  children,
}: {
  name: string;
  issuer: string;
  issued?: string;
  details?: string[];
  children: ReactNode;
}) {
  return (
    <li className="ledger-row">
      <div className="ledger-item">
        <strong>{name}</strong>
        {details?.map((detail) => (
          <span key={detail}>{detail}</span>
        ))}
      </div>
      {/* Side by side on phones ("Issuer · Mar 2026"), two columns on wider screens. */}
      <div className="ledger-origin">
        <span className="ledger-issuer">{issuer}</span>
        <span className="ledger-date">{issued}</span>
      </div>
      <div className="ledger-links">{children}</div>
    </li>
  );
}

function CertificationRow({ item }: { item: Profile['certifications'][number] }) {
  const details = [
    item.credentialId && `Credential ID ${item.credentialId}`,
    item.expiresAt && `Expires ${monthYear(item.expiresAt)}`,
  ].filter((detail): detail is string => Boolean(detail));
  return (
    <LedgerRow
      name={item.name}
      issuer={item.issuer}
      issued={item.issuedAt && monthYear(item.issuedAt)}
      details={details}
    >
      {/* Each label starts with the visible text (WCAG 2.5.3) and names the row, so a list of
          links stays unambiguous. */}
      {item.pdf && (
        <a
          className="mono-link"
          href={visitorAssetUrl(item.pdf)}
          target="_blank"
          rel="noopener noreferrer"
          aria-label={`Certificate for ${item.name}`}
        >
          Certificate
        </a>
      )}
      {item.url && (
        <a className="mono-link" href={item.url} aria-label={`Verify ${item.name}`}>
          Verify
        </a>
      )}
    </LedgerRow>
  );
}

export function HomeCredentials({ profile }: { profile: Profile }) {
  const certifications = profile.certifications.filter((item) => item.visible);
  const resume = profile.resumeVisible ? profile.resume : undefined;
  if (!resume && certifications.length === 0) return null;

  const rows = (entries: typeof certifications) =>
    entries.map((item, index) => (
      <CertificationRow key={`${item.name}-${item.issuer}-${index}`} item={item} />
    ));
  return (
    <section
      id="credentials"
      className="public-wide home-credentials"
      aria-labelledby="credentials-title"
    >
      {/* The list comes first in the DOM, so the heading is read first and phones show the
          list before the art; wide screens place the figure on the left with CSS. */}
      <div className="credentials-body">
        <div data-reveal="text">
          <h2 id="credentials-title">Credentials</h2>
          <p className="section-lead">
            {certifications.length && resume
              ? 'Résumé and certifications, with a way to check each one.'
              : certifications.length
                ? 'Professional certifications and verification links.'
                : 'Education, experience and skills in one document.'}
          </p>
        </div>
        <div className="ledger" data-reveal="pixels">
          <div className="ledger-head" aria-hidden="true">
            <span>Item</span>
            <span>Issuer</span>
            <span>Issued</span>
            <span>Check</span>
          </div>
          <ul>
            {resume && (
              <LedgerRow
                name="Résumé"
                issuer="PDF"
                issued={profile.resumeUpdatedAt && monthYear(profile.resumeUpdatedAt)}
              >
                <a
                  className="mono-link"
                  href={visitorAssetUrl(resume)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {profile.resumeLabel || 'View résumé'}
                </a>
              </LedgerRow>
            )}
            {rows(certifications.slice(0, previewCount))}
          </ul>
        </div>
        {certifications.length > previewCount && (
          <details className="credential-more">
            <summary className="button-secondary">
              <span className="when-closed">Show all {certifications.length} certifications</span>
              <span className="when-open">Show fewer certifications</span>
            </summary>
            <div className="ledger">
              <ul>{rows(certifications.slice(previewCount))}</ul>
            </div>
          </details>
        )}
      </div>
      <figure className="credentials-art" data-reveal="pixels">
        <TiltGroup>
          <div className="credentials-art-frame" data-tilt>
            <Image
              src="/images/working-papers/still-life.png"
              width={280}
              height={320}
              alt="A one-bit dithered still life: an arched window, a magic square, an hourglass, a balance, a polyhedron, a sphere and dividers on a chequered floor."
              loading="lazy"
            />
          </div>
        </TiltGroup>
        <figcaption className="data-label">Still life after Dürer’s Melencolia I (1514)</figcaption>
      </figure>
    </section>
  );
}
