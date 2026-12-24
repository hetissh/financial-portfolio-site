// Deletes the stored LinkedIn token. Existing LinkedIn posts are left alone.
import { deleteLinkedInConnection } from '@/lib/linkedin/connection';
import {
  linkedinAdmin,
  linkedinFailure,
  linkedinMessage,
  linkedinStatusResponse,
} from '@/lib/linkedin/request';

export async function POST(request: Request) {
  try {
    const admin = await linkedinAdmin(request);
    if (admin instanceof Response) return admin;
    if (!(await deleteLinkedInConnection(admin.id)))
      return linkedinMessage('Only the admin who connected LinkedIn can disconnect it.', 403);
    return await linkedinStatusResponse();
  } catch (error) {
    return linkedinFailure(error, 'Could not disconnect LinkedIn.');
  }
}
