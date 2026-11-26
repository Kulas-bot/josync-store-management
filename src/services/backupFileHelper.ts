import { Directory, File, Paths } from 'expo-file-system';
import {
  backupService,
  BackupTableCounts,
  buildBackupFileName,
  JoSyncBackupPayload,
  parseAndValidateBackup,
} from './backupService';

const BACKUP_DIR_NAME = 'josync_backups';
const RECOVERY_FILE_NAME = 'recovery_before_restore.json';
const META_FILE_NAME = 'last_backup_meta.json';

export interface LastBackupMetadata {
  createdAt: string;
  createdAtPH: string;
  fileName: string;
}

export interface RecoveryBackupInfo {
  exists: boolean;
  createdAt?: string;
  createdAtPH?: string;
  counts?: BackupTableCounts;
}

export interface ExportBackupResult {
  cancelled: boolean;
  fileName?: string;
  createdAtPH?: string;
  counts?: BackupTableCounts;
}

export interface PickBackupResult {
  cancelled: boolean;
  fileName?: string;
  payload?: JoSyncBackupPayload;
}

function getBackupDirectory(): Directory {
  const dir = new Directory(Paths.document, BACKUP_DIR_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

function isUserCancellationError(error: unknown): boolean {
  const msg = (error instanceof Error ? error.message : String(error ?? '')).toLowerCase();
  return (
    msg.includes('cancel') ||
    msg.includes('dismiss') ||
    msg.includes('abort') ||
    msg.includes('no directory selected') ||
    msg.includes('no file selected')
  );
}

export const backupFileHelper = {
  /**
   * Exports a full JoSync backup JSON file to a user-selected folder outside
   * the application's private storage using the native OS folder picker.
   */
  async exportBackupToExternalFolder(): Promise<ExportBackupResult> {
    const payload = await backupService.createBackupPayload();
    const fileName = buildBackupFileName(new Date(payload.createdAt));
    const jsonText = JSON.stringify(payload, null, 2);

    let targetDir: Awaited<ReturnType<typeof Directory.pickDirectoryAsync>>;
    try {
      targetDir = await Directory.pickDirectoryAsync();
    } catch (err) {
      if (isUserCancellationError(err)) {
        return { cancelled: true };
      }
      throw new Error('Could not open folder picker. Please try again.');
    }

    try {
      const exportedFile = targetDir.createFile(fileName, 'application/json');
      exportedFile.write(jsonText);
    } catch (err: any) {
      throw new Error(
        err?.message
          ? `Could not save backup file to the selected folder: ${err.message}`
          : 'Could not save backup file to the selected folder. Please choose another folder such as Downloads or Documents.'
      );
    }

    // Record last backup timestamp in app document metadata
    try {
      const dir = getBackupDirectory();
      const metaFile = new File(dir, META_FILE_NAME);
      if (!metaFile.exists) {
        metaFile.create({ overwrite: true });
      }
      const meta: LastBackupMetadata = {
        createdAt: payload.createdAt,
        createdAtPH: payload.createdAtPH,
        fileName,
      };
      metaFile.write(JSON.stringify(meta));
    } catch (metaErr) {
      console.warn('[Backup] Could not save backup metadata:', metaErr);
    }

    return {
      cancelled: false,
      fileName,
      createdAtPH: payload.createdAtPH,
      counts: payload.counts,
    };
  },

  /**
   * Opens the native OS file picker, reads the selected file, and validates it
   * before showing the Restore confirmation dialog.
   */
  async pickAndValidateBackupFile(): Promise<PickBackupResult> {
    let pickedResult: Awaited<ReturnType<typeof File.pickFileAsync>>;
    try {
      pickedResult = await File.pickFileAsync();
    } catch (err) {
      if (isUserCancellationError(err)) {
        return { cancelled: true };
      }
      throw new Error('Could not open file picker. Please try again.');
    }

    const rawPicked = Array.isArray(pickedResult) ? pickedResult[0] : pickedResult;
    if (!rawPicked) {
      return { cancelled: true };
    }
    const pickedFile = new File(rawPicked.uri);

    let rawText: string;
    try {
      rawText = await pickedFile.text();
    } catch {
      throw new Error('Could not read the selected file. Please choose a valid JoSync backup file.');
    }

    const validation = parseAndValidateBackup(rawText);
    if (!validation.valid) {
      throw new Error(validation.error);
    }

    return {
      cancelled: false,
      fileName: pickedFile.name || 'Selected backup file',
      payload: validation.payload,
    };
  },

  /**
   * Saves a local recovery snapshot of the current database before restoring.
   */
  async saveRecoverySnapshot(snapshot: JoSyncBackupPayload): Promise<void> {
    const dir = getBackupDirectory();
    const recoveryFile = new File(dir, RECOVERY_FILE_NAME);
    if (!recoveryFile.exists) {
      recoveryFile.create({ overwrite: true });
    }
    recoveryFile.write(JSON.stringify(snapshot));
  },

  /**
   * Restores a validated backup payload after automatically saving a recovery
   * backup of the current database.
   */
  async restoreValidatedBackup(
    payload: JoSyncBackupPayload
  ): Promise<{ restoredCounts: BackupTableCounts }> {
    return await backupService.restoreBackupPayload(payload, {
      onCreateRecoveryBackup: async (currentSnapshot) => {
        await this.saveRecoverySnapshot(currentSnapshot);
      },
    });
  },

  /**
   * Checks whether an automatic pre-restore recovery backup exists on disk.
   */
  async getRecoveryBackupInfo(): Promise<RecoveryBackupInfo> {
    try {
      const dir = getBackupDirectory();
      const recoveryFile = new File(dir, RECOVERY_FILE_NAME);
      if (!recoveryFile.exists) {
        return { exists: false };
      }
      const rawText = await recoveryFile.text();
      const validation = parseAndValidateBackup(rawText);
      if (!validation.valid) {
        return { exists: false };
      }
      return {
        exists: true,
        createdAt: validation.payload.createdAt,
        createdAtPH: validation.payload.createdAtPH,
        counts: validation.payload.counts,
      };
    } catch {
      return { exists: false };
    }
  },

  /**
   * Restores the automatic pre-restore recovery backup.
   */
  async restoreFromRecoveryBackup(): Promise<{ restoredCounts: BackupTableCounts }> {
    const dir = getBackupDirectory();
    const recoveryFile = new File(dir, RECOVERY_FILE_NAME);
    if (!recoveryFile.exists) {
      throw new Error('No recovery backup is available.');
    }
    const rawText = await recoveryFile.text();
    const validation = parseAndValidateBackup(rawText);
    if (!validation.valid) {
      throw new Error('The recovery backup file is invalid or damaged.');
    }
    return await backupService.restoreBackupPayload(validation.payload);
  },

  /**
   * Reads metadata of the most recent user-exported backup, if any.
   */
  async getLastBackupMetadata(): Promise<LastBackupMetadata | null> {
    try {
      const dir = getBackupDirectory();
      const metaFile = new File(dir, META_FILE_NAME);
      if (!metaFile.exists) {
        return null;
      }
      const rawText = await metaFile.text();
      const parsed = JSON.parse(rawText) as LastBackupMetadata;
      if (parsed && parsed.createdAtPH && parsed.fileName) {
        return parsed;
      }
      return null;
    } catch {
      return null;
    }
  },
};
