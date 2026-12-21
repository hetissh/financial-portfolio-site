// Presents the profile's saved contact methods in the illustrated panel above the footer.
import Image from 'next/image';
import { ArrowUpRight } from 'lucide-react';
import type { Profile } from '@/lib/content-schema';

export function ContactCredentials({ profile }: { profile: Profile }) {
  const email = profile.contact?.email;
  if (!email && !profile.contactLinks.length) return null;

  const emailSubject = encodeURIComponent(profile.contact?.emailSubject ?? 'Hello');
  return (
    <div className="contact-shell">
      <div className="public-frame contact-frame">
        <section
          id="contact"
          className="professional-details site-contact"
          aria-labelledby="contact-title"
        >
          <div className="professional-heading">
            <h2 id="contact-title">Get in touch</h2>
            <p>For questions about the research, collaboration or roles.</p>
            <Image
              src="/images/working-papers/contact.png"
              width={160}
              height={160}
              alt=""
              loading="eager"
            />
          </div>
          <div className="professional-links" aria-label="Contact and profile links">
            {email && (
              <a href={`mailto:${email}?subject=${emailSubject}`}>
                <span>{profile.contact?.emailLabel || 'Email me'}</span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            )}
            {profile.contactLinks.map((link, index) => (
              <a href={link.href} key={`${link.href}-${index}`}>
                <span>{link.label}</span>
                <ArrowUpRight size={18} aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
