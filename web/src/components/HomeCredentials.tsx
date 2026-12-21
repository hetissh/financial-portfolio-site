// Shows only the résumé and certifications the owner has made visible.
import { ArrowUpRight, FileText } from 'lucide-react';
import type { Profile } from '@/lib/content-schema';
import { visitorAssetUrl } from '@/lib/cloud/assets';

const previewCount = 3;

function monthYear(value: string) {
  return new Intl.DateTimeFormat('en', { month: 'short', year: 'numeric', timeZone: 'UTC' }).format(
    new Date(`${value}T00:00:00Z`),
  );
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
              {item.credentialId && <span>ID {item.credentialId}</span>}
              {item.expiresAt && <span>Expires {monthYear(item.expiresAt)}</span>}
            </div>
          </div>
          {(item.url || item.pdf) && (
            <div className="professional-certificate-actions">
              {item.pdf && (
                <a
                  className="text-link"
                  href={visitorAssetUrl(item.pdf)}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  PDF <FileText size={16} aria-hidden="true" />
                </a>
              )}
              {item.url && (
                <a className="text-link" href={item.url} aria-label={`Verify ${item.name}`}>
                  Verify <ArrowUpRight size={16} aria-hidden="true" />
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
      <div className="professional-details home-credentials public-frame">
        <div className="professional-heading">
          <h2 id="credentials-title">Credentials</h2>
          <p>
            {certifications.length && resume
              ? 'Résumé and professional certifications.'
              : certifications.length
                ? 'Professional certifications and verification links.'
                : 'Education, experience and skills in one document.'}
          </p>
        </div>
        <div className="home-credential-items">
          <div className="credential-panel">
            {resume && (
              <div className="credential-row">
                <div>
                  <strong>Résumé</strong>
                  <span>PDF</span>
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
      </div>
    </section>
  );
}
