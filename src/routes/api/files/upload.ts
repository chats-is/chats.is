import { createFileRoute } from '@tanstack/react-router';

import { clientUploadRequestSchema, type User } from '@/types';
import { prepareClientUpload } from '@/lib/storage';
import { authedRequest } from '@/server/middleware';
import { PublicError } from '@/server/public-error';

export const Route = createFileRoute('/api/files/upload')({
  server: {
    middleware: [authedRequest],
    handlers: { POST }
  }
});

/**
 * Prepares a direct-to-storage browser upload.
 *
 * No file bytes pass through here: a Vercel function cannot receive more than
 * 4.5 MB of request body on any plan, which rules out video and most audio.
 * Instead this route authenticates the session, validates file metadata
 * against `UPLOAD_CONFIG`, generates the canonical pathname on the server, and
 * asks the active `StorageAdapter` for a short-lived direct-upload directive
 * (a Vercel Blob client token or a standard presigned PUT URL).
 */
async function POST({
  request: req,
  context
}: {
  request: Request;
  context: { user: User };
}) {
  const raw = await req.json().catch(() => null);
  const parsed = clientUploadRequestSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json(
      { error: parsed.error.issues[0]?.message || 'Invalid upload request' },
      { status: 400 }
    );
  }

  try {
    const directive = await prepareClientUpload(context.user.id, parsed.data);
    return Response.json(directive);
  } catch (error) {
    if (error instanceof PublicError) {
      return Response.json({ error: error.message }, { status: 400 });
    }
    console.error('[upload] failed to prepare direct upload:', error);
    return Response.json(
      { error: 'Failed to prepare upload' },
      { status: 500 }
    );
  }
}
