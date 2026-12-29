import { beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  env: {
    STORAGE_PROVIDER: 'vercel-blob' as const,
    STORAGE_PREFIX: 'uploads',
    BLOB_READ_WRITE_TOKEN: 'vercel_blob_rw_store123_secret'
  },
  put: vi.fn(),
  copy: vi.fn(),
  del: vi.fn(),
  generateClientToken: vi.fn()
}));

vi.mock('@/lib/env', () => ({ env: h.env }));
vi.mock('@vercel/blob', () => ({
  put: h.put,
  copy: h.copy,
  del: h.del
}));
vi.mock('@vercel/blob/client', () => ({
  generateClientTokenFromReadWriteToken: h.generateClientToken
}));

const {
  copyStoredFile,
  deleteStoredFiles,
  isOwnStorageUrl,
  isUserOwnedFile,
  isUserOwnedUpload,
  ownerOfStorageUrl,
  prepareClientUpload,
  uploadServerFile
} = await import('./storage');

describe('storage facade', () => {
  beforeEach(() => {
    h.env.STORAGE_PREFIX = 'uploads';
    h.env.BLOB_READ_WRITE_TOKEN = 'vercel_blob_rw_store123_secret';
    h.put.mockReset();
    h.copy.mockReset();
    h.del.mockReset();
    h.generateClientToken.mockReset();
  });

  it('writes server uploads under the canonical pathname through the active adapter', async () => {
    h.put.mockImplementation(async (pathname: string, _data: unknown) => ({
      url: `https://store123.public.blob.vercel-storage.com/${pathname}`,
      contentType: 'image/png'
    }));

    const stored = await uploadServerFile({
      userId: 'u1',
      folder: 'generate-images',
      data: Buffer.from('abc'),
      mediaType: 'image/png',
      ext: 'png'
    });

    expect(h.put).toHaveBeenCalledOnce();
    const [pathname, , options] = h.put.mock.calls[0];
    expect(pathname).toMatch(/^uploads\/generate-images\/u1\/[0-9a-f-]+\.png$/);
    expect(options).toEqual({
      access: 'public',
      contentType: 'image/png',
      addRandomSuffix: false
    });
    expect(stored.url).toBe(
      `https://store123.public.blob.vercel-storage.com/${pathname}`
    );
    expect(stored.mediaType).toBe('image/png');
    expect(stored.filename).toMatch(/^[0-9a-f-]+\.png$/);
  });

  it('prepares a server-generated pathname and short-lived client token for browser direct uploads', async () => {
    h.generateClientToken.mockResolvedValue('vercel_blob_client_store123_tok');

    const directive = await prepareClientUpload('u1', {
      type: 'avatar',
      filename: 'me.png',
      contentType: 'image/png',
      size: 1024
    });

    expect(directive).toEqual({
      strategy: 'vercel-blob',
      pathname: expect.stringMatching(
        /^uploads\/avatars\/u1\/[0-9a-f-]+\.png$/
      ),
      clientToken: 'vercel_blob_client_store123_tok'
    });
    expect(h.generateClientToken).toHaveBeenCalledWith(
      expect.objectContaining({
        token: 'vercel_blob_rw_store123_secret',
        maximumSizeInBytes: 5 * 1024 * 1024,
        addRandomSuffix: true
      })
    );
  });

  it('rejects unsupported types and oversized files in prepareClientUpload', async () => {
    await expect(
      prepareClientUpload('u1', {
        type: 'avatar',
        filename: 'doc.pdf',
        contentType: 'application/pdf',
        size: 100
      })
    ).rejects.toThrow('Unsupported file type');

    await expect(
      prepareClientUpload('u1', {
        type: 'avatar',
        filename: 'huge.png',
        contentType: 'image/png',
        size: 6 * 1024 * 1024
      })
    ).rejects.toThrow('5 MB limit');
  });

  it('distinguishes user uploads from generated media and identifies owners', async () => {
    const uploadUrl =
      'https://store123.public.blob.vercel-storage.com/uploads/attachments/u1/a.png';
    const generatedUrl =
      'https://store123.public.blob.vercel-storage.com/uploads/generate-images/u1/b.png';
    const otherStoreUrl =
      'https://other.public.blob.vercel-storage.com/uploads/attachments/u1/a.png';

    expect(isOwnStorageUrl(uploadUrl)).toBe(true);
    expect(isOwnStorageUrl(otherStoreUrl)).toBe(false);

    expect(isUserOwnedFile(uploadUrl, 'u1')).toBe(true);
    expect(isUserOwnedFile(generatedUrl, 'u1')).toBe(true);
    expect(isUserOwnedFile(generatedUrl, 'u2')).toBe(false);

    expect(isUserOwnedUpload(uploadUrl, 'u1')).toBe(true);
    expect(isUserOwnedUpload(generatedUrl, 'u1')).toBe(false);

    expect(ownerOfStorageUrl(uploadUrl)).toBe('u1');
    expect(ownerOfStorageUrl(otherStoreUrl)).toBeNull();

    h.copy.mockResolvedValue({ url: `${uploadUrl}-copy` });
    expect(
      await copyStoredFile({
        sourceUrl: uploadUrl,
        folder: 'attachments',
        userId: 'u2',
        filename: 'a.png'
      })
    ).toBe(`${uploadUrl}-copy`);

    await deleteStoredFiles([uploadUrl]);
    expect(h.del).toHaveBeenCalledWith([uploadUrl]);
  });
});
