import { memo, useEffect, useRef, useState } from 'react';
import Icons from './Icons';
import { formatBytes, formatDate } from '../utils/formatters';
import type { FileItem, Pagination, StorageLocationId, SystemStats } from '../types';

interface NewActionDropdownProps {
  onOpenUpload: () => void;
  onOpenMkdir: () => void;
}

export function NewActionDropdown({ onOpenUpload, onOpenMkdir }: NewActionDropdownProps) {
  const [isOpen, setIsOpen] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!isOpen) return;

    const closeOnOutsideClick = (event: MouseEvent) => {
      if (event.target instanceof Node && !dropdownRef.current?.contains(event.target)) {
        setIsOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setIsOpen(false);
    };

    document.addEventListener('mousedown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('mousedown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [isOpen]);

  return (
    <div ref={dropdownRef} className="relative">
      <button
        type="button"
        aria-expanded={isOpen}
        onClick={() => setIsOpen((open) => !open)}
        className="flex h-14 w-full items-center gap-3 rounded-2xl bg-white px-5 text-sm font-medium text-slate-700 shadow-[0_1px_3px_rgba(60,64,67,.3),0_1px_2px_rgba(60,64,67,.15)] transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
      >
        <Icons.Plus className="h-6 w-6 text-blue-700" />
        <span>New</span>
        <Icons.ChevronDown className="ml-auto h-4 w-4 text-slate-500" />
      </button>
      {isOpen && (
        <div className="absolute left-0 right-0 top-full z-30 mt-2 rounded-xl border border-slate-200 bg-white p-1.5 shadow-xl">
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onOpenUpload();
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-blue-50"
          >
            <Icons.Upload className="h-5 w-5 text-slate-500" />
            Upload files
          </button>
          <button
            type="button"
            onClick={() => {
              setIsOpen(false);
              onOpenMkdir();
            }}
            className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-left text-sm text-slate-700 hover:bg-blue-50"
          >
            <Icons.FolderPlus className="h-5 w-5 text-slate-500" />
            New folder
          </button>
        </div>
      )}
    </div>
  );
}

interface LeftLocationsContentProps {
  stats: SystemStats | null;
  activeConnectionId: StorageLocationId;
  isRecycleBinOpen: boolean;
  onSelectConnection: (connectionId: StorageLocationId) => void;
  onOpenUpload: () => void;
  onOpenMkdir: () => void;
  onOpenRecycleBin: () => void;
}

export const LeftLocationsContent = memo(function LeftLocationsContent({
  stats,
  activeConnectionId,
  isRecycleBinOpen,
  onSelectConnection,
  onOpenUpload,
  onOpenMkdir,
  onOpenRecycleBin
}: LeftLocationsContentProps) {
  const storage = stats?.storage;
  const usedPercent = Math.min(100, Math.max(0, storage?.usedPercent ?? 0));

  return (
    <div className="flex h-full flex-col gap-6">
      {!isRecycleBinOpen && (
        <NewActionDropdown
          onOpenUpload={onOpenUpload}
          onOpenMkdir={onOpenMkdir}
        />
      )}

      <nav aria-label="Drive navigation" className="space-y-5">
        <section>
          <h2 className="mb-2 px-4 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
            My Drive
          </h2>
          <button
            type="button"
            aria-current={activeConnectionId === 'local' && !isRecycleBinOpen ? 'page' : undefined}
            onClick={() => onSelectConnection('local')}
            className={`flex w-full items-center gap-4 rounded-r-full px-4 py-2.5 text-left text-sm transition focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              activeConnectionId === 'local' && !isRecycleBinOpen
                ? 'bg-blue-100 font-semibold text-slate-900'
                : 'text-slate-700 hover:bg-slate-200/70'
            }`}
          >
            <Icons.Home className="h-5 w-5" />
            <span>My files</span>
          </button>
          <button
            type="button"
            aria-current={isRecycleBinOpen ? 'page' : undefined}
            onClick={onOpenRecycleBin}
            className={`mt-1 flex w-full items-center gap-4 rounded-r-full px-4 py-2.5 text-left text-sm transition hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
              isRecycleBinOpen ? 'bg-blue-100 font-semibold text-slate-900' : 'text-slate-700'
            }`}
          >
            <Icons.Trash />
            <span>Recycle bin</span>
          </button>
        </section>

      </nav>

      <section aria-labelledby="storage-heading" className="mt-auto px-4 pb-2">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="storage-heading" className="text-xs font-medium text-slate-600">Storage</h2>
          <span className="text-[11px] text-slate-500">Local</span>
        </div>
        {storage?.totalBytes != null ? (
          <>
            <div
              role="progressbar"
              aria-label="Storage used"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={usedPercent}
              className="h-1.5 overflow-hidden rounded-full bg-slate-300"
            >
              <div className="h-full rounded-full bg-blue-600" style={{ width: `${usedPercent}%` }} />
            </div>
            <p className="mt-2 text-[11px] leading-4 text-slate-500">
              {formatBytes(storage.usedBytes)} of {formatBytes(storage.totalBytes)} used
            </p>
          </>
        ) : (
          <p className="text-[11px] leading-4 text-slate-500">
            {storage?.type ?? 'Storage usage unavailable.'}
          </p>
        )}
      </section>
    </div>
  );
});

