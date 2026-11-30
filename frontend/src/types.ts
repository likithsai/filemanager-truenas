export type ActiveModal =
  | 'mkdir'
  | 'rename'
  | 'delete'
  | 'bulk-delete'
  | 'share'
  | null;

export type StorageLocationId = 'local';

export interface FileItem {
  name: string;
  relativePath: string;
  isDirectory: boolean;
  size: number | null;
  modified: number;
  shareToken: string | null;
}

export interface Pagination {
  page: number;
  limit: number;
  totalItems: number;
  totalPages: number;
}

export interface StorageStats {
  type: string;
  target?: string;
  totalBytes: number | null;
  freeBytes: number | null;
  usedBytes: number | null;
  usedPercent: number | null;
}

export interface SystemStats {
  storage: StorageStats;
  counts: {
    currentFolderItems: number | null;
    activeShareLinks: number;
  };
  cache: {
    redisConnected: boolean;
    directoryCached: boolean;
  };
}

export interface UploadStats {
  percent: number;
  loaded: number;
  total: number;
}

export type UploadJobStatus = 'queued' | 'uploading' | 'complete' | 'error';

export interface UploadTarget {
  connectionId: StorageLocationId;
  path: string;
}

export interface UploadJob {
  id: string;
  files: File[];
  target: UploadTarget;
  status: UploadJobStatus;
  stats: UploadStats;
  error: string;
}

export interface RecycleBinItem {
  id: string;
  name: string;
  originalPath: string;
  isDirectory: boolean;
  size: number | null;
  modifiedAt: number;
  deletedAt: number;
}

export interface FileListResponse {
  currentPath: string;
  items: FileItem[];
  pagination: Pagination;
}

export interface ApiErrorResponse {
  error?: string;
}

export interface AuthUser {
  id: string;
  username: string;
  role: 'admin' | 'user';
}
