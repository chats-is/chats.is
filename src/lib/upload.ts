import {
  type Attachment,
  type ClientUploadDirective,
  type Result,
  type StorageFolder,
  type UploadType
} from '@/types';
import { UPLOAD_CONFIG } from '@/lib/constant';
import { generateUUID } from '@/lib/utils';

const VIDEO_EXTENSIONS = ['.mp4', '.mov', '.webm'];
const MULTIPART_THRESHOLD_BYTES = 5 * 1024 * 1024;

/** All folders reserved for browser uploads (`avatars`, `attachments`, `prompts`). */
export const USER_UPLOAD_FOLDERS: readonly string[] = Object.values(
  UPLOAD_CONFIG
).map(config => config.folder);

export function isUploadType(value: unknown): value is UploadType {
  return typeof value === 'string' && value in UPLOAD_CONFIG;
}

/**
 * The ceiling for one file. Video attachments get the larger allowance;
 * everything else gets the ordinary limit for its upload type. When
 * `contentType` is known, it takes precedence over the filename extension so a
 * spoofed `.mp4` name cannot bypass the non-video ceiling and `audio/webm`
 * stays under the audio limit.
 */
export function maxSizeForPathname(
  type: UploadType,
  pathname: string,
  contentType?: string
): number {
  const config = UPLOAD_CONFIG[type];
  if (!('videoMaxSize' in config)) return config.maxSize;

  const isVideo = contentType
    ? contentType.startsWith('video/')
    : VIDEO_EXTENSIONS.some(ext => pathname.toLowerCase().endsWith(ext));
  return isVideo ? config.videoMaxSize : config.maxSize;
}

/**
 * Client-side pre-flight check against `UPLOAD_CONFIG`: MIME type and size
 * ceiling. Returns a user-facing refusal message, or `null` when valid.
 *
 * The server enforces the same rules before issuing an upload directive; this
 * check only avoids a round trip and reports a readable reason up front.
 */
export function validateUploadFile(
  file: Pick<File, 'name' | 'type' | 'size'>,
  type: UploadType
): string | null {
  const allowedTypes: readonly string[] = UPLOAD_CONFIG[type].allowedTypes;
  if (!allowedTypes.includes(file.type)) {
    return type === 'attachment'
      ? `${file.name} is not a kind of file a message can carry`
      : `${file.name} is not an image that can be used here`;
  }

  const limit = maxSizeForPathname(type, file.name, file.type);
  if (file.size > limit) {
    const mb = limit / 1024 / 1024;
    return type === 'attachment'
      ? `${file.name} is larger than ${mb} MB, the most one file can be`
      : `Image must be ${mb}MB or smaller`;
  }

  return null;
}

/** Pick a safe extension from a filename (falling back to MIME type) and pair it with a UUID. */
export function buildRandomFilename(
  filename: string,
  contentType?: string
): string {
  const trimmed = filename.trim();
  const rawExt = trimmed.includes('.')
    ? trimmed.slice(trimmed.lastIndexOf('.') + 1)
    : (contentType?.split('/')[1] ?? 'bin');
  const safeExt = rawExt.toLowerCase().replace(/[^a-z0-9]/g, '') || 'bin';
  return `${generateUUID()}.${safeExt}`;
}

/**
 * Canonical storage key for every user upload and server-generated media file:
 * `{STORAGE_PREFIX}/{folder}/{userId}/{filename}`.
 *
 * Joined with `'/'` rather than `path.join`: this is an object-storage key,
 * not a filesystem path — `path.join` emits backslashes on Windows and causes
 * `@vercel/nft` to trace the project root into serverless bundles.
 */
export function buildStoragePathname(args: {
  prefix?: string;
  folder: StorageFolder;
  userId: string;
  filename: string;
}): string {
  const prefix = (args.prefix ?? 'uploads').replace(/^\/+|\/+$/g, '');
  return [prefix, args.folder, args.userId, args.filename]
    .filter(Boolean)
    .join('/');
}

/**
 * Parse a stored URL's pathname back into `{ folder, userId, filename }`, or
 * `null` if it does not match `{prefix}/{folder}/{userId}/{filename}` or
 * contains encoded path separators (`%2F` / `%5C`).
 */
export function parseStoragePathname(
  pathname: string,
  prefix = 'uploads'
): { folder: string; userId: string; filename: string } | null {
  if (/%2f|%5c/i.test(pathname)) return null;

  const trimmed = prefix.replace(/^\/+|\/+$/g, '');
  const expected = trimmed ? `/${trimmed}/` : '/';
  if (!pathname.startsWith(expected)) return null;

  const [folder, userId, filename, ...rest] = pathname
    .slice(expected.length)
    .split('/');
  if (!folder || !userId || !filename || rest.length > 0) return null;

  return { folder, userId, filename };
}

