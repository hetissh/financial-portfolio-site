// Presents the profile's saved contact methods in the full-bleed blue band above the footer.
import { ArrowUpRight } from 'lucide-react';
import type { Profile } from '@/lib/content-schema';
import { ContactArmillary } from './ContactArmillary';

export function ContactCredentials({ profile }: { profile: Profile }) {
  const email = profile.contact?.email;
  // With nothing to contact, the band and the header's Contact link both disappear.
  if (!email && !profile.contactLinks.length) return null;

  const emailSubject = encodeURIComponent(profile.contact?.emailSubject ?? 'Hello');
  // A 2.4 stroke on lucide's 24-unit grid matches the design's 1.8 on an 18-unit arrow.
  const arrow = <ArrowUpRight size={18} strokeWidth={2.4} aria-hidden="true" />;
  return (
    <div className="contact-shell">
      <div className="public-wide contact-frame">
        <section id="contact" className="site-contact" aria-labelledby="contact-title">
          <div className="contact-heading">
            <h2 id="contact-title">Get in touch</h2>
            <p>For questions about the research, collaboration or roles.</p>
            <ContactArmillary />
          </div>
          <ul className="contact-links" role="list">
            {email && (
              <li>
                <a href={`mailto:${email}?subject=${emailSubject}`}>
                  <span>{profile.contact?.emailLabel || 'Email me'}</span>
                  {arrow}
                </a>
              </li>
            )}
            {profile.contactLinks.map((link, index) => (
              <li key={`${link.href}-${index}`}>
                <a href={link.href}>
                  <span>{link.label}</span>
                  {arrow}
                </a>
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
