/**
 * Google Drive "app data" folder: a private, hidden folder only NutriChat can see. We keep one
 * file there, the latest backup. Plain REST calls; the access token comes from Google sign-in.
 */

export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.appdata';
export const BACKUP_FILE_NAME = 'nutrichat-backup.json';

const FILES = 'https://www.googleapis.com/drive/v3/files';
const UPLOAD = 'https://www.googleapis.com/upload/drive/v3/files';

export interface DriveBackupFile {
  id: string;
  /** ISO time Drive last changed the file. */
  modifiedTime: string;
  /** Bytes, when Drive reports it. */
  size: number | null;
}

export class DriveError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'DriveError';
  }
}

async function check(res: Response, what: string): Promise<Response> {
  if (res.ok) return res;
  let detail = '';
  try {
    const body = (await res.json()) as { error?: { message?: string } };
    detail = body.error?.message ?? '';
  } catch {
    // not JSON; the status is enough
  }
  const reason =
    res.status === 401
      ? 'Google sign-in expired.'
      : res.status === 403
        ? 'Google Drive refused access. Sign out and sign in again, and allow Drive access.'
        : res.status === 507 || /quota|storage/i.test(detail)
          ? 'Your Google Drive is full.'
          : `Google Drive error ${res.status}.`;
  throw new DriveError(res.status, `Could not ${what}. ${reason}${detail ? ` (${detail})` : ''}`);
}

const auth = (token: string) => ({ Authorization: `Bearer ${token}` });

/** The newest backup in this account's NutriChat folder, or null if there is none. */
export async function findDriveBackup(token: string): Promise<DriveBackupFile | null> {
  const q = encodeURIComponent(`name='${BACKUP_FILE_NAME}' and trashed=false`);
  const res = await check(
    await fetch(
      `${FILES}?spaces=appDataFolder&q=${q}&orderBy=modifiedTime%20desc&pageSize=1&fields=files(id,modifiedTime,size)`,
      { headers: auth(token) },
    ),
    'check Google Drive',
  );
  const body = (await res.json()) as {
    files?: { id: string; modifiedTime: string; size?: string }[];
  };
  const f = body.files?.[0];
  return f
    ? { id: f.id, modifiedTime: f.modifiedTime, size: f.size ? Number(f.size) : null }
    : null;
}

/**
 * Saves the backup text to Drive, replacing `existingId` if given. Uses a resumable upload so
 * backups with photos (many MB) work too.
 */
export async function uploadDriveBackup(
  token: string,
  text: string,
  existingId: string | null,
): Promise<DriveBackupFile> {
  const fields = 'fields=id,modifiedTime,size';
  const start = await check(
    await fetch(
      existingId
        ? `${UPLOAD}/${existingId}?uploadType=resumable&${fields}`
        : `${UPLOAD}?uploadType=resumable&${fields}`,
      {
        method: existingId ? 'PATCH' : 'POST',
        headers: {
          ...auth(token),
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': 'application/json',
        },
        body: JSON.stringify(
          existingId
            ? {}
            : { name: BACKUP_FILE_NAME, parents: ['appDataFolder'], mimeType: 'application/json' },
        ),
      },
    ),
    'start the upload',
  );
  const session = start.headers.get('Location') ?? start.headers.get('location');
  if (!session) throw new DriveError(0, 'Could not start the upload. Google Drive gave no link.');

  const res = await check(
    await fetch(session, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: text,
    }),
    'upload the backup',
  );
  const f = (await res.json()) as { id: string; modifiedTime?: string; size?: string };
  return {
    id: f.id,
    modifiedTime: f.modifiedTime ?? new Date().toISOString(),
    size: f.size ? Number(f.size) : null,
  };
}

/** Downloads a backup's text. */
export async function downloadDriveBackup(token: string, id: string): Promise<string> {
  const res = await check(
    await fetch(`${FILES}/${id}?alt=media`, { headers: auth(token) }),
    'download the backup',
  );
  return res.text();
}

/** Daily automatic backups: how long to wait after the last one. */
export const AUTO_BACKUP_EVERY_MS = 20 * 60 * 60 * 1000;
/** Clock differences between phone and Google that still count as "the same backup". */
const SAME_BACKUP_SLACK_MS = 2 * 60 * 1000;

/**
 * Decides what an automatic backup should do.
 * - `wait`: backed up recently.
 * - `conflict`: Drive has a backup this phone didn't make (another phone, or a fresh install
 *   before restoring). Never overwrite that automatically.
 * - `backup`: go ahead.
 */
export function autoBackupDecision(input: {
  now: Date;
  lastBackupAt: string | null;
  drive: DriveBackupFile | null;
}): 'wait' | 'conflict' | 'backup' {
  const last = input.lastBackupAt ? Date.parse(input.lastBackupAt) : null;
  if (input.drive) {
    const onDrive = Date.parse(input.drive.modifiedTime);
    if (last === null || onDrive > last + SAME_BACKUP_SLACK_MS) return 'conflict';
  }
  if (last !== null && input.now.getTime() - last < AUTO_BACKUP_EVERY_MS) return 'wait';
  return 'backup';
}

/** Whether an automatic backup is due at all (checked before asking Drive anything). */
export function autoBackupDue(now: Date, lastBackupAt: string | null): boolean {
  return lastBackupAt === null || now.getTime() - Date.parse(lastBackupAt) >= AUTO_BACKUP_EVERY_MS;
}
