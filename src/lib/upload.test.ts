import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const h = vi.hoisted(() => ({
  vercelPut: vi.fn()
}));

vi.mock('@vercel/blob/client', () => ({ put: h.vercelPut }));

const {
  buildRandomFilename,
  buildStoragePathname,
  isUploadType,
  isUserOwnedPathname,
  maxSizeForPathname,
  parseStoragePathname,
  uploadFile,
  USER_UPLOAD_FOLDERS,
  validateUploadFile
} = await import('./upload');

describe('upload pathname helpers', () => {
  it('builds and parses canonical storage pathnames', () => {
    const pathname = buildStoragePathname({
      prefix: 'uploads',
      folder: 'attachments',
      userId: 'user-1',
      filename: 'abc.png'
    });
    expect(pathname).toBe('uploads/attachments/user-1/abc.png');
    expect(parseStoragePathname(`/${pathname}`, 'uploads')).toEqual({
      folder: 'attachments',
      userId: 'user-1',
      filename: 'abc.png'
    });

    const custom = buildStoragePathname({
      prefix: '/dev/media/',
      folder: 'avatars',
      userId: 'user-1',
      filename: 'a.png'
    });
    expect(custom).toBe('dev/media/avatars/user-1/a.png');
    expect(parseStoragePathname(`/${custom}`, 'dev/media')).toEqual({
      folder: 'avatars',
      userId: 'user-1',
      filename: 'a.png'
    });
  });

  it('rejects encoded separators and extra path segments', () => {
    expect(
      parseStoragePathname('/uploads/attachments/user-1/sub/file.png')
    ).toBeNull();
    expect(
      parseStoragePathname('/uploads/attachments/user-1%2Fuser-2/file.png')
    ).toBeNull();
    expect(
      parseStoragePathname('/uploads/attachments/user-1%5cfile.png')
    ).toBeNull();
  });

  it('checks ownership and optional folder restrictions', () => {
    expect(isUserOwnedPathname('/uploads/attachments/u1/a.png', 'u1')).toBe(
      true
    );
    expect(isUserOwnedPathname('/uploads/attachments/u2/a.png', 'u1')).toBe(
      false
    );
    expect(
      isUserOwnedPathname('/uploads/generate-images/u1/a.png', 'u1', {
        allowedFolders: USER_UPLOAD_FOLDERS
      })
    ).toBe(false);
    expect(
      isUserOwnedPathname('/uploads/avatars/u1/a.png', 'u1', {
        allowedFolders: USER_UPLOAD_FOLDERS
      })
    ).toBe(true);
  });

  it('generates sanitized random filenames', () => {
    expect(buildRandomFilename('photo.PNG')).toMatch(/^[0-9a-f-]+\.png$/);
    expect(buildRandomFilename('noext', 'image/webp')).toMatch(
      /^[0-9a-f-]+\.webp$/
    );
  });
});

describe('upload validation and limits', () => {
  it('recognizes upload types and video size ceilings', () => {
    expect(isUploadType('avatar')).toBe(true);
    expect(isUploadType('attachment')).toBe(true);
    expect(isUploadType('prompts')).toBe(true);
    expect(isUploadType('other')).toBe(false);

    expect(maxSizeForPathname('attachment', 'clip.mp4')).toBe(
      100 * 1024 * 1024
    );
    expect(maxSizeForPathname('attachment', 'photo.png')).toBe(
      10 * 1024 * 1024
    );
    expect(maxSizeForPathname('avatar', 'clip.mp4')).toBe(5 * 1024 * 1024);
  });

  it('validates file type and size against UPLOAD_CONFIG', () => {
    expect(
      validateUploadFile(
        { name: 'a.png', type: 'image/png', size: 1024 },
        'avatar'
      )
    ).toBeNull();
    expect(
      validateUploadFile(
        { name: 'a.pdf', type: 'application/pdf', size: 1024 },
        'avatar'
      )
    ).toContain('not an image');
    expect(
      validateUploadFile(
        { name: 'big.png', type: 'image/png', size: 6 * 1024 * 1024 },
        'prompts'
      )
    ).toContain('5MB');
    expect(
      validateUploadFile(
        { name: 'clip.mp4', type: 'video/mp4', size: 50 * 1024 * 1024 },
        'attachment'
      )
    ).toBeNull();
    // A spoofed `.mp4` filename on a non-video MIME type cannot claim the 100 MB video ceiling.
    expect(
      validateUploadFile(
        { name: 'fake.mp4', type: 'image/png', size: 20 * 1024 * 1024 },
        'attachment'
      )
    ).toContain('10 MB');
    // audio/webm stays under the 10 MB limit even though `.webm` can also be video.
    expect(
      validateUploadFile(
        { name: 'voice.webm', type: 'audio/webm', size: 20 * 1024 * 1024 },
        'attachment'
      )
    ).toContain('10 MB');
  });
});

