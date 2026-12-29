import '@tanstack/react-start/server-only';

import {
  CopyObjectCommand,
  DeleteObjectCommand,
  DeleteObjectsCommand,
  PutObjectCommand,
  S3Client
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';

import { env } from '@/lib/env';
import { type StorageAdapter } from '@/lib/storage';
import { generateUUID } from '@/lib/utils';

/** Presigned PUT URLs stay valid long enough for large video uploads. */
const PRESIGN_TTL_SECONDS = 15 * 60;
const DELETE_BATCH_SIZE = 1000;

/** URL-encode each segment of an S3 key while preserving `/` separators. */
function encodeS3Key(key: string): string {
  return key
    .split('/')
    .map(segment => encodeURIComponent(segment))
    .join('/');
}

/** Append a short random suffix before the extension so copies never collide. */
function withRandomSuffix(pathname: string): string {
  const slash = pathname.lastIndexOf('/');
  const dir = slash >= 0 ? pathname.slice(0, slash + 1) : '';
  const name = slash >= 0 ? pathname.slice(slash + 1) : pathname;
  const dot = name.lastIndexOf('.');
  const suffix = generateUUID().slice(0, 8);
  return dot > 0
    ? `${dir}${name.slice(0, dot)}-${suffix}${name.slice(dot)}`
    : `${dir}${name}-${suffix}`;
}

function keyToPublicUrl(publicOrigin: string, key: string): string {
  return `${publicOrigin}/${encodeS3Key(key)}`;
}

function urlToKey(publicOrigin: string, url: string): string | null {
  try {
    const parsed = new URL(url);
    if (parsed.protocol !== 'https:' || parsed.origin !== publicOrigin) {
      return null;
    }
    const raw = parsed.pathname.slice(1);
    return raw ? decodeURIComponent(raw) : null;
  } catch {
    return null;
  }
}

function resolveS3Config(id: 's3' | 'r2') {
  const bucket = env.S3_BUCKET;
  const accessKeyId = env.S3_ACCESS_KEY_ID;
  const secretAccessKey = env.S3_SECRET_ACCESS_KEY;
  const endpoint = env.S3_ENDPOINT;
  const region =
    env.S3_REGION ?? (id === 'r2' || endpoint ? 'auto' : undefined);

  if (!bucket || !accessKeyId || !secretAccessKey) {
    throw new Error(
      'S3 storage requires S3_BUCKET, S3_ACCESS_KEY_ID, and S3_SECRET_ACCESS_KEY'
    );
  }
  if (id === 'r2' && !endpoint) {
    throw new Error(
      'Cloudflare R2 requires S3_ENDPOINT (https://<account-id>.r2.cloudflarestorage.com)'
    );
  }
  if (!region) {
    throw new Error('AWS S3 storage requires S3_REGION');
  }

  const configuredPublicUrl = env.S3_PUBLIC_URL;
  if (!configuredPublicUrl) {
    throw new Error(
      'S3_PUBLIC_URL is required for S3/R2 storage (e.g. https://pub-xxx.r2.dev, https://cdn.example.com, or https://<bucket>.s3.<region>.amazonaws.com)'
    );
  }
  const publicOrigin = new URL(configuredPublicUrl).origin;

  const client = new S3Client({
    region,
    endpoint,
    forcePathStyle: env.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId, secretAccessKey },
    // AWS SDK v3 defaults to `WHEN_SUPPORTED`, which injects CRC32 checksum
    // headers into presigned PutObject URLs and causes browser PUTs to
    // Cloudflare R2 to fail. `WHEN_REQUIRED` keeps required checksums (e.g.
    // DeleteObjects) while keeping presigned PUT URLs clean.
    requestChecksumCalculation: 'WHEN_REQUIRED',
    responseChecksumValidation: 'WHEN_REQUIRED'
  });

  return { client, bucket, publicOrigin };
}

/**
 * S3-compatible storage adapter built on the standard AWS SDK (`@aws-sdk/client-s3`
 * and `@aws-sdk/s3-request-presigner`). Works with Cloudflare R2, AWS S3, MinIO,
 * and other S3-compatible object stores.
 */
export function createS3Storage(id: 's3' | 'r2' = 's3'): StorageAdapter {
  let resolved: ReturnType<typeof resolveS3Config> | null = null;
  const config = () => (resolved ??= resolveS3Config(id));

  return {
    id,

    async put({ pathname, data, contentType }) {
      const { client, bucket, publicOrigin } = config();
      const body = Buffer.isBuffer(data) ? data : Buffer.from(data);

      await client.send(
        new PutObjectCommand({
          Bucket: bucket,
          Key: pathname,
          Body: body,
          ContentType: contentType
        })
      );

      const filename = pathname.split('/').pop() ?? pathname;
      return {
        url: keyToPublicUrl(publicOrigin, pathname),
        mediaType: contentType,
        filename
      };
    },

    async copy({ sourceUrl, targetPathname }) {
      const { client, bucket, publicOrigin } = config();
      const sourceKey = urlToKey(publicOrigin, sourceUrl);
      if (!sourceKey) {
        throw new Error('Source URL does not belong to this storage bucket');
      }

      const key = withRandomSuffix(targetPathname);
      await client.send(
        new CopyObjectCommand({
          Bucket: bucket,
          Key: key,
          CopySource: `${bucket}/${encodeS3Key(sourceKey)}`
        })
      );

      return { url: keyToPublicUrl(publicOrigin, key) };
    },

    async delete(urls) {
      const { client, bucket, publicOrigin } = config();
      const list = Array.isArray(urls) ? urls : [urls];
      const keys = list
        .map(url => urlToKey(publicOrigin, url))
        .filter((key): key is string => Boolean(key));
      if (keys.length === 0) return;

      if (keys.length === 1) {
        await client.send(
          new DeleteObjectCommand({
            Bucket: bucket,
            Key: keys[0]
          })
        );
        return;
      }

      for (let i = 0; i < keys.length; i += DELETE_BATCH_SIZE) {
        const chunk = keys.slice(i, i + DELETE_BATCH_SIZE);
        await client.send(
          new DeleteObjectsCommand({
            Bucket: bucket,
            Delete: {
              Objects: chunk.map(Key => ({ Key })),
              Quiet: true
            }
          })
        );
      }
    },

    isOwnUrl(url) {
      try {
        const { publicOrigin } = config();
        const parsed = new URL(url);
        return parsed.protocol === 'https:' && parsed.origin === publicOrigin;
      } catch {
        return false;
      }
    },

    async prepareClientUpload({ pathname, contentType, size }) {
      const { client, bucket, publicOrigin } = config();

      // Bind exact ContentType and ContentLength into the presigned URL so S3
      // and R2 reject mismatched MIME types or oversized payloads at upload time.
      const uploadUrl = await getSignedUrl(
        client,
        new PutObjectCommand({
          Bucket: bucket,
          Key: pathname,
          ContentType: contentType,
          ContentLength: size
        }),
        { expiresIn: PRESIGN_TTL_SECONDS }
      );

      return {
        strategy: 'presigned',
        pathname,
        uploadUrl,
        method: 'PUT',
        headers: { 'Content-Type': contentType },
        publicUrl: keyToPublicUrl(publicOrigin, pathname)
      };
    }
  };
}
