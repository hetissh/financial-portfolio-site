// Disconnects an agent. Either admin may do this, because it only ever removes access.
import { rejectUnsafeRequest } from '@/lib/admin/guard';
import { agentStore } from '@/lib/mcp/grants';
import { jsonReply } from '@/lib/mcp/http';

export async function DELETE(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const rejected = await rejectUnsafeRequest(request);
  if (rejected) return rejected;
  try {
    // Already gone is the result the admin asked for.
    await agentStore().removeGrant((await params).id);
    return jsonReply({ removed: true });
  } catch (error) {
    console.error('Unable to disconnect the agent', error);
    return jsonReply({ message: 'Could not disconnect. Please try again.' }, { status: 500 });
  }
}
