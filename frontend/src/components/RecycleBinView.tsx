import Icons from './Icons';
import { formatBytes, formatDate } from '../utils/formatters';
import type { RecycleBinItem } from '../types';

interface RecycleBinViewProps {
  items: RecycleBinItem[];
  isLoading: boolean;
  isSubmitting: boolean;
  error: string;
  onRefresh: () => void;
  onRestore: (itemId: string) => void;
  onDelete: (itemId: string) => void;
  onEmpty: () => void;
}

export default function RecycleBinView({
  items,
  isLoading,
  isSubmitting,
  error,
  onRefresh,
  onRestore,
  onDelete,
  onEmpty
}: RecycleBinViewProps) {
  const handleEmpty = () => {
    if (items.length && window.confirm(`Permanently delete all ${items.length} items in the recycle bin?`)) {
      onEmpty();
    }
  };

  const handleDelete = (item: RecycleBinItem) => {
    if (window.confirm(`Permanently delete "${item.name}"? This cannot be undone.`)) {
      onDelete(item.id);
    }
  };

  return (
    <div aria-busy={isLoading || isSubmitting}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1 sm:mb-5">
        <h1 id="recycle-bin-title" className="text-base font-medium text-slate-800">
          Recycle bin
        </h1>
        <div className="flex shrink-0 items-center gap-2">
          <span className="text-xs text-slate-500">
            {items.length} {items.length === 1 ? 'item' : 'items'}
          </span>
          <button
            type="button"
            onClick={onRefresh}
            disabled={isLoading || isSubmitting}
            aria-label="Refresh recycle bin"
            title="Refresh"
            className="rounded-full p-2 text-slate-600 hover:bg-slate-200/70 disabled:opacity-50"
          >
            <Icons.Refresh />
          </button>
          <button
            type="button"
            onClick={handleEmpty}
            disabled={!items.length || isLoading || isSubmitting}
            className="rounded-full px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
          >
            Empty recycle bin
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="mb-3 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
          {error}
        </p>
      )}

      <section
        aria-labelledby="recycle-bin-title"
        aria-busy={isLoading || isSubmitting}
        className="flex max-h-[calc(100dvh-15rem)] min-h-[280px] flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 sm:max-h-[calc(100dvh-11rem)]"
      >
        <div className="hidden grid-cols-[minmax(0,1fr)_150px_100px_176px] items-center border-b border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-500 md:grid">
          <span>Name</span>
          <span>Deleted</span>
          <span>File size</span>
          <span>Actions</span>
        </div>

        {isLoading ? (
          <div className="flex min-h-60 flex-1 items-center justify-center gap-2 text-sm text-slate-500">
            <Icons.Spinner />
            Loading recycle bin…
          </div>
        ) : items.length === 0 ? (
          <div className="flex min-h-64 flex-1 flex-col items-center justify-center px-6 py-12 text-center">
            <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-700">
              <Icons.Trash />
            </span>
            <h2 className="mt-4 text-base font-medium text-slate-800">Recycle bin is empty</h2>
            <p className="mt-1 max-w-sm text-sm text-slate-500">
              Deleted files will appear here until they are restored or permanently removed.
            </p>
          </div>
        ) : (
          <div className="file-list-scroll" role="region" aria-label="Recycle bin items" tabIndex={0}>
            <ul aria-label="Deleted files">
              {items.map((item) => (
                <li
                  key={item.id}
                  className="grid grid-cols-1 items-center gap-2 border-b border-slate-100 px-3 py-2.5 transition-colors last:border-b-0 hover:bg-slate-50 md:grid-cols-[minmax(0,1fr)_150px_100px_176px] md:px-4"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center">
                      {item.isDirectory ? <Icons.Folder /> : <Icons.File />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-medium text-slate-800" title={item.name}>
                        {item.name}
                      </p>
                      <p className="truncate text-xs text-slate-500" title={item.originalPath}>
                        {item.originalPath}
                      </p>
                      <p className="mt-0.5 text-xs text-slate-500 md:hidden">
                        Deleted {formatDate(item.deletedAt)}
                        {item.size !== null ? ` · ${formatBytes(item.size)}` : ''}
                      </p>
                    </div>
                  </div>
                  <span className="hidden truncate text-xs text-slate-600 md:block">
                    {formatDate(item.deletedAt)}
                  </span>
                  <span className="hidden text-xs tabular-nums text-slate-600 md:block">
                    {item.isDirectory ? '—' : formatBytes(item.size)}
                  </span>
                  <div className="flex flex-wrap items-center gap-2 pl-11 md:pl-0">
                    <button
                      type="button"
                      onClick={() => onRestore(item.id)}
                      disabled={isSubmitting}
                      className="rounded-lg border border-slate-200 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                    >
                      Restore
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(item)}
                      disabled={isSubmitting}
                      className="rounded-lg px-3 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50 disabled:opacity-50"
                    >
                      Delete permanently
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
