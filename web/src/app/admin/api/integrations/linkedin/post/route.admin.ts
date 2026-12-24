// Retries one note's LinkedIn post, or posts it afresh after an unconfirmed attempt.
import { z } from 'zod';
import { smallJson } from '@/lib/admin/auth';
import { postAgain, syncLinkedInPost } from '@/lib/linkedin/publication';
import { linkedinAdmin, linkedinFailure, linkedinMessage, noStore } from '@/lib/linkedin/request';

const inputSchema = z.object({
  noteId: z.string().min(1).max(200),
  /** 'again' confirms that someone looked and the post is not on LinkedIn. */
  action: z.enum(['retry', 'again']),
});

export async function POST(request: Request) {
  try {
    const admin = await linkedinAdmin(request);
    if (admin instanceof Response) return admin;
    const input = inputSchema.safeParse(await smallJson(request));
    if (!input.success) return linkedinMessage('Choose a note and an action.', 400);
    const { noteId, action } = input.data;
    const post = await (action === 'again' ? postAgain(noteId) : syncLinkedInPost(noteId));
    // Undefined only when LinkedIn was switched off after the check above.
    return post
      ? Response.json({ post }, { headers: noStore })
      : linkedinMessage('Not found.', 404);
  } catch (error) {
    return linkedinFailure(error, 'Could not update the LinkedIn post.');
  }
}
