import {
  autoBackupDecision,
  autoBackupDue,
  BACKUP_FILE_NAME,
  DriveError,
  downloadDriveBackup,
  findDriveBackup,
  uploadDriveBackup,
} from '@/features/google/drive';

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });

const fetchMock = jest.fn();
beforeEach(() => {
  fetchMock.mockReset();
  globalThis.fetch = fetchMock as unknown as typeof fetch;
});

describe('Drive calls', () => {
  it('finds the backup in the private app folder', async () => {
    fetchMock.mockResolvedValueOnce(
      json({ files: [{ id: 'f1', modifiedTime: '2026-12-01T10:00:00Z', size: '2048' }] }),
    );
    expect(await findDriveBackup('tok')).toEqual({
      id: 'f1',
      modifiedTime: '2026-12-01T10:00:00Z',
      size: 2048,
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toContain('spaces=appDataFolder');
    expect(decodeURIComponent(url)).toContain(`name='${BACKUP_FILE_NAME}'`);
    expect(init.headers.Authorization).toBe('Bearer tok');
  });

  it('returns null when there is no backup yet', async () => {
    fetchMock.mockResolvedValueOnce(json({ files: [] }));
    expect(await findDriveBackup('tok')).toBeNull();
  });

  it('creates a new backup with a resumable upload into appDataFolder', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { Location: 'https://upload/session1' } }),
      )
      .mockResolvedValueOnce(json({ id: 'new', modifiedTime: '2026-12-01T11:00:00Z' }));
    const f = await uploadDriveBackup('tok', '{"a":1}', null);
    expect(f.id).toBe('new');
    const [startUrl, start] = fetchMock.mock.calls[0]!;
    expect(start.method).toBe('POST');
    expect(startUrl).toContain('uploadType=resumable');
    expect(JSON.parse(start.body)).toMatchObject({ parents: ['appDataFolder'] });
    const [putUrl, put] = fetchMock.mock.calls[1]!;
    expect(putUrl).toBe('https://upload/session1');
    expect(put).toMatchObject({ method: 'PUT', body: '{"a":1}' });
  });

  it('replaces the existing backup instead of adding another', async () => {
    fetchMock
      .mockResolvedValueOnce(
        new Response(null, { status: 200, headers: { Location: 'https://upload/s2' } }),
      )
      .mockResolvedValueOnce(json({ id: 'f1' }));
    await uploadDriveBackup('tok', 'x', 'f1');
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(init.method).toBe('PATCH');
    expect(url).toContain('/files/f1?');
    expect(JSON.parse(init.body)).toEqual({});
  });

  it('turns HTTP errors into plain messages with the status', async () => {
    fetchMock.mockResolvedValueOnce(json({ error: { message: 'bad' } }, { status: 401 }));
    const err = await downloadDriveBackup('tok', 'f1').catch((e: unknown) => e);
    expect(err).toBeInstanceOf(DriveError);
    expect((err as DriveError).status).toBe(401);
    expect((err as Error).message).toMatch(/sign-in expired/);
    expect((err as Error).message).not.toMatch(/—/);
  });
});

describe('automatic backup rules', () => {
  const now = new Date('2026-12-02T09:00:00Z');
  const drive = (modifiedTime: string) => ({ id: 'f', modifiedTime, size: null });

  it('is due when never backed up or after 20 hours', () => {
    expect(autoBackupDue(now, null)).toBe(true);
    expect(autoBackupDue(now, '2026-12-01T12:00:00Z')).toBe(true);
    expect(autoBackupDue(now, '2026-12-02T08:00:00Z')).toBe(false);
  });

  it('backs up when Drive holds our own last backup, or nothing', () => {
    expect(autoBackupDecision({ now, lastBackupAt: null, drive: null })).toBe('backup');
    expect(
      autoBackupDecision({
        now,
        lastBackupAt: '2026-12-01T08:00:00Z',
        drive: drive('2026-12-01T08:00:30Z'),
      }),
    ).toBe('backup');
  });

  it('never overwrites a backup this phone did not make', () => {
    // Fresh install that has not restored yet.
    expect(
      autoBackupDecision({ now, lastBackupAt: null, drive: drive('2026-11-30T08:00:00Z') }),
    ).toBe('conflict');
    // Another phone backed up later than we did.
    expect(
      autoBackupDecision({
        now,
        lastBackupAt: '2026-12-01T08:00:00Z',
        drive: drive('2026-12-01T20:00:00Z'),
      }),
    ).toBe('conflict');
  });

  it('waits when the last backup is recent', () => {
    expect(
      autoBackupDecision({
        now,
        lastBackupAt: '2026-12-02T07:00:00Z',
        drive: drive('2026-12-02T07:00:00Z'),
      }),
    ).toBe('wait');
  });
});
