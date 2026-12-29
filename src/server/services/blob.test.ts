import { makeTestDb } from '@/test-utils/pg';
import { eq } from 'drizzle-orm';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi
} from 'vitest';

import * as schema from '@/db/schema';

const h = vi.hoisted(() => ({
  db: undefined as any,
  del: vi.fn(async (_urls: string[]) => {}),
  env: { BLOB_READ_WRITE_TOKEN: '' }
}));
vi.mock('@/db', () => ({
  get db() {
    return h.db;
  }
}));
vi.mock('@vercel/blob', () => ({ del: h.del }));
vi.mock('@/lib/env', () => ({ env: h.env }));

const { deleteChat } = await import('./chat');
const { truncateAfter } = await import('./message');
const { createPrompt, deletePrompt, updatePrompt } = await import('./prompt');
const { updateProfile } = await import('./user');
const { carriesOnlyOwnFiles, isOwnBlobUrl } = await import('./blob');

let client: { close?: () => Promise<void> } | undefined;

const USER = 'user-1';
const STORE = 'https://store.public.blob.vercel-storage.com';
const mine = (name: string) => `${STORE}/uploads/attachments/${USER}/${name}`;

const file = (url: string) => ({
  type: 'file' as const,
  mediaType: 'image/png',
  url
});
const generated = (url: string) =>
  ({
    type: 'tool-generate_image',
    toolCallId: 't',
    state: 'output-available',
    input: { prompt: 'p' },
    output: { status: 'success', url, mediaType: 'image/png' }
  }) as never;

beforeAll(async () => {
  const t = await makeTestDb();
  h.db = t.db;
  client = t.client;
});

afterAll(async () => {
  await client?.close?.();
});

beforeEach(async () => {
  // The store the URLs below are in, named by the token as the app reads it —
  // so the test does not depend on what the shell happens to carry: with a
  // real token in the environment these files were another store's, and
  // nothing was removed.
  h.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_store_secret';
  h.del.mockClear();
  await h.db.delete(schema.prompts);
  await h.db.delete(schema.messages);
  await h.db.delete(schema.chats);
  await h.db.delete(schema.users);

  await h.db
    .insert(schema.users)
    .values({ id: USER, name: 'A', email: 'a@example.com' });
  await h.db.insert(schema.chats).values([
    { id: 'c1', title: 'one', modelId: 'gpt-x', userId: USER },
    { id: 'c2', title: 'two', modelId: 'gpt-x', userId: USER }
  ]);

  const at = (minute: number) => new Date(Date.UTC(2026, 0, 1, 12, minute));
  await h.db.insert(schema.messages).values([
    {
      id: 'u1',
      role: 'user',
      chatId: 'c1',
      userId: USER,
      createdAt: at(0),
      parts: [file(mine('attached.png')), file(mine('shared.png'))]
    }
  ]);
  await h.db.insert(schema.messages).values([
    {
      id: 'a1',
      role: 'assistant',
      parentId: 'u1',
      chatId: 'c1',
      userId: USER,
      createdAt: at(1),
      parts: [
        generated(mine('generated.png')),
        // Somebody else's address in this user's row: never theirs to delete.
        file(`${STORE}/uploads/attachments/user-2/theirs.png`),
        file('https://elsewhere.test/x.png')
      ]
    },
    // The other chat names one of the same files.
    {
      id: 'u2',
      role: 'user',
      chatId: 'c2',
      userId: USER,
      createdAt: at(2),
      parts: [file(mine('shared.png'))]
    }
  ]);
});

const deleted = () => (h.del.mock.calls[0]?.[0] ?? []).slice().sort();

