// Ticks or unticks one note for the home page, only when the caller has the current version.
import { handleWrite, requireVersion } from '@/lib/admin/guard';
import { adminSetHomePage } from '@/lib/admin/data-source';

/** Body `{ id, onHomePage }`; `If-Match` is the overview's collection (notebook order) version. */
export async function PUT(request: Request) {
  return handleWrite(request, (body) => adminSetHomePage(body, requireVersion(request)));
}
