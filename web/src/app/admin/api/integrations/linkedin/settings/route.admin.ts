// Switches the LinkedIn integration on or off for the whole site.
import { z } from 'zod';
import { smallJson } from '@/lib/admin/auth';
import { setLinkedInEnabled } from '@/lib/linkedin/connection';
import {
  linkedinAdmin,
  linkedinFailure,
  linkedinMessage,
  linkedinStatusResponse,
} from '@/lib/linkedin/request';

export async function PUT(request: Request) {
  try {
    const admin = await linkedinAdmin(request, { whileOff: true });
    if (admin instanceof Response) return admin;
    const input = z.object({ enabled: z.boolean() }).safeParse(await smallJson(request));
    if (!input.success) return linkedinMessage('Choose on or off.', 400);
    await setLinkedInEnabled(input.data.enabled);
    return await linkedinStatusResponse();
  } catch (error) {
    return linkedinFailure(error, 'Could not change the LinkedIn setting.');
  }
}
