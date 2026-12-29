import '@tanstack/react-start/server-only';

import { and, eq, inArray, sql, type SQL } from 'drizzle-orm';

import { UPLOAD_CONFIG } from '@/lib/constant';
import {
  copyStoredFile,
  deleteStoredFiles,
  isOwnStorageUrl,
  isUserOwnedFile
} from '@/lib/storage';
import { db } from '@/db';
import { documents, messages, prompts, users } from '@/db/schema';

/** Whether `url` is a file in this install's own object storage. */
export function isOwnBlobUrl(url: string): boolean {
  return isOwnStorageUrl(url);
}

/**
 * Whether `url` is a file of this user's: in our store, at exactly the shape
 * every upload and generation is written to — `{prefix}/{folder}/{userId}/{file}`.
 */
export function isUsersOwnFile(url: string, userId: string): boolean {
  return isUserOwnedFile(url, userId);
}

/**
 * A copy of a file in this install's store, filed as one of this user's
 * attachments under the name it had. Someone else's file is copied rather
 * than pointed at: deleting their chat deletes their files.
 */
export async function copyAsAttachment(
  url: string,
  userId: string
): Promise<string> {
  const name = new URL(url).pathname.split('/').pop() ?? 'file';
  return await copyStoredFile({
    sourceUrl: url,
    folder: UPLOAD_CONFIG.attachment.folder,
    userId,
    filename: decodeURIComponent(name)
  });
}

/** Whether every file a message carries is one this install stored. */
export function carriesOnlyOwnFiles(parts: Array<{ type: string }>): boolean {
  return parts.every(
    part =>
      part.type !== 'file' || isOwnBlobUrl((part as { url?: string }).url ?? '')
  );
}

/** `db`, or the transaction the caller is in — a read made beside an open
 *  transaction waits on a second connection, and does not see its writes. */
type Executor = Pick<typeof db, 'execute'>;

/**
 * The files behind a set of messages: what was attached to them, and what
 * their tools produced.
 *
 * Read in SQL, from the `parts` JSON, because the caller is about to delete
 * those rows and may be deleting every message a user ever sent — not
 * something to pull into memory to look through. `which` selects the
 * messages, and is written against the `message` table.
 */
export async function blobUrlsOfMessages(
  which: SQL,
  executor: Executor = db
): Promise<string[]> {
  const inParts = await executor.execute<{ url: string | null }>(sql`
    select distinct found.url
    from ${messages},
    lateral (
      select jsonb_path_query(${messages.parts}, '$[*] ? (@.type == "file").url') #>> '{}' as url
      union all
      select jsonb_path_query(${messages.parts}, '$[*].output.url') #>> '{}'
    ) found
    where ${which}
  `);

  return [
    ...new Set(
      inParts.rows
        .map(row => row.url)
        .filter((url): url is string => typeof url === 'string')
    )
  ];
}

/**
 * Remove files from storage once the rows that pointed at them are gone.
 *
 * Deleting a chat, prompt or avatar leaves public files behind unless cleaned
 * up here. Called after the DB rows are updated/deleted, never before: a file
 * with no row is clutter, a row with no file is a broken reference.
 *
 * Only files this user's own uploads and generations live under are touched,
 * whatever addresses the rows held. And a file something else still points at
 * is kept — only the last reference to go takes the file with it.
 *
 * Never throws. The user's action has already succeeded; storage being
 * unreachable is a reason to log, not to fail the request.
 */
export async function removeBlobs(userId: string, urls: string[]) {
  try {
    const own = [...new Set(urls.filter(url => isUsersOwnFile(url, userId)))];
    if (own.length === 0) return;

    const orphaned: string[] = [];
    for (const url of own) {
      const [inMessage] = await db
        .select({ id: messages.id })
        .from(messages)
        .where(
          and(
            eq(messages.userId, userId),
            sql`position(${url} in ${messages.parts}::text) > 0`
          )
        )
        .limit(1);
      if (inMessage) continue;

      // A message can name any file of its owner's — their avatar, a picture
      // on one of their prompts — and deleting the chat must not take those.
      const [asAvatar] = await db
        .select({ id: users.id })
        .from(users)
        .where(and(eq(users.id, userId), eq(users.image, url)))
        .limit(1);
      if (asAvatar) continue;

      const [onPrompt] = await db
        .select({ id: prompts.id })
        .from(prompts)
        .where(eq(prompts.image, url))
        .limit(1);
      if (!onPrompt) orphaned.push(url);
    }

    if (orphaned.length > 0) {
      // The text read from a document goes with its file.
      await db.delete(documents).where(inArray(documents.url, orphaned));
      await deleteStoredFiles(orphaned);
    }
  } catch (err) {
    console.error('[blob] failed to remove files:', err);
  }
}
