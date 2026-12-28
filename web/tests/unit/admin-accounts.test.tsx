// Checks that both admin accounts are permanent and that each admin changes only their own.
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { AdminId, PublicAdmin } from '../../src/lib/admin/auth-store';

const updateAdmin = vi.hoisted(() => vi.fn(() => []));
const requestEmailChange = vi.hoisted(() =>
  vi.fn(() => ({ email: 'new@example.com', token: 't' })),
);
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: () => undefined }) }));
vi.mock('@/lib/admin/auth', () => ({
  adminFromRequestAsync: async () => ({ id: 'admin-1' }),
  cloudAdminEnabled: () => false,
  requireAdminRequestAsync: async () => undefined,
  sameOrigin: () => true,
  smallJson: (request: Request) => request.json(),
}));
vi.mock('@/lib/admin/auth-store', () => ({
  ADMIN_IDS: ['admin-1', 'admin-2'],
  AuthConflictError: class extends Error {},
  AuthInputError: class extends Error {},
  cancelEmailChange: vi.fn(),
  requestEmailChange,
  updateAdmin,
}));
vi.mock('@/lib/admin/reset-mail', () => ({ sendEmailConfirmation: async () => undefined }));
vi.mock('@/lib/cloud/admins', () => ({
  clerkManagesSignIn: vi.fn(),
  cloudUpdateAdmin: updateAdmin,
}));

const { AdminAccounts } = await import('../../src/components/admin/AdminAccounts');
const { PUT } = await import('../../src/app/admin/api/admins/[id]/route.admin');
const { POST } = await import('../../src/app/api/admin-auth/change-email/route.admin');

const at = '2026-12-24T00:00:00.000Z';
const slot = (id: AdminId, name: string) =>
  ({ id, name, email: `${id}@example.com`, status: 'active', updatedAt: at }) as PublicAdmin;
const send = (body: object) =>
  new Request('http://127.0.0.1:3000/', { method: 'POST', body: JSON.stringify(body) });
const save = (id: AdminId, status = 'active') =>
  PUT(send({ name: 'New name', status, updatedAt: at }), { params: Promise.resolve({ id }) });

describe('permanent admin accounts', () => {
  beforeEach(() => vi.clearAllMocks());

  it('offers changes on your own row only and never removal', () => {
    const page = renderToStaticMarkup(
      <AdminAccounts
        initial={[slot('admin-1', 'Asha'), slot('admin-2', 'Bala')]}
        currentId="admin-1"
        signIn="password"
      />,
    );
    const [, own, other] = page.split('<li>');
    expect(own).toContain('Rename');
    expect(own).toContain('Change email');
    expect(other).toContain('Bala');
    expect(other).not.toContain('<button');
    expect(page).not.toMatch(/Remove access|Restore access/);

    const cloudPage = renderToStaticMarkup(
      <AdminAccounts
        initial={[slot('admin-1', 'Asha'), slot('admin-2', 'Bala')]}
        currentId="admin-1"
        signIn="clerk"
      />,
    );
    const [, cloudOwn] = cloudPage.split('<li>');
    expect(cloudOwn).toContain('Rename');
    expect(cloudOwn).not.toContain('Change email');
  });

  it('refuses changes to the other account and any removal', async () => {
    expect((await save('admin-2')).status).toBe(403);
    expect((await save('admin-2', 'disabled')).status).toBe(403);
    expect((await save('admin-1', 'disabled')).status).toBe(400);
    expect(updateAdmin).not.toHaveBeenCalled();
    expect((await save('admin-1')).status).toBe(200);
    expect(updateAdmin).toHaveBeenCalledOnce();
  });

  it('refuses an email change that names the other account', async () => {
    const own = { email: 'new@example.com', currentPassword: 'placeholder' };
    expect((await POST(send({ ...own, targetId: 'admin-2' }))).status).toBe(400);
    expect(requestEmailChange).not.toHaveBeenCalled();
    expect((await POST(send(own))).status).toBe(200);
    expect(requestEmailChange).toHaveBeenCalledWith('admin-1', 'placeholder', 'new@example.com');
  });
});
