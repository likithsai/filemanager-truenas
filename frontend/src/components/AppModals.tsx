import React from 'react';
import Icons from './Icons';
import type { FileBrowserResult } from '../hooks/useFileBrowser';

const fieldClassName =
  'w-full rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-800 outline-none transition placeholder:text-slate-400 focus:border-blue-400 focus:ring-4 focus:ring-blue-100 disabled:bg-slate-50';
const primaryButtonClassName =
  'inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 focus-visible:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50';
const secondaryButtonClassName =
  'inline-flex items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 disabled:cursor-not-allowed disabled:opacity-50';
const labelClassName = 'mb-1.5 block text-xs font-semibold text-slate-700';

export default function AppModals({ state, actions }: FileBrowserResult) {
  const {
    activeModal,
    targetItem,
    isSubmitting,
    inputValue,
    activeConnectionId,
    shareUrl,
    copied,
    selectedPaths
  } = state;
  const {
    closeModal,
    setInputValue,
    handleCreateFolder,
    handleRename,
    handleDelete,
    handleBulkDelete,
    copyShareUrl,
    handleRevokeShare
  } = actions;

  if (!activeModal) return null;

  const modalTitle = {
    mkdir: 'Create a folder',
    rename: 'Rename item',
    delete: 'Delete item',
    'bulk-delete': 'Delete selected items',
    share: 'Share file'
  }[activeModal];

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center overflow-y-auto bg-slate-950/45 p-3 backdrop-blur-sm sm:p-6"
      onClick={closeModal}
    >
      <section
        role="dialog"
        aria-modal="true"
        aria-labelledby="modal-title"
        className="my-auto max-h-[92vh] w-full max-w-xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-5 py-4 sm:px-6">
          <div className="min-w-0">
            <h2 id="modal-title" className="text-base font-bold tracking-tight text-slate-900">
              {modalTitle}
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              {activeModal === 'mkdir' && 'Add a folder to the current location.'}
              {activeModal === 'rename' && 'Choose a clear name for this item.'}
              {activeModal === 'delete' && (activeConnectionId === 'local' ? 'The item can be restored from the recycle bin.' : 'Review this permanent deletion before continuing.')}
              {activeModal === 'bulk-delete' && (activeConnectionId === 'local' ? 'Local items can be restored from the recycle bin.' : 'This action cannot be undone.')}
              {activeModal === 'share' && 'Create or manage a download link.'}
            </p>
          </div>
          <button
            type="button"
            onClick={closeModal}
            disabled={isSubmitting}
            aria-label="Close dialog"
            className="shrink-0 rounded-lg p-2 text-slate-500 transition hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
          >
            <Icons.Close />
          </button>
        </div>

        <div className="max-h-[calc(92vh-140px)] overflow-y-auto px-5 py-5 sm:px-6">
          {(activeModal === 'mkdir' || activeModal === 'rename') && (
            <form
              id="item-name-form"
              onSubmit={activeModal === 'mkdir' ? handleCreateFolder : handleRename}
              className="space-y-4"
            >
              <div>
                <label htmlFor="item-name" className={labelClassName}>
                  {activeModal === 'mkdir' ? 'Folder name' : 'New name'}
                </label>
                <input
                  id="item-name"
                  autoFocus
                  required
                  value={inputValue}
                  onChange={(event) => setInputValue(event.currentTarget.value)}
                  disabled={isSubmitting}
                  placeholder={activeModal === 'mkdir' ? 'e.g. Project files' : 'Enter a new name'}
                  className={fieldClassName}
                />
              </div>
              {activeModal === 'rename' && targetItem && (
                <p className="text-xs text-slate-500">
                  Renaming <span className="font-medium text-slate-700">{targetItem.name}</span>
                </p>
              )}
            </form>
          )}

          {(activeModal === 'delete' || activeModal === 'bulk-delete') && (
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-4">
              <p className="text-sm leading-6 text-rose-900">
                {activeModal === 'delete' && targetItem ? (
                  <>
                    {activeConnectionId === 'local' ? (
                      <>Move <strong>{targetItem.name}</strong> to the recycle bin? You can restore it later.</>
                    ) : (
                      <>Permanently delete <strong>{targetItem.name}</strong>? This action cannot be undone.</>
                    )}
                  </>
                ) : (
                  <>
                    {activeConnectionId === 'local' ? (
                      <>Move <strong>{selectedPaths.size.toLocaleString()} selected items</strong>, including any folders and their contents, to the recycle bin?</>
                    ) : (
                      <>Permanently delete <strong>{selectedPaths.size.toLocaleString()} selected items</strong>,
                      including any folders and their contents? This action cannot be undone.</>
                    )}
                  </>
                )}
              </p>
            </div>
          )}

          {activeModal === 'share' && targetItem && (
            <div className="space-y-4">
              <p className="text-sm text-slate-600">
                Anyone with the link can download <strong className="text-slate-900">{targetItem.name}</strong>.
              </p>
              {isSubmitting ? (
                <div className="flex items-center gap-2 rounded-xl bg-slate-50 px-3.5 py-3 text-sm text-slate-500">
                  <Icons.Spinner />
                  Preparing your share link…
                </div>
              ) : (
                <div className="flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    readOnly
                    value={shareUrl}
                    onFocus={(event) => event.currentTarget.select()}
                    className={`${fieldClassName} min-w-0 flex-1 bg-slate-50`}
                    aria-label="Share link"
                  />
                  <button
                    type="button"
                    onClick={copyShareUrl}
                    className={copied ? 'inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white' : primaryButtonClassName}
                  >
                    {copied && <Icons.Check />}
                    {copied ? 'Copied' : 'Copy link'}
                  </button>
                </div>
              )}
            </div>
          )}
        </div>

        <div className="modal-footer flex flex-col-reverse justify-between gap-2 border-t border-slate-100 bg-slate-50/70 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          {activeModal === 'share' ? (
            <button
              type="button"
              onClick={handleRevokeShare}
              disabled={isSubmitting}
              className="rounded-xl px-3 py-2.5 text-sm font-semibold text-rose-700 hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
            >
              Revoke existing link
            </button>
          ) : (
            <span className="hidden text-xs text-slate-500 sm:block">Changes apply to the current location.</span>
          )}
          <div className="flex items-center justify-end gap-2">
            <button type="button" onClick={closeModal} disabled={isSubmitting} className={secondaryButtonClassName}>
              Cancel
            </button>
            {activeModal === 'mkdir' && (
              <button type="submit" form="item-name-form" disabled={isSubmitting || !inputValue.trim()} className={primaryButtonClassName}>
                {isSubmitting ? 'Creating…' : 'Create folder'}
              </button>
            )}
            {activeModal === 'rename' && (
              <button
                type="submit"
                form="item-name-form"
                disabled={isSubmitting || !inputValue.trim() || inputValue.trim() === targetItem?.name}
                className={primaryButtonClassName}
              >
                {isSubmitting ? 'Saving…' : 'Save changes'}
              </button>
            )}
            {activeModal === 'delete' && (
              <button type="button" onClick={handleDelete} disabled={isSubmitting} className={`${primaryButtonClassName} bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500`}>
                {isSubmitting ? 'Deleting…' : activeConnectionId === 'local' ? 'Move to recycle bin' : 'Delete item'}
              </button>
            )}
            {activeModal === 'bulk-delete' && (
              <button type="button" onClick={handleBulkDelete} disabled={isSubmitting} className={`${primaryButtonClassName} bg-rose-600 hover:bg-rose-700 focus-visible:ring-rose-500`}>
                {isSubmitting ? 'Deleting…' : activeConnectionId === 'local' ? 'Move to recycle bin' : 'Delete selected'}
              </button>
            )}
            {activeModal === 'share' && (
              <button type="button" onClick={closeModal} className={secondaryButtonClassName}>
                Done
              </button>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
