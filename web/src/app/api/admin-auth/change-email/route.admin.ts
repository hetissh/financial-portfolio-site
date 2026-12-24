// Sends confirmation to an admin's requested new email after checking their password.
import { z } from 'zod';
import {
  adminFromRequestAsync,
  cloudAdminEnabled,
  requireAdminRequestAsync,
  sameOrigin,
  smallJson,
} from '@/lib/admin/auth';
import { AuthInputError, cancelEmailChange, requestEmailChange } from '@/lib/admin/auth-store';
import { sendEmailConfirmation } from '@/lib/admin/reset-mail';
import { accessManagesSignIn } from '@/lib/cloud/admins';

export async function POST(request: Request) {
  if (cloudAdminEnabled()) return accessManagesSignIn();
  const unauthorized = await requireAdminRequestAsync(request);
  if (unauthorized) return unauthorized;
  if (!sameOrigin(request))
    return Response.json({ message: 'Cross-origin request blocked.' }, { status: 403 });
  const parsed = z
    .object({
      email: z.email(),
      currentPassword: z.string().min(1).max(256),
    })
    // Refuses a request that names another account; each admin changes only their own email.
    .strict()
    .safeParse(await smallJson(request));
  if (!parsed.success)
    return Response.json(
      { message: 'Enter a valid email and your current password.' },
      { status: 400 },
    );
  try {
    const admin = (await adminFromRequestAsync(request))!;
    const change = requestEmailChange(admin.id, parsed.data.currentPassword, parsed.data.email);
    try {
      await sendEmailConfirmation(change.email, change.token);
    } catch (error) {
      cancelEmailChange(change.token);
      throw error;
    }
    return Response.json({ message: 'Check your new email for a confirmation link.' });
  } catch (error) {
    if (error instanceof AuthInputError)
      return Response.json({ message: error.message }, { status: 400 });
    console.error('Admin email change failed', error);
    return Response.json(
      { message: 'Could not send confirmation. Try again later.' },
      { status: 503 },
    );
  }
}
