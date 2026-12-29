import { createFileRoute } from '@tanstack/react-router';

import { type User } from '@/types';
import { deleteStoredFiles, isUserOwnedUpload } from '@/lib/storage';
import { authedRequest } from '@/server/middleware';

export const Route = createFileRoute('/api/files')({
  server: {
    middleware: [authedRequest],
    handlers: { DELETE }
  }
});

async function DELETE({
  request: req,
  context
}: {
  request: Request;
  context: { user: User };
}) {
  const { user } = context;

  const url = new URL(req.url).searchParams.get('url');
  if (!url) {
    return Response.json({ error: 'Missing url parameter' }, { status: 400 });
  }

  // `searchParams` has already decoded it; a second pass would mangle a name
  // that contains a `%` of its own, or throw on one.
  if (!isUserOwnedUpload(url, user.id)) {
    return Response.json({ error: 'Unauthorized' }, { status: 401 });
  }

  try {
    await deleteStoredFiles(url);
    return new Response(null, { status: 204 });
  } catch {
    return Response.json({ error: 'Delete failed' }, { status: 500 });
  }
}
