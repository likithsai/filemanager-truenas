import { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import type { ChangeEvent, FormEvent } from 'react';
import axios from 'axios';
import type {
  ActiveModal,
  ApiErrorResponse,
  FileItem,
  FileListResponse,
  Pagination,
  RecycleBinItem,
  StorageLocationId,
  SystemStats,
  UploadJob,
  UploadTarget
} from '../types';

interface FetchFilesOptions {
  dirPath?: string;
  connId?: StorageLocationId;
  page?: number;
  limit?: number;
  query?: string;
  refresh?: boolean;
  append?: boolean;
}

function getErrorMessage(error: unknown, fallback: string): string {
  if (axios.isAxiosError<ApiErrorResponse>(error)) {
    return error.response?.data?.error || fallback;
  }
  return fallback;
}

export default function useFileBrowser() {
  const [activeConnectionId, setActiveConnectionId] = useState<StorageLocationId>('local');
  const [stats, setStats] = useState<SystemStats | null>(null);
  const [mobileLeftOpen, setMobileLeftOpen] = useState(false);
  const [mobileRightOpen, setMobileRightOpen] = useState(false);

  const [currentPath, setCurrentPath] = useState('');
  const [items, setItems] = useState<FileItem[]>([]);
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 100, totalItems: 0, totalPages: 1 });
  const [searchInput, setSearchInput] = useState('');
  const [errorBanner, setErrorBanner] = useState('');
  const [isLoading, setIsLoading] = useState(false);
  const [isLoadingMore, setIsLoadingMore] = useState(false);

  // Modal state: 'mkdir' | 'rename' | 'delete' | 'bulk-delete' | 'share' | null
  const [activeModal, setActiveModal] = useState<ActiveModal>(null);
  const [targetItem, setTargetItem] = useState<FileItem | null>(null);
  const [inputValue, setInputValue] = useState('');
  const [shareUrl, setShareUrl] = useState('');
  const [copied, setCopied] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const [uploadJobs, setUploadJobs] = useState<UploadJob[]>([]);
  const [isUploadPanelOpen, setIsUploadPanelOpen] = useState(false);
  const [isUploadPanelCollapsed, setIsUploadPanelCollapsed] = useState(false);
  const [recycleBinItems, setRecycleBinItems] = useState<RecycleBinItem[]>([]);
  const [isRecycleBinLoading, setIsRecycleBinLoading] = useState(false);
  const [isRecycleBinSubmitting, setIsRecycleBinSubmitting] = useState(false);
  const [recycleBinError, setRecycleBinError] = useState('');
  const [isRecycleBinOpen, setIsRecycleBinOpen] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const uploadJobsRef = useRef<UploadJob[]>([]);
  const isProcessingUploadsRef = useRef(false);
  const nextUploadIdRef = useRef(0);
  const fetchAbortRef = useRef<AbortController | null>(null);
  const tableScrollRef = useRef<HTMLDivElement>(null);
  const loadMoreRef = useRef<HTMLDivElement>(null);
  const breadcrumbScrollRef = useRef<HTMLDivElement>(null);
  const isLoadingMoreRef = useRef(false);
  const currentPathRef = useRef(currentPath);
  const activeConnectionIdRef = useRef(activeConnectionId);
  const paginationLimitRef = useRef(pagination.limit);
  const searchInputRef = useRef(searchInput);

  currentPathRef.current = currentPath;
  activeConnectionIdRef.current = activeConnectionId;
  paginationLimitRef.current = pagination.limit;
  searchInputRef.current = searchInput;

  const fetchStats = useCallback(
    async (connId = activeConnectionIdRef.current, dirPath = currentPathRef.current) => {
      try {
        const res = await axios.get<SystemStats>('/api/stats', {
          params: { connectionId: connId, path: dirPath }
        });
        setStats(res.data);
      } catch {
        // Ignore silent stats errors
      }
    },
    []
  );

  const fetchFiles = useCallback(
    async ({
      dirPath = currentPathRef.current,
      connId = activeConnectionIdRef.current,
      page = 1,
      limit = paginationLimitRef.current,
      query = searchInputRef.current,
      refresh = false,
      append = false
    }: FetchFilesOptions = {}) => {
      if (append && isLoadingMoreRef.current) return;

      fetchAbortRef.current?.abort();
      const controller = new AbortController();
      fetchAbortRef.current = controller;
      isLoadingMoreRef.current = append;

      try {
        if (append) {
          setIsLoadingMore(true);
        } else {
          setIsLoading(true);
          setIsLoadingMore(false);
        }
        setErrorBanner('');
        if (!append) setSelectedPaths(new Set());

        const res = await axios.get<FileListResponse>('/api/files', {
          params: {
            path: dirPath,
            connectionId: connId,
            page,
            limit,
            q: query.trim() || undefined,
            refresh: refresh ? '1' : undefined
          },
          signal: controller.signal
        });

        setCurrentPath(res.data.currentPath);
        setItems((previous) => {
          if (!append) return res.data.items;
          const existingPaths = new Set(previous.map((item) => item.relativePath));
          return [
            ...previous,
            ...res.data.items.filter((item) => !existingPaths.has(item.relativePath))
          ];
        });
        setPagination(res.data.pagination);
        fetchStats(connId, res.data.currentPath);

        if (!append && tableScrollRef.current) {
          tableScrollRef.current.scrollTop = 0;
        }
      } catch (error: unknown) {
        if (!axios.isCancel(error)) {
          setErrorBanner(getErrorMessage(error, 'Failed to load files'));
          if (!append) setItems([]);
        }
      } finally {
        if (fetchAbortRef.current === controller) {
          if (append) {
            isLoadingMoreRef.current = false;
            setIsLoadingMore(false);
          } else {
            setIsLoading(false);
          }
        }
      }
    },
    [fetchStats]
  );

  // Initial load
  useEffect(() => {
    fetchFiles({ dirPath: '', connId: 'local', page: 1, limit: 100, query: '' });
    return () => fetchAbortRef.current?.abort();
  }, [fetchFiles]);

  // Debounced server-side search
  const isFirstRender = useRef(true);
  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      fetchFiles({ dirPath: currentPath, connId: activeConnectionId, page: 1, query: searchInput });
    }, 250);
    return () => clearTimeout(timer);
  }, [searchInput, fetchFiles]);

  const handleNavigateFolder = useCallback(
    (dirPath: string) => {
      setIsRecycleBinOpen(false);
      setSearchInput('');
      fetchFiles({ dirPath, connId: activeConnectionId, page: 1, query: '' });
    },
    [activeConnectionId, fetchFiles]
  );

  const handleSwitchConnection = useCallback((newConnId: StorageLocationId) => {
    setIsRecycleBinOpen(false);
    setActiveConnectionId(newConnId);
    setCurrentPath('');
    setSearchInput('');
    fetchFiles({ dirPath: '', connId: newConnId, page: 1, query: '' });
  }, [fetchFiles]);

  const closeModal = useCallback(() => {
    if (isSubmitting) return;
    setActiveModal(null);
    setTargetItem(null);
    setInputValue('');
    setShareUrl('');
    setCopied(false);
  }, [isSubmitting]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        if (activeModal) closeModal();
        if (mobileLeftOpen) setMobileLeftOpen(false);
        if (mobileRightOpen) setMobileRightOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, mobileLeftOpen, mobileRightOpen, closeModal]);

  // --- Selection Handlers ---
  const handleToggleSelect = useCallback((relPath: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(relPath)) next.delete(relPath);
      else next.add(relPath);
      return next;
    });
  }, []);

  const allPageSelected = useMemo(
    () => items.length > 0 && items.every((it) => selectedPaths.has(it.relativePath)),
    [items, selectedPaths]
  );

  const handleToggleSelectAll = useCallback(() => {
    if (allPageSelected) {
      setSelectedPaths(new Set());
    } else {
      setSelectedPaths(new Set(items.map((it) => it.relativePath)));
    }
  }, [allPageSelected, items]);

  const selectedItems = useMemo(
    () => items.filter((it) => selectedPaths.has(it.relativePath)),
    [items, selectedPaths]
  );

  // --- File & Folder Handlers ---
  const handleOpenShare = useCallback(
    async (item: FileItem) => {
      setTargetItem(item);
      setCopied(false);
      setShareUrl('');
      setActiveModal('share');
      setIsSubmitting(true);
      try {
        const res = await axios.post<{ token: string }>('/api/share', {
          connectionId: activeConnectionId,
          relativePath: item.relativePath
        });
        const token = res.data.token;
        setShareUrl(`${window.location.origin}/api/s/${token}`);
        setItems((prev) =>
          prev.map((it) => (it.relativePath === item.relativePath ? { ...it, shareToken: token } : it))
        );
        fetchStats();
      } catch (err: unknown) {
        setErrorBanner(getErrorMessage(err, 'Could not generate share link'));
        setActiveModal(null);
      } finally {
        setIsSubmitting(false);
      }
    },
    [activeConnectionId, fetchStats]
  );

  const handleOpenRename = useCallback((item: FileItem) => {
    setTargetItem(item);
    setInputValue(item.name);
    setActiveModal('rename');
  }, []);

  const handleOpenDelete = useCallback((item: FileItem) => {
    setTargetItem(item);
    setActiveModal('delete');
  }, []);

  const handleRevokeShare = async () => {
    if (!targetItem) return;
    setIsSubmitting(true);
    try {
      await axios.delete('/api/share', {
        params: { connectionId: activeConnectionId, path: targetItem.relativePath }
      });
      setItems((prev) =>
        prev.map((it) => (it.relativePath === targetItem.relativePath ? { ...it, shareToken: null } : it))
      );
      fetchStats();
      setIsSubmitting(false);
      closeModal();
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorBanner(getErrorMessage(err, 'Failed to revoke link'));
    }
  };

  const handleCreateFolder = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const name = inputValue.trim();
    if (!name) return;
    setIsSubmitting(true);
    try {
      await axios.post('/api/mkdir', {
        connectionId: activeConnectionId,
        path: currentPath,
        name
      });
      setIsSubmitting(false);
      closeModal();
      fetchFiles({ page: 1, refresh: true });
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorBanner(getErrorMessage(err, 'Failed to create folder'));
    }
  };

  const handleRename = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const newName = inputValue.trim();
    if (!targetItem || !newName || newName === targetItem.name) return;
    setIsSubmitting(true);
    try {
      await axios.put('/api/rename', {
        connectionId: activeConnectionId,
        oldPath: targetItem.relativePath,
        newName
      });
      setIsSubmitting(false);
      closeModal();
      fetchFiles({ page: 1, refresh: true });
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorBanner(getErrorMessage(err, 'Rename failed'));
    }
  };

  const handleDelete = async () => {
    if (!targetItem) return;
    setIsSubmitting(true);
    try {
      await axios.delete('/api/delete', {
        params: { connectionId: activeConnectionId, path: targetItem.relativePath }
      });
      setIsSubmitting(false);
      closeModal();
      fetchFiles({ page: 1, refresh: true });
    } catch (err: unknown) {
      setIsSubmitting(false);
      setErrorBanner(getErrorMessage(err, 'Delete failed'));
    }
  };

  const handleBulkDelete = async () => {
    if (selectedPaths.size === 0) return;
    setIsSubmitting(true);
    try {
      const pathsToDelete = Array.from(selectedPaths);
      await axios.post('/api/delete-bulk', {
        connectionId: activeConnectionId,
        paths: pathsToDelete
      });
      setSelectedPaths(new Set());
      setIsSubmitting(false);
      closeModal();
      fetchFiles({ page: 1, refresh: true });
    } catch (err: unknown) {
      setIsSubmitting(false);
      setActiveModal(null);
      setErrorBanner(getErrorMessage(err, 'Bulk delete failed'));
    }
  };

  const updateUploadJob = useCallback((jobId: string, updates: Partial<UploadJob>) => {
    const updatedJobs = uploadJobsRef.current.map((job) =>
      job.id === jobId ? { ...job, ...updates } : job
    );
    uploadJobsRef.current = updatedJobs;
    setUploadJobs(updatedJobs);
  }, []);

  const uploadFilesToTarget = useCallback(async (job: UploadJob) => {
    const formData = new FormData();
    job.files.forEach((file) => formData.append('files', file));

    try {
      await axios.post('/api/upload', formData, {
        params: { connectionId: job.target.connectionId, path: job.target.path },
        onUploadProgress: ({ loaded = 0, total = 0 }) => {
          updateUploadJob(job.id, {
            stats: {
              percent: total ? Math.min(100, Math.round((loaded * 100) / total)) : 0,
              loaded,
              total
            }
          });
        }
      });

      const uploadedBytes = job.files.reduce((total, file) => total + file.size, 0);
      updateUploadJob(job.id, {
        status: 'complete',
        stats: { percent: 100, loaded: uploadedBytes, total: uploadedBytes },
        error: ''
      });
      if (
        currentPathRef.current === job.target.path &&
        activeConnectionIdRef.current === job.target.connectionId
      ) {
        fetchFiles({
          dirPath: job.target.path,
          connId: job.target.connectionId,
          page: 1,
          refresh: true
        });
      }
    } catch (err: unknown) {
      updateUploadJob(job.id, {
        status: 'error',
        error: getErrorMessage(err, 'Upload failed')
      });
    }
  }, [fetchFiles, updateUploadJob]);

  const processUploadQueue = useCallback(async () => {
    if (isProcessingUploadsRef.current) return;
    isProcessingUploadsRef.current = true;

    try {
      while (true) {
        const nextJob = uploadJobsRef.current.find((job) => job.status === 'queued');
        if (!nextJob) break;
        updateUploadJob(nextJob.id, {
          status: 'uploading',
          stats: { percent: 0, loaded: 0, total: 0 },
          error: ''
        });
        await uploadFilesToTarget(nextJob);
      }
    } finally {
      isProcessingUploadsRef.current = false;
    }
  }, [uploadFilesToTarget, updateUploadJob]);

  const queueUploadFiles = useCallback((files: File[]) => {
    if (!files.length) return;
    const job: UploadJob = {
      id: `${Date.now()}-${++nextUploadIdRef.current}`,
      files,
      target: {
        connectionId: activeConnectionIdRef.current,
        path: currentPathRef.current
      },
      status: 'queued',
      stats: { percent: 0, loaded: 0, total: 0 },
      error: ''
    };
    const updatedJobs = [...uploadJobsRef.current, job];
    uploadJobsRef.current = updatedJobs;
    setUploadJobs(updatedJobs);
    setIsUploadPanelOpen(true);
    setIsUploadPanelCollapsed(false);
    setActiveModal(null);
    void processUploadQueue();
  }, [processUploadQueue]);

  const handleFileInputChange = useCallback((event: ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(event.currentTarget.files ?? []);
    event.currentTarget.value = '';
    queueUploadFiles(files);
  }, [queueUploadFiles]);

  const openUploadPicker = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const retryUpload = useCallback((jobId: string) => {
    const job = uploadJobsRef.current.find((uploadJob) => uploadJob.id === jobId);
    if (!job || job.status !== 'error') return;
    updateUploadJob(jobId, {
      status: 'queued',
      stats: { percent: 0, loaded: 0, total: 0 },
      error: ''
    });
    void processUploadQueue();
  }, [processUploadQueue, updateUploadJob]);

  const dismissUploadPanel = useCallback(() => {
    if (uploadJobsRef.current.some((job) => job.status === 'queued' || job.status === 'uploading')) return;
    uploadJobsRef.current = [];
    setUploadJobs([]);
    setIsUploadPanelOpen(false);
  }, []);

  const fetchRecycleBin = useCallback(async () => {
    setIsRecycleBinLoading(true);
    setRecycleBinError('');
    try {
      const response = await axios.get<{ items: RecycleBinItem[] }>('/api/recycle-bin');
      setRecycleBinItems(response.data.items);
    } catch (error: unknown) {
      setRecycleBinError(getErrorMessage(error, 'Could not load the recycle bin'));
    } finally {
      setIsRecycleBinLoading(false);
    }
  }, []);

  const openRecycleBin = useCallback(() => {
    setActiveModal(null);
    setActiveConnectionId('local');
    setCurrentPath('');
    setSelectedPaths(new Set());
    setSearchInput('');
    setIsRecycleBinOpen(true);
    fetchFiles({ dirPath: '', connId: 'local', page: 1, query: '' });
    void fetchRecycleBin();
  }, [fetchFiles, fetchRecycleBin]);

  const restoreRecycleItem = useCallback(async (itemId: string) => {
    setIsRecycleBinSubmitting(true);
    setRecycleBinError('');
    try {
      await axios.post(`/api/recycle-bin/${encodeURIComponent(itemId)}/restore`);
      await fetchRecycleBin();
      if (activeConnectionIdRef.current === 'local') {
        fetchFiles({ dirPath: currentPathRef.current, connId: 'local', page: 1, refresh: true });
      }
    } catch (error: unknown) {
      setRecycleBinError(getErrorMessage(error, 'Could not restore this item'));
    } finally {
      setIsRecycleBinSubmitting(false);
    }
  }, [fetchFiles, fetchRecycleBin]);

  const permanentlyDeleteRecycleItem = useCallback(async (itemId: string) => {
    setIsRecycleBinSubmitting(true);
    setRecycleBinError('');
    try {
      await axios.delete(`/api/recycle-bin/${encodeURIComponent(itemId)}`);
      await fetchRecycleBin();
    } catch (error: unknown) {
      setRecycleBinError(getErrorMessage(error, 'Could not permanently delete this item'));
    } finally {
      setIsRecycleBinSubmitting(false);
    }
  }, [fetchRecycleBin]);

  const emptyRecycleBin = useCallback(async () => {
    setIsRecycleBinSubmitting(true);
    setRecycleBinError('');
    try {
      await axios.delete('/api/recycle-bin');
      await fetchRecycleBin();
    } catch (error: unknown) {
      setRecycleBinError(getErrorMessage(error, 'Could not empty the recycle bin'));
    } finally {
      setIsRecycleBinSubmitting(false);
    }
  }, [fetchRecycleBin]);

  const copyShareUrl = async () => {
    try {
      if (navigator.clipboard?.writeText && window.isSecureContext) {
        await navigator.clipboard.writeText(shareUrl);
      } else {
        const textArea = document.createElement('textarea');
        textArea.value = shareUrl;
        textArea.setAttribute('readonly', '');
        textArea.style.position = 'fixed';
        textArea.style.opacity = '0';
        document.body.appendChild(textArea);
        textArea.select();
        const copiedSuccessfully = document.execCommand('copy');
        textArea.remove();
        if (!copiedSuccessfully) throw new Error('Clipboard access is unavailable');
      }
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setErrorBanner('Could not copy the share link. Select and copy it manually.');
    }
  };

  const openMkdirModal = useCallback(() => {
    setInputValue('');
    setActiveModal('mkdir');
  }, []);

  const pathSegments = useMemo(
    () => (currentPath ? currentPath.split('/').filter(Boolean) : []),
    [currentPath]
  );
  useEffect(() => {
    const breadcrumb = breadcrumbScrollRef.current;
    const currentCrumb = breadcrumb?.querySelector<HTMLElement>('[aria-current="page"]');
    currentCrumb?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [currentPath]);

  const state = {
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
    activeModal,
    targetItem,
    inputValue,
    shareUrl,
    copied,
    isSubmitting,
    uploadJobs,
    isUploadPanelOpen,
    isUploadPanelCollapsed,
    recycleBinItems,
    isRecycleBinLoading,
    isRecycleBinSubmitting,
    recycleBinError,
    isRecycleBinOpen,
    pathSegments,
    allPageSelected,
    selectedItems,
  };

  const actions = {
    setMobileLeftOpen,
    setMobileRightOpen,
    setErrorBanner,
    setActiveModal,
    handleSwitchConnection,
    openUploadPicker,
    handleFileInputChange,
    retryUpload,
    dismissUploadPanel,
    setIsUploadPanelCollapsed,
    openRecycleBin,
    fetchRecycleBin,
    restoreRecycleItem,
    permanentlyDeleteRecycleItem,
    emptyRecycleBin,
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
    closeModal,
    handleCreateFolder,
    handleRename,
    handleDelete,
    handleBulkDelete,
    queueUploadFiles,
    copyShareUrl,
    handleRevokeShare,
    setInputValue,
  };

  const refs = {
    fileInputRef,
    tableScrollRef,
    loadMoreRef,
    breadcrumbScrollRef,
  };

  return { state, actions, refs };
}

export type FileBrowserResult = ReturnType<typeof useFileBrowser>;
