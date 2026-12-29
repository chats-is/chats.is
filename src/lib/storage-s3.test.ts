import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  PutObjectCommand
} from '@aws-sdk/client-s3';
import { beforeEach, describe, expect, it, vi } from 'vitest';

type MockEnv = {
  STORAGE_PROVIDER: 'vercel-blob' | 's3' | 'r2';
  STORAGE_PREFIX?: string;
  S3_BUCKET?: string;
  S3_REGION?: string;
  S3_ENDPOINT?: string;
  S3_PUBLIC_URL?: string;
  S3_ACCESS_KEY_ID?: string;
  S3_SECRET_ACCESS_KEY?: string;
  S3_FORCE_PATH_STYLE: boolean;
};

const h = vi.hoisted(() => {
  const env: MockEnv = {
    STORAGE_PROVIDER: 'r2',
    STORAGE_PREFIX: 'uploads',
    S3_BUCKET: 'chats-bucket',
    S3_REGION: 'auto',
    S3_ENDPOINT: 'https://acc123.r2.cloudflarestorage.com',
    S3_PUBLIC_URL: 'https://cdn.example.com',
    S3_ACCESS_KEY_ID: 'key-id',
    S3_SECRET_ACCESS_KEY: 'secret-key',
    S3_FORCE_PATH_STYLE: false
  };
  return {
    env,
    clientConfigs: [] as unknown[],
    send: vi.fn(),
    getSignedUrl: vi.fn()
  };
});

vi.mock('@/lib/env', () => ({ env: h.env }));
vi.mock('@aws-sdk/client-s3', async importOriginal => {
  const actual = await importOriginal<typeof import('@aws-sdk/client-s3')>();
  return {
    ...actual,
    S3Client: class MockS3Client {
      constructor(config: unknown) {
        h.clientConfigs.push(config);
      }
      send = h.send;
    }
  };
});
vi.mock('@aws-sdk/s3-request-presigner', () => ({
  getSignedUrl: h.getSignedUrl
}));

const { createS3Storage } = await import('./storage-s3');
const { prepareClientUpload, uploadServerFile } = await import('./storage');

