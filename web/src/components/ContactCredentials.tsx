// Presents the profile's saved contact methods in the full-bleed navy band above the footer.
import { ArrowUpRight } from 'lucide-react';
import type { Profile } from '@/lib/content-schema';
import { contactIntro } from '@/lib/profile-sections';
import { ContactArmillary } from './ContactArmillary';
import { ContactEmail } from './ContactEmail';

export function ContactCredentials({ profile }: { profile: Profile }) {
  const email = profile.contact?.email;
  // With nothing to contact, the band and the header's Contact link both disappear.
  if (!email && !profile.contactLinks.length) return null;

  // A 2.4 stroke on lucide's 24-unit grid matches the design's 1.8 on an 18-unit arrow.
  const arrow = <ArrowUpRight size={18} strokeWidth={2.4} aria-hidden="true" />;
  return (
    <div className="contact-shell">
      <div className="seam" aria-hidden="true" />
      <div className="public-wide contact-frame">
        <section id="contact" className="site-contact" aria-labelledby="contact-title">
          <div className="contact-heading">
            <h2 id="contact-title">Get in touch</h2>
            <p>{contactIntro(profile)}</p>
            <ContactArmillary />
          </div>
          <ul className="contact-links" role="list">
            {email && (
              <li>
                <ContactEmail
                  address={email}
                  subject={profile.contact?.emailSubject ?? 'Hello'}
                  label={profile.contact?.emailLabel || 'Email me'}
                />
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
