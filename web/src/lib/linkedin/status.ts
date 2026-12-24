// The LinkedIn connection details that are safe to send to an admin's browser (never the token).
import { z } from 'zod';

export const linkedinStatusSchema = z.object({
  enabled: z.boolean(),
  /** False until the LinkedIn app credentials and token key are set on the server. */
  configured: z.boolean(),
  connection: z
    .object({
      memberName: z.string(),
      connectedBy: z.string(),
      expiresAt: z.string(),
      expired: z.boolean(),
    })
    .nullable(),
});
export type LinkedInStatus = z.infer<typeof linkedinStatusSchema>;

/** A note's LinkedIn post as last recorded; LinkedIn cannot be asked for its current state. */
export const linkedinPostSchema = z.object({
  noteId: z.string(),
  title: z.string(),
  state: z.enum(['none', 'posting', 'posted', 'failed', 'unknown']),
  /** What went wrong or needs doing; null when nothing does. */
  message: z.string().nullable(),
  url: z.string().nullable(),
});
export type LinkedInPost = z.infer<typeof linkedinPostSchema>;

/** Outcomes the OAuth callback reports back to the admin page as `?linkedin=`. */
export const linkedinOutcomes = {
  connected: { tone: 'ok', text: 'LinkedIn is connected.' },
  denied: { tone: 'error', text: 'LinkedIn access was not granted. Nothing was changed.' },
  expired: { tone: 'error', text: 'That LinkedIn sign-in is no longer valid. Please try again.' },
  failed: { tone: 'error', text: 'LinkedIn could not be connected. Please try again.' },
} as const;
export type LinkedInOutcome = keyof typeof linkedinOutcomes;

export function isLinkedInOutcome(value: unknown): value is LinkedInOutcome {
  return typeof value === 'string' && Object.hasOwn(linkedinOutcomes, value);
}