describe('createS3Storage (Cloudflare R2 & AWS S3)', () => {
  beforeEach(() => {
    h.env.STORAGE_PROVIDER = 'r2';
    h.env.STORAGE_PREFIX = 'uploads';
    h.env.S3_BUCKET = 'chats-bucket';
    h.env.S3_REGION = 'auto';
    h.env.S3_ENDPOINT = 'https://acc123.r2.cloudflarestorage.com';
    h.env.S3_PUBLIC_URL = 'https://cdn.example.com';
    h.env.S3_ACCESS_KEY_ID = 'key-id';
    h.env.S3_SECRET_ACCESS_KEY = 'secret-key';
    h.env.S3_FORCE_PATH_STYLE = false;
    h.clientConfigs.length = 0;
    h.send.mockReset();
    h.getSignedUrl.mockReset();
  });

  it('configures S3Client with WHEN_REQUIRED checksums for R2 compatibility and uploads buffers', async () => {
    h.send.mockResolvedValue({});
    const storage = createS3Storage('r2');

    const stored = await storage.put({
      pathname: 'uploads/generate-images/u1/img.png',
      data: Buffer.from('png-bytes'),
      contentType: 'image/png'
    });

    expect(h.clientConfigs[0]).toMatchObject({
      region: 'auto',
      endpoint: 'https://acc123.r2.cloudflarestorage.com',
      forcePathStyle: false,
      credentials: { accessKeyId: 'key-id', secretAccessKey: 'secret-key' },
      requestChecksumCalculation: 'WHEN_REQUIRED',
      responseChecksumValidation: 'WHEN_REQUIRED'
    });
    expect(h.send).toHaveBeenCalledOnce();
    const cmd = h.send.mock.calls[0][0];
    expect(cmd).toBeInstanceOf(PutObjectCommand);
    expect(cmd.input).toMatchObject({
      Bucket: 'chats-bucket',
      Key: 'uploads/generate-images/u1/img.png',
      ContentType: 'image/png'
    });
    expect(stored).toEqual({
      url: 'https://cdn.example.com/uploads/generate-images/u1/img.png',
      mediaType: 'image/png',
      filename: 'img.png'
    });
  });

  it('signs presigned PUT URLs binding exact ContentType and ContentLength', async () => {
    h.getSignedUrl.mockResolvedValue('https://r2.signed.example/put');

    const directive = await prepareClientUpload('u1', {
      type: 'attachment',
      filename: 'clip.mp4',
      contentType: 'video/mp4',
      size: 2048
    });

    expect(directive).toEqual({
      strategy: 'presigned',
      pathname: expect.stringMatching(
        /^uploads\/attachments\/u1\/[0-9a-f-]+\.mp4$/
      ),
      uploadUrl: 'https://r2.signed.example/put',
      method: 'PUT',
      headers: { 'Content-Type': 'video/mp4' },
      publicUrl: expect.stringMatching(
        /^https:\/\/cdn\.example\.com\/uploads\/attachments\/u1\/[0-9a-f-]+\.mp4$/
      )
    });

    const [, cmd, opts] = h.getSignedUrl.mock.calls[0];
    expect(cmd).toBeInstanceOf(PutObjectCommand);
    expect(cmd.input).toMatchObject({
      Bucket: 'chats-bucket',
      ContentType: 'video/mp4',
      ContentLength: 2048
    });
    expect(opts).toEqual({ expiresIn: 900 });
  });

  it('routes uploadServerFile through R2 when STORAGE_PROVIDER=r2', async () => {
    h.send.mockResolvedValue({});

    const stored = await uploadServerFile({
      userId: 'u1',
      folder: 'generate-audios',
      data: new Uint8Array([1, 2, 3]),
      mediaType: 'audio/mpeg',
      ext: 'mp3'
    });

    expect(stored.url).toMatch(
      /^https:\/\/cdn\.example\.com\/uploads\/generate-audios\/u1\/[0-9a-f-]+\.mp3$/
    );
  });

  it('copies objects with a collision-free suffix and deletes single or batched keys', async () => {
    h.send.mockResolvedValue({});
    const storage = createS3Storage('r2');

    const copied = await storage.copy({
      sourceUrl: 'https://cdn.example.com/uploads/attachments/u1/data.csv',
      targetPathname: 'uploads/attachments/u2/data.csv'
    });

    const copyCmd = h.send.mock.calls[0][0];
    expect(copyCmd).toBeInstanceOf(CopyObjectCommand);
    expect(copyCmd.input.CopySource).toBe(
      'chats-bucket/uploads/attachments/u1/data.csv'
    );
    expect(copyCmd.input.Key).toMatch(
      /^uploads\/attachments\/u2\/data-[0-9a-f]{8}\.csv$/
    );
    expect(copied.url).toBe(`https://cdn.example.com/${copyCmd.input.Key}`);

    h.send.mockClear();
    await storage.delete('https://cdn.example.com/uploads/avatars/u1/a.png');
    expect(h.send.mock.calls[0][0]).toBeInstanceOf(DeleteObjectCommand);
    expect(h.send.mock.calls[0][0].input).toEqual({
      Bucket: 'chats-bucket',
      Key: 'uploads/avatars/u1/a.png'
    });

    h.send.mockClear();
    await storage.delete([
      'https://cdn.example.com/uploads/avatars/u1/a.png',
      'https://cdn.example.com/uploads/avatars/u1/b.png',
      'https://other.example.com/uploads/avatars/u1/ignored.png'
    ]);
    const batchCmd = h.send.mock.calls[0][0];
    expect(batchCmd).toBeInstanceOf(DeleteObjectsCommand);
    expect(batchCmd.input).toEqual({
      Bucket: 'chats-bucket',
      Delete: {
        Objects: [
          { Key: 'uploads/avatars/u1/a.png' },
          { Key: 'uploads/avatars/u1/b.png' }
        ],
        Quiet: true
      }
    });
  });

  it('validates ownership against S3_PUBLIC_URL for both R2 and AWS S3', () => {
    const r2 = createS3Storage('r2');
    expect(r2.isOwnUrl('https://cdn.example.com/uploads/a.png')).toBe(true);
    expect(r2.isOwnUrl('http://cdn.example.com/uploads/a.png')).toBe(false);
    expect(r2.isOwnUrl('https://evil.example.com/uploads/a.png')).toBe(false);

    h.env.S3_ENDPOINT = undefined;
    h.env.S3_REGION = 'us-east-1';
    h.env.S3_PUBLIC_URL = 'https://chats-bucket.s3.us-east-1.amazonaws.com';
    const aws = createS3Storage('s3');
    expect(
      aws.isOwnUrl(
        'https://chats-bucket.s3.us-east-1.amazonaws.com/uploads/a.png'
      )
    ).toBe(true);
  });

  it('requires S3_PUBLIC_URL for S3/R2 storage', async () => {
    h.env.S3_PUBLIC_URL = undefined;
    const r2 = createS3Storage('r2');
    await expect(
      r2.put({
        pathname: 'uploads/a.png',
        data: Buffer.from('x'),
        contentType: 'image/png'
      })
    ).rejects.toThrow('S3_PUBLIC_URL');
  });
});
