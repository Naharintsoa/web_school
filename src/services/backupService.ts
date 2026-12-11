import { apiFetch } from './api/client';

export interface BackupSummary {
  counts: Record<string, number>;
  fileCount: number;
  createdAt: string;
}

export interface BackupInfo {
  id: string;
  filename: string;
  kind: 'manual' | 'imported' | 'auto-before-restore';
  created_at: string;
  created_by: string | null;
  size_bytes: string | number;
  sha256: string;
  app_version: string | null;
  schema_version: number;
  format_version: number;
  summary: BackupSummary;
}

export interface BackupHistoryEntry {
  id: string;
  occurred_at: string;
  action: 'create' | 'import' | 'download' | 'restore' | 'delete';
  backup_id: string | null;
  filename: string | null;
  performed_by: string | null;
  status: 'success' | 'failed' | 'partial';
  details: string | null;
}

export interface RestoreResult {
  safetyBackup: BackupInfo;
  restoredAt: string;
  filesRestored: boolean;
}

export const RESTORE_CONFIRMATION = 'RESTAURER';

export const listBackups = () => apiFetch<BackupInfo[]>('/backups');
export const getBackupHistory = () => apiFetch<BackupHistoryEntry[]>('/backups/history');
export const createBackup = () => apiFetch<BackupInfo>('/backups', { method: 'POST' });
export const deleteBackup = (id: string) => apiFetch<void>(`/backups/${id}`, { method: 'DELETE' });

export const importBackup = (file: File) =>
  apiFetch<BackupInfo>('/backups/import', {
    method: 'POST',
    headers: { 'Content-Type': 'application/octet-stream', 'X-Filename': encodeURIComponent(file.name) },
    body: file,
  });

export const restoreBackup = (id: string, password: string) =>
  apiFetch<RestoreResult>(`/backups/${id}/restore`, {
    method: 'POST',
    body: JSON.stringify({ password, confirmation: RESTORE_CONFIRMATION }),
  });

export async function downloadBackup(backup: BackupInfo): Promise<void> {
  const base = import.meta.env.VITE_API_URL ?? '';
  const response = await fetch(`${base}/api/backups/${backup.id}/download`, { credentials: 'include' });
  if (!response.ok) {
    const error = await response.json().catch(() => ({ message: 'Téléchargement impossible.' }));
    throw new Error(error.message);
  }
  const url = URL.createObjectURL(await response.blob());
  const link = document.createElement('a');
  link.href = url;
  link.download = backup.filename;
  link.click();
  URL.revokeObjectURL(url);
}