/**
 * Whether `pathname` belongs to `userId` under the canonical key shape —
 * optionally restricted to a subset of folders (e.g. `USER_UPLOAD_FOLDERS`).
 */
export function isUserOwnedPathname(
  pathname: string,
  userId: string,
  options?: { prefix?: string; allowedFolders?: readonly string[] }
): boolean {
  const parsed = parseStoragePathname(pathname, options?.prefix);
  if (!parsed || parsed.userId !== userId) return false;
  if (
    options?.allowedFolders &&
    !options.allowedFolders.includes(parsed.folder)
  ) {
    return false;
  }
  return true;
}

/** Upload bytes straight to a presigned PUT URL with progress and abort support. */
function putPresigned(
  file: File,
  directive: Extract<ClientUploadDirective, { strategy: 'presigned' }>,
  options: {
    onProgress?: (percentage: number) => void;
    abortSignal?: AbortSignal;
  }
): Promise<Attachment> {
  return new Promise((resolve, reject) => {
    if (options.abortSignal?.aborted) {
      reject(new DOMException('Upload aborted', 'AbortError'));
      return;
    }

    const xhr = new XMLHttpRequest();
    const onAbort = () => xhr.abort();
    options.abortSignal?.addEventListener('abort', onAbort, { once: true });

    const cleanup = () => {
      options.abortSignal?.removeEventListener('abort', onAbort);
    };

    xhr.upload.addEventListener('progress', event => {
      if (event.lengthComputable && event.total > 0) {
        options.onProgress?.(Math.round((event.loaded / event.total) * 100));
      }
    });

    xhr.addEventListener('load', () => {
      cleanup();
      if (xhr.status >= 200 && xhr.status < 300) {
        options.onProgress?.(100);
        resolve({
          url: directive.publicUrl,
          name: file.name,
          contentType: file.type
        });
      } else {
        reject(new Error(`Upload failed (${xhr.status})`));
      }
    });

    xhr.addEventListener('error', () => {
      cleanup();
      reject(new Error('Upload failed'));
    });

    xhr.addEventListener('abort', () => {
      cleanup();
      reject(new DOMException('Upload aborted', 'AbortError'));
    });

    xhr.open(directive.method, directive.uploadUrl);
    for (const [key, value] of Object.entries(directive.headers)) {
      xhr.setRequestHeader(key, value);
    }
    xhr.send(file);
  });
}

/**
 * Browser direct-upload entry point.
 *
 * File bytes go straight from the browser to the active object storage — never
 * through the app server (Vercel caps function bodies at 4.5 MB, which rules
 * out video and most audio). `POST /api/files/upload` checks the session,
 * validates the file metadata, generates the canonical storage path, and
 * returns a backend-agnostic directive (`vercel-blob` token or standard
 * `presigned` PUT URL) that this function executes transparently.
 */
export async function uploadFile(
  file: File,
  options: {
    type?: UploadType;
    /** Called as the upload advances, with how much of it is done (0–100). */
    onProgress?: (percentage: number) => void;
    abortSignal?: AbortSignal;
  } = {}
): Promise<Attachment | Result> {
  const type = options.type ?? 'attachment';
  const validationError = validateUploadFile(file, type);
  if (validationError) {
    return { error: validationError };
  }

  try {
    const prepareRes = await fetch('/api/files/upload', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        type,
        filename: file.name,
        contentType: file.type,
        size: file.size
      }),
      signal: options.abortSignal
    });

    if (!prepareRes.ok) {
      const body = (await prepareRes.json().catch(() => null)) as {
        error?: string;
      } | null;
      return { error: body?.error || 'Upload failed' };
    }

    const directive = (await prepareRes.json()) as ClientUploadDirective;

    if (directive.strategy === 'presigned') {
      return await putPresigned(file, directive, options);
    }

    // Loaded on demand so switching away from Vercel Blob later keeps its
    // client SDK out of the active upload path.
    const { put } = await import('@vercel/blob/client');
    const blob = await put(directive.pathname, file, {
      access: 'public',
      token: directive.clientToken,
      contentType: file.type,
      multipart: file.size > MULTIPART_THRESHOLD_BYTES,
      abortSignal: options.abortSignal,
      ...(options.onProgress && {
        onUploadProgress: ({ percentage }) => options.onProgress?.(percentage)
      })
    });

    return {
      url: blob.url,
      name: file.name,
      contentType: blob.contentType || file.type
    };
  } catch (error) {
    return { error: (error as Error).message || 'Upload failed' };
  }
}

/** Delete a file previously uploaded by the current user. */
export async function deleteFile(url: string) {
  const res = await fetch(`/api/files?url=${encodeURIComponent(url)}`, {
    method: 'DELETE'
  });

  if (!res.ok) {
    const result = (await res.json().catch(() => null)) as {
      error?: string;
    } | null;
    return { error: result?.error || 'Delete failed' };
  }
}
