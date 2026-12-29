import '@tanstack/react-start/server-only';

import {
  type ClientUploadDirective,
  type ClientUploadRequest,
  type StorageFolder,
  type StorageProviderId,
  type StoredFile,
  type UploadType
} from '@/types';
import { UPLOAD_CONFIG } from '@/lib/constant';
import { env } from '@/lib/env';
import { createS3Storage } from '@/lib/storage-s3';
import { createVercelBlobStorage } from '@/lib/storage-vercel-blob';
import {
  buildRandomFilename,
  buildStoragePathname,
  isUserOwnedPathname,
  maxSizeForPathname,
  parseStoragePathname,
  USER_UPLOAD_FOLDERS
} from '@/lib/upload';
import { PublicError } from '@/server/public-error';

/**
 * What every object-storage backend implements so both browser direct uploads
 * and server-side uploads share one contract. Adding a new backend (e.g.
 * Cloudflare R2 or AWS S3) is one sibling adapter module and a case in
 * `getStorage()`.
 */
export interface StorageAdapter {
  readonly id: StorageProviderId;

  /** Write a server-held buffer under `pathname` and return its public URL. */
  put: (input: {
    pathname: string;
    data: Buffer | Uint8Array;
    contentType: string;
  }) => Promise<StoredFile>;

  /** Copy an existing object in this store to `targetPathname`. */
  copy: (input: {
    sourceUrl: string;
    targetPathname: string;
  }) => Promise<{ url: string }>;

  /** Delete one or more stored URLs. */
  delete: (urls: string | string[]) => Promise<void>;

  /** Whether `url` lives in this installation's own storage backend. */
  isOwnUrl: (url: string) => boolean;

  /** Issue a short-lived browser direct-upload directive for `pathname`. */
  prepareClientUpload: (input: {
    pathname: string;
    contentType: string;
    size: number;
    maxSize: number;
    allowedContentTypes: string[];
    userId: string;
    type: UploadType;
  }) => Promise<ClientUploadDirective>;
}

const adapters = new Map<StorageProviderId, StorageAdapter>();

const storagePrefix = () => env.STORAGE_PREFIX ?? 'uploads';

/** Active storage adapter, resolved from `STORAGE_PROVIDER`. */
export function getStorage(): StorageAdapter {
  const id: StorageProviderId = env.STORAGE_PROVIDER ?? 'vercel-blob';
  let adapter = adapters.get(id);
  if (!adapter) {
    switch (id) {
      case 'vercel-blob':
        adapter = createVercelBlobStorage();
        break;
      case 's3':
      case 'r2':
        adapter = createS3Storage(id);
        break;
      default:
        throw new PublicError(`Unknown storage provider: ${id as string}`);
    }
    adapters.set(id, adapter);
  }
  return adapter;
}

/**
 * Server-side upload entry point.
 *
 * Used by backend generators (images, videos, speech) and any server code that
 * writes bytes directly to object storage. Shares the exact same canonical
 * pathname convention and active `StorageAdapter` as browser direct uploads.
 */
export async function uploadServerFile(args: {
  userId: string;
  folder: StorageFolder;
  data: Buffer | Uint8Array;
  mediaType: string;
  ext: string;
}): Promise<StoredFile> {
  const filename = buildRandomFilename(`.${args.ext}`, args.mediaType);
  const pathname = buildStoragePathname({
    prefix: storagePrefix(),
    folder: args.folder,
    userId: args.userId,
    filename
  });

  return await getStorage().put({
    pathname,
    data: args.data,
    contentType: args.mediaType
  });
}

/**
 * Server half of the browser direct-upload entry point (`POST /api/files/upload`).
 *
 * Enforces allowed MIME types and size ceilings against `UPLOAD_CONFIG`,
 * constructs the canonical `{prefix}/{folder}/{userId}/{uuid}.{ext}` key on
 * the server (never trusting a client-supplied path), and delegates credential
 * issuance to the active `StorageAdapter`.
 */
export async function prepareClientUpload(
  userId: string,
  request: ClientUploadRequest
): Promise<ClientUploadDirective> {
  const config = UPLOAD_CONFIG[request.type];
  const allowedContentTypes: string[] = [...config.allowedTypes];

  if (!allowedContentTypes.includes(request.contentType)) {
    throw new PublicError('Unsupported file type');
  }

  const filename = buildRandomFilename(request.filename, request.contentType);
  const pathname = buildStoragePathname({
    prefix: storagePrefix(),
    folder: config.folder,
    userId,
    filename
  });
  const maxSize = maxSizeForPathname(
    request.type,
    pathname,
    request.contentType
  );

  if (request.size > maxSize) {
    throw new PublicError(
      `File is larger than the ${maxSize / 1024 / 1024} MB limit`
    );
  }

  return await getStorage().prepareClientUpload({
    pathname,
    contentType: request.contentType,
    size: request.size,
    maxSize,
    allowedContentTypes,
    userId,
    type: request.type
  });
}

/** Copy an existing stored file into `userId`'s target folder. */
export async function copyStoredFile(args: {
  sourceUrl: string;
  folder: StorageFolder;
  userId: string;
  filename: string;
}): Promise<string> {
  const targetPathname = buildStoragePathname({
    prefix: storagePrefix(),
    folder: args.folder,
    userId: args.userId,
    filename: args.filename
  });
  const copied = await getStorage().copy({
    sourceUrl: args.sourceUrl,
    targetPathname
  });
  return copied.url;
}

/** Remove one or more files from the active storage backend. */
export async function deleteStoredFiles(urls: string | string[]) {
  await getStorage().delete(urls);
}

/** Whether `url` lives in this installation's own storage backend. */
export function isOwnStorageUrl(url: string): boolean {
  return getStorage().isOwnUrl(url);
}

/**
 * Whether `url` is a file of `userId`'s in this install's storage (any folder:
 * browser uploads and server-generated media alike).
 */
export function isUserOwnedFile(url: string, userId: string): boolean {
  if (!isOwnStorageUrl(url)) return false;
  return isUserOwnedPathname(new URL(url).pathname, userId, {
    prefix: storagePrefix()
  });
}

/**
 * Whether `url` is a browser-uploaded file of `userId`'s (restricted to
 * `UPLOAD_CONFIG` folders — used by `DELETE /api/files`).
 */
export function isUserOwnedUpload(url: string, userId: string): boolean {
  if (!isOwnStorageUrl(url)) return false;
  return isUserOwnedPathname(new URL(url).pathname, userId, {
    prefix: storagePrefix(),
    allowedFolders: USER_UPLOAD_FOLDERS
  });
}

/**
 * The userId embedded in `url`'s canonical storage path, or `null` if `url` is
 * not one of this install's stored files.
 */
export function ownerOfStorageUrl(url: string): string | null {
  if (!isOwnStorageUrl(url)) return null;
  return (
    parseStoragePathname(new URL(url).pathname, storagePrefix())?.userId ?? null
  );
}