describe('files follow their rows', () => {
  it('removes a deleted chat’s files — its own, and only the ones nothing else names', async () => {
    await deleteChat(USER, 'c1');

    expect(deleted()).toEqual(
      [mine('attached.png'), mine('generated.png')].sort()
    );
  });

  it('removes what a regenerate cuts away, and keeps what is left standing', async () => {
    await truncateAfter(USER, { chatId: 'c1', messageId: 'u1' });

    expect(deleted()).toEqual([mine('generated.png')]);
    expect(
      await h.db
        .select()
        .from(schema.messages)
        .where(eq(schema.messages.id, 'u1'))
    ).toHaveLength(1);
  });

  it('takes the text read from a document with the document', async () => {
    await h.db.insert(schema.messages).values({
      id: 'u3',
      role: 'user',
      chatId: 'c1',
      userId: USER,
      createdAt: new Date(Date.UTC(2026, 0, 1, 12, 3)),
      parts: [{ type: 'file', mediaType: 'text/csv', url: mine('sales.csv') }]
    });
    await h.db.insert(schema.documents).values({
      id: 'd1',
      url: mine('sales.csv'),
      userId: USER,
      mediaType: 'text/csv',
      text: 'a,b'
    });

    await deleteChat(USER, 'c1');

    expect(deleted()).toContain(mine('sales.csv'));
    expect(await h.db.select().from(schema.documents)).toEqual([]);
  });

  it('does not fail the deletion when storage does', async () => {
    h.del.mockRejectedValueOnce(new Error('storage is down'));

    await expect(deleteChat(USER, 'c1')).resolves.toBeUndefined();
    // It was really asked to — a cleanup that silently did nothing would
    // leave the same rows behind and pass just as well.
    expect(h.del).toHaveBeenCalledOnce();
    expect(await h.db.select().from(schema.chats)).toHaveLength(1);
  });

  it('removes a replaced avatar when it is the user’s own stored file', async () => {
    const oldAvatar = `${STORE}/uploads/avatars/${USER}/old.png`;
    const newAvatar = `${STORE}/uploads/avatars/${USER}/new.png`;
    await h.db
      .update(schema.users)
      .set({ image: oldAvatar })
      .where(eq(schema.users.id, USER));

    await updateProfile(USER, { image: newAvatar });
    expect(deleted()).toEqual([oldAvatar]);
  });

  it('removes an orphaned prompt image on update and delete, but keeps shared ones', async () => {
    const first = `${STORE}/uploads/prompts/${USER}/one.png`;
    const second = `${STORE}/uploads/prompts/${USER}/two.png`;
    const shared = `${STORE}/uploads/prompts/${USER}/shared.png`;

    const p1 = await createPrompt(
      USER,
      {
        name: 'P1',
        content: 'hello',
        type: 'chat',
        needsReference: false,
        image: first,
        displayOrder: 0
      },
      'private'
    );
    const p2 = await createPrompt(
      USER,
      {
        name: 'P2',
        content: 'hello',
        type: 'chat',
        needsReference: false,
        image: shared,
        displayOrder: 0
      },
      'private'
    );
    await createPrompt(
      USER,
      {
        name: 'P3',
        content: 'hello',
        type: 'chat',
        needsReference: false,
        image: shared,
        displayOrder: 0
      },
      'private'
    );

    await updatePrompt(USER, { id: p1.id, image: second });
    expect(deleted()).toEqual([first]);

    h.del.mockClear();
    await deletePrompt(USER, p1.id);
    expect(deleted()).toEqual([second]);

    // Still referenced by P3 — must not be removed.
    h.del.mockClear();
    await deletePrompt(USER, p2.id);
    expect(h.del).not.toHaveBeenCalled();
  });
});

describe('isOwnBlobUrl', () => {
  it('knows this install’s store from the token it writes with', () => {
    h.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_AbC123_secretpart';

    expect(
      isOwnBlobUrl(
        'https://abc123.public.blob.vercel-storage.com/uploads/a.png'
      )
    ).toBe(true);
    // Somebody else's store: a blob host, which is all the shared check asks.
    expect(
      isOwnBlobUrl('https://other.public.blob.vercel-storage.com/uploads/a.png')
    ).toBe(false);
    expect(isOwnBlobUrl('https://evil.test/a.png')).toBe(false);

    // What a newly sent message is held to: text is free, files are ours.
    const ours = 'https://abc123.public.blob.vercel-storage.com/uploads/a.png';
    expect(
      carriesOnlyOwnFiles([
        { type: 'text' },
        { type: 'file', url: ours } as never
      ])
    ).toBe(true);
    for (const url of [
      'https://evil.test/x.png',
      'data:image/png;base64,AAAA',
      'https://other.public.blob.vercel-storage.com/x.png'
    ]) {
      expect(carriesOnlyOwnFiles([{ type: 'file', url } as never])).toBe(false);
    }
  });
});
