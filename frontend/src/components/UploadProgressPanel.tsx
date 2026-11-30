import Icons from './Icons';
import { formatBytes } from '../utils/formatters';
import type { UploadJob } from '../types';

interface UploadProgressPanelProps {
  jobs: UploadJob[];
  isOpen: boolean;
  isCollapsed: boolean;
  onToggleCollapse: () => void;
  onDismiss: () => void;
  onRetry: (jobId: string) => void;
  onAddFiles: () => void;
}

export default function UploadProgressPanel({
  jobs,
  isOpen,
  isCollapsed,
  onToggleCollapse,
  onDismiss,
  onRetry,
  onAddFiles
}: UploadProgressPanelProps) {
  if (!isOpen || jobs.length === 0) return null;

  const activeJob = jobs.find((job) => job.status === 'uploading');
  const queuedCount = jobs.filter((job) => job.status === 'queued').length;
  const errorCount = jobs.filter((job) => job.status === 'error').length;
  const canDismiss = !activeJob && queuedCount === 0;
  const title = activeJob
    ? `Uploading ${activeJob.files.length} ${activeJob.files.length === 1 ? 'file' : 'files'}`
    : queuedCount > 0
      ? `${queuedCount} upload ${queuedCount === 1 ? 'batch' : 'batches'} queued`
      : errorCount > 0
        ? `${errorCount} upload ${errorCount === 1 ? 'failed' : 'failures'}`
        : 'Uploads complete';

  return (
    <section
      aria-label="Upload queue"
      className="fixed bottom-4 left-4 z-40 w-[min(440px,calc(100vw-2rem))] overflow-hidden rounded-xl border border-slate-200 bg-white shadow-2xl"
    >
      <div className="flex items-center gap-3 border-b border-slate-100 px-4 py-3">
        <span className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-full ${
          activeJob
            ? 'bg-blue-50 text-blue-700'
            : errorCount > 0
              ? 'bg-rose-50 text-rose-700'
              : 'bg-emerald-50 text-emerald-700'
        }`}>
          {activeJob ? <Icons.Upload /> : errorCount > 0 ? <Icons.Close /> : <Icons.Check />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-medium text-slate-800">{title}</p>
          <p className="truncate text-xs text-slate-500">
            {activeJob
              ? activeJob.stats.total > 0
                ? `${activeJob.stats.percent}% · ${formatBytes(activeJob.stats.loaded)} of ${formatBytes(activeJob.stats.total)}`
                : `${queuedCount} waiting`
              : `${jobs.length} ${jobs.length === 1 ? 'batch' : 'batches'} · ${queuedCount} waiting`}
          </p>
        </div>
        <button
          type="button"
          onClick={onAddFiles}
          aria-label="Add files to upload queue"
          title="Add files"
          className="rounded-full p-2 text-blue-700 hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Icons.Plus className="h-4 w-4" />
        </button>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={isCollapsed ? 'Expand upload queue' : 'Collapse upload queue'}
          aria-expanded={!isCollapsed}
          className="rounded-full p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Icons.ChevronDown className={`h-4 w-4 transition-transform ${isCollapsed ? 'rotate-180' : ''}`} />
        </button>
        {canDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Clear upload queue"
            className="rounded-full p-2 text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            <Icons.Close className="h-4 w-4" />
          </button>
        )}
      </div>

      {!isCollapsed && (
        <ul className="max-h-[min(55vh,360px)] space-y-3 overflow-y-auto p-3">
          {jobs.map((job, index) => {
            const totalBytes = job.files.reduce((total, file) => total + file.size, 0);
            const isUploading = job.status === 'uploading';
            const statusLabel = {
              queued: 'Queued',
              uploading: 'Uploading',
              complete: 'Complete',
              error: 'Failed'
            }[job.status];

            return (
              <li key={job.id} className="rounded-lg border border-slate-200 p-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-xs font-semibold text-slate-700">
                      Batch {index + 1} · {job.files.length} {job.files.length === 1 ? 'file' : 'files'}
                    </p>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      My files
                      {job.target.path ? ` / ${job.target.path}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 rounded-full px-2 py-1 text-[11px] font-medium ${
                    job.status === 'error'
                      ? 'bg-rose-50 text-rose-700'
                      : job.status === 'complete'
                        ? 'bg-emerald-50 text-emerald-700'
                        : isUploading
                          ? 'bg-blue-50 text-blue-700'
                          : 'bg-slate-100 text-slate-600'
                  }`}>
                    {statusLabel}
                  </span>
                </div>

                <ul className="mt-2 space-y-1">
                  {job.files.slice(0, 3).map((file, fileIndex) => (
                    <li
                      key={`${file.name}-${file.size}-${fileIndex}`}
                      className="flex min-w-0 items-center justify-between gap-3 text-xs"
                    >
                      <span className="truncate text-slate-700" title={file.name}>{file.name}</span>
                      <span className="shrink-0 tabular-nums text-slate-500">{formatBytes(file.size)}</span>
                    </li>
                  ))}
                  {job.files.length > 3 && (
                    <li className="text-xs text-slate-500">and {job.files.length - 3} more</li>
                  )}
                </ul>

                {isUploading && (
                  <div className="mt-3">
                    <div
                      role="progressbar"
                      aria-label={`Upload batch ${index + 1} progress`}
                      aria-valuemin={0}
                      aria-valuemax={100}
                      aria-valuenow={job.stats.total > 0 ? job.stats.percent : undefined}
                      aria-valuetext={job.stats.total > 0 ? undefined : 'Upload in progress'}
                      className="h-1.5 overflow-hidden rounded-full bg-blue-100"
                    >
                      <div
                        className={`h-full rounded-full bg-blue-600 transition-[width] ${
                          job.stats.total === 0 ? 'w-1/3 animate-pulse' : ''
                        }`}
                        style={job.stats.total > 0 ? { width: `${job.stats.percent}%` } : undefined}
                      />
                    </div>
                    <p className="mt-1 text-right text-[11px] tabular-nums text-slate-500">
                      {job.stats.total > 0
                        ? `${job.stats.percent}% · ${formatBytes(job.stats.loaded)} of ${formatBytes(job.stats.total)}`
                        : `${formatBytes(totalBytes)} total`}
                    </p>
                  </div>
                )}

                {job.status === 'error' && (
                  <div className="mt-2 flex items-start justify-between gap-3">
                    <p role="alert" className="min-w-0 text-xs text-rose-700">{job.error}</p>
                    <button
                      type="button"
                      onClick={() => onRetry(job.id)}
                      className="shrink-0 rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800 hover:bg-blue-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                    >
                      Retry
                    </button>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
