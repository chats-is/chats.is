import { z } from 'zod';

import { type UPLOAD_CONFIG } from '@/lib/constant';

/** Storage backends this app knows how to talk to. `'s3'` and `'r2'` share the
 *  AWS SDK S3-compatible adapter (`src/lib/storage-s3.ts`). */
export const storageProviderIdSchema = z.enum(['vercel-blob', 's3', 'r2']);
export type StorageProviderId = z.infer<typeof storageProviderIdSchema>;

/** Kinds of browser-initiated uploads (validated against `UPLOAD_CONFIG`). */
export type UploadType = keyof typeof UPLOAD_CONFIG;

/** Folders for server-generated media written directly by the backend. */
export type GeneratedMediaKind =
  'generate-images' | 'generate-videos' | 'generate-audios';

/** Every storage folder under `{STORAGE_PREFIX}/{folder}/{userId}/{file}`. */
export type StorageFolder =
  (typeof UPLOAD_CONFIG)[UploadType]['folder'] | GeneratedMediaKind;

/** What a server upload returns: where it lives, its MIME type, and name. */
export type StoredFile = {
  url: string;
  mediaType: string;
  filename: string;
};

/**
 * Request body sent by the browser to `POST /api/files/upload` to negotiate a
 * direct-to-storage upload. The server checks the session, type, MIME and
 * ceiling, generates the storage pathname itself, and hands back a strategy
 * directive for the active storage adapter.
 */
export const clientUploadRequestSchema = z.object({
  type: z.enum(['avatar', 'attachment', 'prompts']),
  filename: z.string().trim().min(1).max(255),
  contentType: z.string().trim().min(1).max(255),
  size: z.number().int().nonnegative()
});
export type ClientUploadRequest = z.infer<typeof clientUploadRequestSchema>;

/**
 * What `POST /api/files/upload` returns so the browser can upload straight to
 * the active object storage without routing file bytes through the app server.
 *
 * - `vercel-blob`: short-lived client token for `@vercel/blob/client`'s `put`.
 * - `presigned`: standard HTTP presigned PUT URL (for S3, Cloudflare R2, OSS,
 *   etc.), uploaded via XHR with progress and cancellation support.
 */
export type ClientUploadDirective =
  | {
      strategy: 'vercel-blob';
      pathname: string;
      clientToken: string;
    }
  | {
      strategy: 'presigned';
      pathname: string;
      uploadUrl: string;
      method: 'PUT';
      headers: Record<string, string>;
      publicUrl: string;
    };