interface RightInspectorContentProps {
  stats: SystemStats | null;
  pagination: Pagination;
  selectedItems: FileItem[];
  currentPath: string;
  activeConnectionId: StorageLocationId;
  onShare: (item: FileItem) => void;
  onRename: (item: FileItem) => void;
  onDelete: (item: FileItem) => void;
  onBulkDelete: () => void;
}

export const RightInspectorContent = memo(function RightInspectorContent({
  stats,
  pagination,
  selectedItems,
  currentPath,
  activeConnectionId,
  onShare,
  onRename,
  onDelete,
  onBulkDelete
}: RightInspectorContentProps) {
  const selectedItem = selectedItems.length === 1 ? selectedItems[0] : null;
  const pathParts = currentPath.split('/').filter(Boolean);
  const folderName = pathParts[pathParts.length - 1] ?? 'My files';

  return (
    <div className="space-y-5">
      <section aria-labelledby="details-heading">
        <h2 id="details-heading" className="text-sm font-semibold text-slate-900">
          {selectedItem ? 'File details' : selectedItems.length ? 'Selection details' : 'Details'}
        </h2>
        {selectedItem ? (
          <div className="mt-4">
            <div className="flex h-32 items-center justify-center rounded-xl bg-slate-100">
              {selectedItem.isDirectory
                ? <Icons.Folder className="h-14 w-14 text-blue-600" />
                : <Icons.File className="h-14 w-14 text-blue-600" />}
            </div>
            <p className="mt-4 break-all text-sm font-medium text-slate-900">{selectedItem.name}</p>
            <dl className="mt-4 space-y-3 border-t border-slate-200 pt-4 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Type</dt>
                <dd className="text-slate-800">{selectedItem.isDirectory ? 'Folder' : 'File'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Size</dt>
                <dd className="text-slate-800">{selectedItem.isDirectory ? '—' : formatBytes(selectedItem.size)}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Modified</dt>
                <dd className="text-right text-slate-800">{formatDate(selectedItem.modified)}</dd>
              </div>
              <div>
                <dt className="mb-1 text-slate-500">Location</dt>
                <dd className="break-all text-slate-800">/{selectedItem.relativePath}</dd>
              </div>
            </dl>
            <div className="mt-5 grid grid-cols-2 gap-2">
              {!selectedItem.isDirectory && (
                <a
                  href={`/api/download?connectionId=${encodeURIComponent(activeConnectionId)}&path=${encodeURIComponent(selectedItem.relativePath)}`}
                  className="inline-flex items-center justify-center gap-2 rounded-full bg-blue-100 px-3 py-2 text-xs font-medium text-blue-800 hover:bg-blue-200"
                >
                  <Icons.Download className="h-4 w-4" />
                  Download
                </a>
              )}
              <button type="button" onClick={() => onShare(selectedItem)} className="rounded-full bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200">
                Share
              </button>
              <button type="button" onClick={() => onRename(selectedItem)} className="rounded-full bg-slate-100 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-200">
                Rename
              </button>
              <button type="button" onClick={() => onDelete(selectedItem)} className="rounded-full bg-slate-100 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-50">
                Delete
              </button>
            </div>
          </div>
        ) : selectedItems.length > 1 ? (
          <div className="mt-4">
            <p className="text-2xl font-semibold text-slate-900">{selectedItems.length.toLocaleString()}</p>
            <p className="text-sm text-slate-500">items selected</p>
            <p className="mt-4 text-xs text-slate-600">
              Total size: {formatBytes(selectedItems.reduce((total, item) => total + (item.size ?? 0), 0))}
            </p>
            <button type="button" onClick={onBulkDelete} className="mt-4 w-full rounded-full bg-rose-50 px-3 py-2 text-xs font-medium text-rose-700 hover:bg-rose-100">
              Delete selected items
            </button>
          </div>
        ) : (
          <div className="mt-4 space-y-4">
            <p className="break-all text-sm font-medium text-slate-900">{folderName}</p>
            <dl className="space-y-3 border-t border-slate-200 pt-4 text-xs">
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Items</dt>
                <dd className="text-slate-800">{pagination.totalItems.toLocaleString()}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Active shared links</dt>
                <dd className="text-slate-800">{stats?.counts.activeShareLinks ?? '—'}</dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="text-slate-500">Location</dt>
                <dd className="text-slate-800">My Drive</dd>
              </div>
            </dl>
          </div>
        )}
      </section>
    </div>
  );
});
