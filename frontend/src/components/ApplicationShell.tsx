import React, { useEffect, useState } from 'react';
import Icons from './Icons';
import FileRow from './FileRow';
import AppModals from './AppModals';
import UserManagementDialog from './UserManagementDialog';
import RecycleBinView from './RecycleBinView';
import UploadProgressPanel from './UploadProgressPanel';
import { LeftLocationsContent, NewActionDropdown, RightInspectorContent } from './NavigationPanels';
import type { FileBrowserResult } from '../hooks/useFileBrowser';
import type { Theme } from '../hooks/useTheme';
import type { AuthUser } from '../types';

interface ApplicationShellProps extends FileBrowserResult {
  theme: Theme;
  onToggleTheme: () => void;
  user: AuthUser;
  authError: string;
  onLogout: () => Promise<void>;
}

export default function ApplicationShell({
  state,
  actions,
  refs,
  theme,
  onToggleTheme,
  user,
  authError,
  onLogout
}: ApplicationShellProps) {
  const [isAccountMenuOpen, setIsAccountMenuOpen] = useState(false);
  const [isUserManagementOpen, setIsUserManagementOpen] = useState(false);
  const [isDraggingFiles, setIsDraggingFiles] = useState(false);
  const {
    activeConnectionId,
    stats,
    mobileLeftOpen,
    mobileRightOpen,
    currentPath,
    items,
    selectedPaths,
    pagination,
    searchInput,
    errorBanner,
    isLoading,
    isLoadingMore,
    isRecycleBinOpen,
    recycleBinItems,
    isRecycleBinLoading,
    isRecycleBinSubmitting,
    recycleBinError,
    uploadJobs,
    isUploadPanelOpen,
    isUploadPanelCollapsed,
    pathSegments,
    allPageSelected,
    selectedItems
  } = state;
  const {
    setMobileLeftOpen,
    setMobileRightOpen,
    setErrorBanner,
    setActiveModal,
    handleSwitchConnection,
    openUploadPicker,
    handleFileInputChange,
    queueUploadFiles,
    openMkdirModal,
    handleNavigateFolder,
    setSearchInput,
    setSelectedPaths,
    handleToggleSelectAll,
    fetchFiles,
    handleToggleSelect,
    handleOpenShare,
    handleOpenRename,
    handleOpenDelete,
    retryUpload,
    dismissUploadPanel,
    setIsUploadPanelCollapsed,
    openRecycleBin,
    fetchRecycleBin,
    restoreRecycleItem,
    permanentlyDeleteRecycleItem,
    emptyRecycleBin
  } = actions;
  const { tableScrollRef, loadMoreRef } = refs;

  useEffect(() => {
    const root = tableScrollRef.current;
    const sentinel = loadMoreRef.current;
    if (
      !root ||
      !sentinel ||
      isLoading ||
      isLoadingMore ||
      errorBanner ||
      pagination.page >= pagination.totalPages
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          fetchFiles({ page: pagination.page + 1, append: true });
        }
      },
      { root, rootMargin: '0px 0px 180px 0px' }
    );
    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [
    errorBanner,
    fetchFiles,
    isLoading,
    isLoadingMore,
    loadMoreRef,
    pagination.page,
    pagination.totalPages,
    tableScrollRef
  ]);

  const locationsProps = {
    stats,
    activeConnectionId,
    isRecycleBinOpen,
    onSelectConnection: handleSwitchConnection,
    onOpenUpload: openUploadPicker,
    onOpenMkdir: openMkdirModal,
    onOpenRecycleBin: openRecycleBin
  };
  const inspectorProps = {
    stats,
    pagination,
    selectedItems,
    currentPath,
    activeConnectionId,
    onShare: handleOpenShare,
    onRename: handleOpenRename,
    onDelete: handleOpenDelete,
    onBulkDelete: () => setActiveModal('bulk-delete')
  };
  const pageTitle = pathSegments[pathSegments.length - 1] || 'My Drive';
  const isBreadcrumbCollapsed = pathSegments.length > 2;
  const visiblePathSegments = isBreadcrumbCollapsed ? pathSegments.slice(-2) : pathSegments;
  const visiblePathStart = pathSegments.length - visiblePathSegments.length;
  const ancestorSegments = isBreadcrumbCollapsed ? pathSegments.slice(0, -1) : [];
  const detailsColumn = mobileRightOpen && !isRecycleBinOpen
    ? 'xl:grid-cols-[248px_minmax(0,1fr)_248px]'
    : 'xl:grid-cols-[248px_minmax(0,1fr)]';

  const searchField = (
    <label className="relative block w-full">
      <span className="sr-only">Search in Drive</span>
      <span className="pointer-events-none absolute inset-y-0 left-4 flex items-center text-slate-600">
        <Icons.Search />
      </span>
      <input
        type="search"
        value={searchInput}
        onChange={(event) => setSearchInput(event.currentTarget.value)}
        placeholder="Search in Drive"
        className="h-12 w-full rounded-full border border-transparent bg-[#edf2fc] py-2.5 pl-12 pr-12 text-sm text-slate-800 outline-none transition placeholder:text-slate-600 hover:bg-[#e8eef8] focus:border-blue-300 focus:bg-white focus:shadow-sm"
      />
      {searchInput && (
        <button
          type="button"
          onClick={() => setSearchInput('')}
          aria-label="Clear search"
          className="absolute inset-y-0 right-3 my-auto rounded-full p-1.5 text-slate-500 hover:bg-slate-200"
        >
          <Icons.Close />
        </button>
      )}
    </label>
  );

  return (
    <div data-theme={theme} className="min-h-screen bg-[#f8fafd] text-slate-900">
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-[#f8fafd]">
        <div className="mx-auto flex h-16 max-w-[1680px] items-center gap-3 px-4 sm:px-6">
          <div className="flex shrink-0 items-center gap-2.5">
            <button
              type="button"
              onClick={() => setMobileLeftOpen(true)}
              aria-label="Open navigation"
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 lg:hidden"
            >
              <Icons.Menu />
            </button>
            <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Icons.Server />
            </span>
            <span className="hidden text-lg font-medium tracking-tight text-slate-600 sm:inline">
              TrueNAS <span className="font-semibold text-slate-800">Files</span>
            </span>
          </div>

          <div className="mx-auto hidden w-full max-w-[720px] flex-1 sm:block">
            {!isRecycleBinOpen && searchField}
          </div>

          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              aria-pressed={theme === 'dark'}
              title={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {theme === 'dark' ? <Icons.Sun /> : <Icons.Moon />}
            </button>
            <button
              type="button"
              onClick={() => setMobileRightOpen((open) => !open)}
              aria-label={mobileRightOpen ? 'Close details panel' : 'Open details panel'}
              aria-pressed={mobileRightOpen}
              className={`inline-flex h-10 w-10 items-center justify-center rounded-full text-slate-600 hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500 ${
                mobileRightOpen ? 'bg-blue-100 text-blue-800' : ''
              }`}
            >
              <Icons.Info />
            </button>
            <div className="relative">
              <button
                type="button"
                onClick={() => setIsAccountMenuOpen((open) => !open)}
                aria-label={`Account options for ${user.username}`}
                aria-expanded={isAccountMenuOpen}
                title={`Signed in as ${user.username}`}
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-blue-100 text-sm font-semibold text-blue-800 transition hover:bg-blue-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                {user.username.slice(0, 1).toUpperCase()}
              </button>
              {isAccountMenuOpen && (
                <div className="absolute right-0 top-full z-40 mt-2 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
                  <div className="border-b border-slate-100 px-3 py-2">
                    <p className="truncate text-sm font-semibold text-slate-800">{user.username}</p>
                    <p className="text-xs text-slate-500">
                      {user.role === 'admin' ? 'Administrator' : 'User'}
                    </p>
                  </div>
                  {user.role === 'admin' && (
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountMenuOpen(false);
                        setIsUserManagementOpen(true);
                      }}
                      className="mt-1 flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-blue-50"
                    >
                      Manage users
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setIsAccountMenuOpen(false);
                      void onLogout();
                    }}
                    className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm text-slate-700 transition hover:bg-slate-100"
                  >
                    Sign out
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
        <div className="mx-auto max-w-[1680px] px-4 pb-3 sm:hidden">
          {!isRecycleBinOpen && searchField}
        </div>
      </header>

      {authError && (
        <div role="alert" className="mx-auto mt-3 max-w-[1680px] px-4 sm:px-6">
          <p className="rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800">
            {authError}
          </p>
        </div>
      )}

      <div
        className={`mx-auto grid max-w-[1680px] grid-cols-1 gap-4 px-3 py-3 sm:gap-6 sm:px-6 sm:py-5 lg:grid-cols-[248px_minmax(0,1fr)] ${detailsColumn}`}
      >
        <aside className="hidden min-h-[calc(100vh-104px)] lg:block">
          <div className="sticky top-20 h-[calc(100vh-96px)] overflow-y-auto pr-2">
            <LeftLocationsContent {...locationsProps} />
          </div>
        </aside>

        <main
          className="relative min-w-0"
          onDragOver={(event) => {
            if (isRecycleBinOpen || !Array.from(event.dataTransfer.types).includes('Files')) return;
            event.preventDefault();
            event.dataTransfer.dropEffect = 'copy';
            setIsDraggingFiles(true);
          }}
          onDragLeave={(event) => {
            const nextTarget = event.relatedTarget;
            if (!(nextTarget instanceof Node) || !event.currentTarget.contains(nextTarget)) {
              setIsDraggingFiles(false);
            }
          }}
          onDrop={(event) => {
            if (isRecycleBinOpen || !Array.from(event.dataTransfer.types).includes('Files')) return;
            event.preventDefault();
            setIsDraggingFiles(false);
            queueUploadFiles(Array.from(event.dataTransfer.files));
          }}
        >
          {isRecycleBinOpen ? (
            <RecycleBinView
              items={recycleBinItems}
              isLoading={isRecycleBinLoading}
              isSubmitting={isRecycleBinSubmitting}
              error={recycleBinError}
              onRefresh={fetchRecycleBin}
              onRestore={restoreRecycleItem}
              onDelete={permanentlyDeleteRecycleItem}
              onEmpty={emptyRecycleBin}
            />
          ) : (
            <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 px-1 sm:mb-5">
            <div className={`min-w-0 ${isBreadcrumbCollapsed ? 'w-full sm:w-auto sm:flex-1' : ''}`}>
              <nav
                ref={refs.breadcrumbScrollRef}
                aria-label="Breadcrumb"
                tabIndex={0}
                className="breadcrumb-scroll min-w-0 max-w-full overflow-x-auto overscroll-x-contain focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
              >
                <ol className="flex min-w-max items-center gap-1 whitespace-nowrap text-sm">
                  <li className={isBreadcrumbCollapsed ? 'hidden sm:flex' : undefined}>
                    <button
                      type="button"
                      onClick={() => handleNavigateFolder('')}
                      aria-current={pathSegments.length === 0 ? 'page' : undefined}
                      className={`rounded-md px-2 py-1.5 transition-colors hover:bg-slate-200/70 ${
                        pathSegments.length === 0
                          ? 'font-medium text-slate-800'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      My Drive
                    </button>
                  </li>
                  {isBreadcrumbCollapsed && (
                    <li className="flex items-center gap-1">
                      <Icons.ChevronRight className="hidden h-4 w-4 shrink-0 text-slate-400 sm:block" />
                      <label className="relative">
                        <span className="sr-only">Jump to an ancestor folder</span>
                        <select
                          aria-label="Jump to an ancestor folder"
                          value=""
                          onChange={(event) => {
                            if (event.currentTarget.value) {
                              handleNavigateFolder(event.currentTarget.value);
                            }
                          }}
                          className="h-8 w-10 cursor-pointer appearance-none rounded-md bg-transparent px-2 text-center text-base text-slate-600 transition-colors hover:bg-slate-200/70 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                        >
                          <option value="" disabled>…</option>
                          {ancestorSegments.map((segment, index) => (
                            <option key={ancestorSegments.slice(0, index + 1).join('/')} value={ancestorSegments.slice(0, index + 1).join('/')}>
                              {segment}
                            </option>
                          ))}
                        </select>
                        <span aria-hidden="true" className="pointer-events-none absolute right-1 top-1/2 -translate-y-1/2 text-slate-500">
                          <Icons.ChevronDown className="h-3 w-3" />
                        </span>
                      </label>
                    </li>
                  )}
                  {visiblePathSegments.map((segment, index) => {
                    const pathIndex = visiblePathStart + index;
                    const targetPath = pathSegments.slice(0, pathIndex + 1).join('/');
                    const isCurrent = pathIndex === pathSegments.length - 1;
                    return (
                      <li
                        key={targetPath}
                        className={`flex items-center gap-1 ${
                          isBreadcrumbCollapsed && index === 0 ? 'hidden sm:flex' : ''
                        }`}
                      >
                        <Icons.ChevronRight className="h-4 w-4 shrink-0 text-slate-400" />
                        <button
                          type="button"
                          onClick={() => handleNavigateFolder(targetPath)}
                          aria-current={isCurrent ? 'page' : undefined}
                          title={segment}
                          className={`max-w-[180px] truncate rounded-md px-2 py-1.5 text-left transition-colors hover:bg-slate-200/70 sm:max-w-[220px] ${
                            isCurrent
                              ? 'font-medium text-slate-800'
                              : 'text-slate-600 hover:text-slate-900'
                          }`}
                        >
                          {segment}
                        </button>
                      </li>
                    );
                  })}
                </ol>
              </nav>
              <h1 className="sr-only">{pageTitle}</h1>
            </div>
            <div className={`shrink-0 sm:hidden ${isBreadcrumbCollapsed ? 'flex w-full justify-end' : ''}`}>
              <NewActionDropdown
                onOpenUpload={openUploadPicker}
                onOpenMkdir={openMkdirModal}
              />
            </div>
            <div className="hidden items-center gap-2 sm:flex">
              <span className="text-xs text-slate-500">
                {items.length < pagination.totalItems
                  ? `${items.length.toLocaleString()} of ${pagination.totalItems.toLocaleString()} items`
                  : `${pagination.totalItems.toLocaleString()} items`}
              </span>
              <button
                type="button"
                onClick={() => fetchFiles({ refresh: true })}
                disabled={isLoading}
                aria-label="Refresh file list"
                title="Refresh"
                className="rounded-full p-2 text-slate-600 hover:bg-slate-200/70 disabled:opacity-50"
              >
                <Icons.Refresh />
              </button>
            </div>
          </div>

          {errorBanner && (
            <div role="alert" className="mb-3 flex items-start justify-between gap-3 rounded-xl bg-rose-50 px-4 py-3 text-sm text-rose-800">
              <span>{errorBanner}</span>
              <button
                type="button"
                onClick={() => setErrorBanner('')}
                aria-label="Dismiss error"
                className="shrink-0 rounded-full p-1 hover:bg-rose-100"
              >
                <Icons.Close />
              </button>
            </div>
          )}

          {selectedPaths.size > 0 && (
            <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-xl bg-blue-100 px-4 py-2.5">
              <div className="flex items-center gap-3 text-sm text-slate-800">
                <span className="font-medium">{selectedPaths.size} selected</span>
                <button
                  type="button"
                  onClick={() => setSelectedPaths(new Set())}
                  aria-label="Clear selected items"
                  title="Clear selected items"
                  className="inline-flex items-center gap-1 rounded-full bg-white px-2.5 py-1 text-xs font-medium text-blue-800 shadow-sm transition hover:bg-blue-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
                >
                  <Icons.Close className="h-3.5 w-3.5" />
                  <span>Clear selection</span>
                </button>
              </div>
              <button
                type="button"
                onClick={() => setActiveModal('bulk-delete')}
                className="rounded-full px-3 py-1.5 text-xs font-medium text-rose-700 hover:bg-rose-100"
              >
                Delete selected
              </button>
            </div>
          )}

          <section
            aria-label="File browser"
            className="flex max-h-[calc(100dvh-15rem)] min-h-[280px] flex-col overflow-hidden rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/80 sm:max-h-[calc(100dvh-11rem)]"
          >
            <div className="hidden grid-cols-[minmax(0,1fr)_170px_110px_48px] items-center border-b border-slate-200 px-4 py-2.5 text-xs font-medium text-slate-500 md:grid">
              <label className="flex items-center gap-3">
                <input
                  type="checkbox"
                  checked={allPageSelected}
                  onChange={handleToggleSelectAll}
                  disabled={items.length === 0}
                  aria-label="Select all loaded items"
                  className="h-4 w-4 rounded border-slate-400 text-blue-600 focus:ring-blue-500"
                />
                <span>Name</span>
              </label>
              <span>Last modified</span>
              <span>File size</span>
              <span />
            </div>

            {isLoading ? (
              <div className="flex min-h-60 flex-1 flex-col items-center justify-center gap-3 px-6 py-12 text-center">
                <Icons.Spinner />
                <p className="text-sm text-slate-500">Loading files…</p>
              </div>
            ) : items.length > 0 ? (
              <div
                ref={tableScrollRef}
                role="region"
                aria-label="File list"
                tabIndex={0}
                className="file-list-scroll"
              >
                <div role="list" aria-label="Files and folders">
                  {items.map((item) => (
                    <FileRow
                      key={item.relativePath}
                      item={item}
                      isSelected={selectedPaths.has(item.relativePath)}
                      onToggleSelect={handleToggleSelect}
                      activeConnectionId={activeConnectionId}
                      onNavigate={handleNavigateFolder}
                      onShare={handleOpenShare}
                      onRename={handleOpenRename}
                      onDelete={handleOpenDelete}
                    />
                  ))}
                </div>
                <div
                  ref={loadMoreRef}
                  aria-live="polite"
                  className={isLoadingMore ? 'flex min-h-10 items-center justify-center' : 'h-1'}
                >
                  {isLoadingMore && (
                    <span role="status" className="flex items-center gap-2 text-xs text-slate-500">
                      <Icons.Spinner />
                      Loading more files…
                    </span>
                  )}
                </div>
              </div>
            ) : (
              <div className="flex min-h-64 flex-1 flex-col items-center justify-center px-6 py-12 text-center">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-blue-50 text-blue-700">
                  {searchInput ? <Icons.Search /> : <Icons.Folder />}
                </span>
                <h2 className="mt-4 text-base font-medium text-slate-800">
                  {searchInput ? 'No files found' : 'This folder is empty'}
                </h2>
                <p className="mt-1 max-w-sm text-sm text-slate-500">
                  {searchInput
                    ? 'Try another search or clear the search field.'
                    : 'Add files or create a folder to get started.'}
                </p>
                {!searchInput && (
                  <div className="mt-4 flex flex-wrap justify-center gap-2">
                    <button
                      type="button"
                      onClick={openUploadPicker}
                      className="rounded-full bg-blue-100 px-4 py-2 text-sm font-medium text-blue-800 hover:bg-blue-200"
                    >
                      Upload files
                    </button>
                    <button
                      type="button"
                      onClick={openMkdirModal}
                      className="rounded-full bg-slate-100 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-200"
                    >
                      Create folder
                    </button>
                  </div>
                )}
              </div>
            )}

          </section>
          {isDraggingFiles && !isRecycleBinOpen && (
            <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center rounded-2xl border-2 border-dashed border-blue-600 bg-blue-50/60 text-base font-semibold text-blue-800">
              Drop files to add them to the upload queue
            </div>
          )}
            </>
          )}
        </main>

        {mobileRightOpen && !isRecycleBinOpen && (
          <aside className="sticky top-20 hidden max-h-[calc(100vh-104px)] overflow-y-auto border-l border-slate-200 pl-5 xl:block">
            <RightInspectorContent {...inspectorProps} />
          </aside>
        )}
      </div>

      {mobileLeftOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/30 lg:hidden"
          onClick={() => setMobileLeftOpen(false)}
        >
          <aside
            aria-label="Drive navigation"
            className="h-full w-[min(86vw,300px)] overflow-y-auto bg-[#f8fafd] px-4 py-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between px-1">
              <button
                type="button"
                onClick={() => setMobileLeftOpen(false)}
                aria-label="Close navigation"
                className="rounded-full p-2 text-slate-600 hover:bg-slate-200"
              >
                <Icons.Close />
              </button>
            </div>
            <LeftLocationsContent
              {...locationsProps}
              onSelectConnection={(connectionId) => {
                setMobileLeftOpen(false);
                handleSwitchConnection(connectionId);
              }}
              onOpenUpload={() => {
                setMobileLeftOpen(false);
                openUploadPicker();
              }}
              onOpenMkdir={() => {
                setMobileLeftOpen(false);
                openMkdirModal();
              }}
              onOpenRecycleBin={() => {
                setMobileLeftOpen(false);
                openRecycleBin();
              }}
            />
          </aside>
        </div>
      )}

      {mobileRightOpen && !isRecycleBinOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/30 xl:hidden"
          onClick={() => setMobileRightOpen(false)}
        >
          <aside
            aria-label="File details"
            className="ml-auto h-full w-[min(86vw,300px)] overflow-y-auto bg-[#f8fafd] p-5 shadow-xl"
            onClick={(event) => event.stopPropagation()}
          >
            <div className="mb-5 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-slate-800">Details</h2>
              <button
                type="button"
                onClick={() => setMobileRightOpen(false)}
                aria-label="Close details"
                className="rounded-full p-2 text-slate-600 hover:bg-slate-200"
              >
                <Icons.Close />
              </button>
            </div>
            <RightInspectorContent
              {...inspectorProps}
              onShare={(item) => {
                setMobileRightOpen(false);
                handleOpenShare(item);
              }}
              onRename={(item) => {
                setMobileRightOpen(false);
                handleOpenRename(item);
              }}
              onDelete={(item) => {
                setMobileRightOpen(false);
                handleOpenDelete(item);
              }}
              onBulkDelete={() => {
                setMobileRightOpen(false);
                setActiveModal('bulk-delete');
              }}
            />
          </aside>
        </div>
      )}

      <input
        ref={refs.fileInputRef}
        type="file"
        multiple
        onChange={handleFileInputChange}
        className="sr-only"
        aria-label="Choose files to upload"
      />
      <AppModals state={state} actions={actions} refs={refs} />
      {isUserManagementOpen && (
        <UserManagementDialog
          currentUser={user}
          onClose={() => setIsUserManagementOpen(false)}
        />
      )}
      <UploadProgressPanel
        jobs={uploadJobs}
        isOpen={isUploadPanelOpen}
        isCollapsed={isUploadPanelCollapsed}
        onToggleCollapse={() => setIsUploadPanelCollapsed(!isUploadPanelCollapsed)}
        onDismiss={dismissUploadPanel}
        onRetry={retryUpload}
        onAddFiles={openUploadPicker}
      />
    </div>
  );
}
