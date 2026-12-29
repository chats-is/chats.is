import '@tanstack/react-start/server-only';

import { copy, del, put } from '@vercel/blob';
import { generateClientTokenFromReadWriteToken } from '@vercel/blob/client';

import { env } from '@/lib/env';
import { type StorageAdapter } from '@/lib/storage';

/** Short-lived client upload tokens stay valid long enough for large videos. */
const CLIENT_TOKEN_TTL_MS = 15 * 60 * 1000;

/**
 * Vercel Blob storage adapter — the single server module that speaks directly
 * to `@vercel/blob`. Switching to another provider (S3, Cloudflare R2, OSS,
 * etc.) means adding a sibling adapter and selecting it in `src/lib/storage.ts`.
 */
export function createVercelBlobStorage(): StorageAdapter {
  return {
    id: 'vercel-blob',

    async put({ pathname, data, contentType }) {
      const body = Buffer.isBuffer(data) ? data : Buffer.from(data);
      const blob = await put(pathname, body, {
        access: 'public',
        contentType,
        addRandomSuffix: false
      });

      const filename = pathname.split('/').pop() ?? pathname;
      return {
        url: blob.url,
        mediaType: blob.contentType || contentType,
        filename
      };
    },

    async copy({ sourceUrl, targetPathname }) {
      const copied = await copy(sourceUrl, targetPathname, {
        access: 'public',
        addRandomSuffix: true
      });
      return { url: copied.url };
    },

    async delete(urls) {
      await del(urls);
    },

    isOwnUrl(url) {
      try {
        const parsed = new URL(url);
        if (
          parsed.protocol !== 'https:' ||
          !parsed.hostname.endsWith('.public.blob.vercel-storage.com')
        ) {
          return false;
        }

        // The store id is the fourth segment of `BLOB_READ_WRITE_TOKEN`, and
        // the store answers at that id's subdomain — matching the SDK's own rule.
        const [, , , storeId = ''] = (env.BLOB_READ_WRITE_TOKEN ?? '').split(
          '_'
        );
        if (!storeId) return true;

        return (
          parsed.hostname ===
          `${storeId.toLowerCase()}.public.blob.vercel-storage.com`
        );
      } catch {
        return false;
      }
    },

    async prepareClientUpload({ pathname, maxSize, allowedContentTypes }) {
      if (!env.BLOB_READ_WRITE_TOKEN) {
        throw new Error('BLOB_READ_WRITE_TOKEN is required for vercel-blob');
      }
      const clientToken = await generateClientTokenFromReadWriteToken({
        token: env.BLOB_READ_WRITE_TOKEN,
        pathname,
        allowedContentTypes,
        maximumSizeInBytes: maxSize,
        addRandomSuffix: true,
        validUntil: Date.now() + CLIENT_TOKEN_TTL_MS
      });

      return {
        strategy: 'vercel-blob',
        pathname,
        clientToken
      };
    }
  };
}