describe('uploadFile', () => {
  beforeEach(() => {
    h.vercelPut.mockReset();
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('refuses invalid files before hitting /api/files/upload', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);

    const file = new File(['hello'], 'bad.exe', {
      type: 'application/x-msdownload'
    });
    const result = await uploadFile(file, { type: 'attachment' });

    expect(result).toEqual({
      error: 'bad.exe is not a kind of file a message can carry'
    });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('executes the vercel-blob direct-upload strategy', async () => {
    const fetchMock = vi.fn(async () =>
      Response.json({
        strategy: 'vercel-blob',
        pathname: 'uploads/avatars/u1/uuid.png',
        clientToken: 'vercel_blob_client_token'
      })
    );
    vi.stubGlobal('fetch', fetchMock);
    h.vercelPut.mockResolvedValue({
      url: 'https://store.public.blob.vercel-storage.com/uploads/avatars/u1/uuid.png',
      contentType: 'image/png'
    });

    const onProgress = vi.fn();
    const file = new File(['img'], 'avatar.png', { type: 'image/png' });
    const result = await uploadFile(file, { type: 'avatar', onProgress });

    expect(fetchMock).toHaveBeenCalledWith(
      '/api/files/upload',
      expect.objectContaining({
        method: 'POST',
        body: JSON.stringify({
          type: 'avatar',
          filename: 'avatar.png',
          contentType: 'image/png',
          size: 3
        })
      })
    );
    expect(h.vercelPut).toHaveBeenCalledWith(
      'uploads/avatars/u1/uuid.png',
      file,
      expect.objectContaining({
        access: 'public',
        token: 'vercel_blob_client_token',
        contentType: 'image/png',
        multipart: false
      })
    );
    expect(result).toEqual({
      url: 'https://store.public.blob.vercel-storage.com/uploads/avatars/u1/uuid.png',
      name: 'avatar.png',
      contentType: 'image/png'
    });
  });

  it('executes the presigned PUT direct-upload strategy with progress', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(async () =>
        Response.json({
          strategy: 'presigned',
          pathname: 'uploads/attachments/u1/uuid.png',
          uploadUrl: 'https://r2.example.com/presigned-put',
          method: 'PUT',
          headers: { 'Content-Type': 'image/png' },
          publicUrl: 'https://cdn.example.com/uploads/attachments/u1/uuid.png'
        })
      )
    );

    const openSpy = vi.fn();
    const headerSpy = vi.fn();
    class FakeXHR {
      status = 200;
      private listeners = new Map<string, Array<(e?: any) => void>>();
      upload = {
        addEventListener: (event: string, cb: (e: any) => void) => {
          const list = this.listeners.get(`upload:${event}`) ?? [];
          list.push(cb);
          this.listeners.set(`upload:${event}`, list);
        }
      };
      addEventListener(event: string, cb: (e?: any) => void) {
        const list = this.listeners.get(event) ?? [];
        list.push(cb);
        this.listeners.set(event, list);
      }
      open(method: string, url: string) {
        openSpy(method, url);
      }
      setRequestHeader(key: string, value: string) {
        headerSpy(key, value);
      }
      send() {
        for (const cb of this.listeners.get('upload:progress') ?? []) {
          cb({ lengthComputable: true, loaded: 5, total: 10 });
        }
        for (const cb of this.listeners.get('load') ?? []) {
          cb();
        }
      }
      abort() {}
    }
    vi.stubGlobal('XMLHttpRequest', FakeXHR);

    const progress: number[] = [];
    const file = new File(['0123456789'], 'pic.png', { type: 'image/png' });
    const result = await uploadFile(file, {
      type: 'attachment',
      onProgress: pct => progress.push(pct)
    });

    expect(openSpy).toHaveBeenCalledWith(
      'PUT',
      'https://r2.example.com/presigned-put'
    );
    expect(headerSpy).toHaveBeenCalledWith('Content-Type', 'image/png');
    expect(progress).toEqual([50, 100]);
    expect(result).toEqual({
      url: 'https://cdn.example.com/uploads/attachments/u1/uuid.png',
      name: 'pic.png',
      contentType: 'image/png'
    });
  });
});
