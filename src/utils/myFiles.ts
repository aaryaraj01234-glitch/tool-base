import { SavedFileRecord, ToolCategoryId } from '../types';

const ONE_HOUR_MS = 60 * 60 * 1000;

export function createSavedFile(params: {
  blob: Blob;
  fileName: string;
  toolId: string;
  toolName: string;
  category: ToolCategoryId;
}): SavedFileRecord {
  const now = Date.now();
  const downloadUrl = URL.createObjectURL(params.blob);
  return {
    id: `${now}-${Math.random().toString(36).slice(2, 8)}`,
    fileName: params.fileName,
    toolId: params.toolId,
    toolName: params.toolName,
    category: params.category,
    sizeBytes: params.blob.size,
    mimeType: params.blob.type || 'application/octet-stream',
    createdAt: now,
    expiresAt: now + ONE_HOUR_MS,
    downloadUrl,
  };
}

export function triggerDownload(url: string, fileName: string) {
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
  return `${(bytes / Math.pow(k, i)).toFixed(i === 0 ? 0 : 1)} ${sizes[i]}`;
}

export function formatTimeRemaining(expiresAt: number): string {
  const diffMs = Math.max(0, expiresAt - Date.now());
  const mins = Math.ceil(diffMs / 60000);
  if (mins <= 0) return 'Expired';
  return `${mins}m left`;
}
