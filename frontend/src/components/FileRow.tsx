import { memo, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Icons from './Icons';
import { formatBytes, formatDate } from '../utils/formatters';
import type { FileItem } from '../types';

interface FileRowProps {
  item: FileItem;
  isSelected: boolean;
  onToggleSelect: (relativePath: string) => void;
  activeConnectionId: string;
  onNavigate: (relativePath: string) => void;
  onShare: (item: FileItem) => void;
  onRename: (item: FileItem) => void;
  onDelete: (item: FileItem) => void;
}

const FileRow = memo(function FileRow({
  item,
  isSelected,
  onToggleSelect,
  activeConnectionId,
  onNavigate,
  onShare,
  onRename,
  onDelete
}: FileRowProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);
  const actionButtonRef = useRef<HTMLButtonElement>(null);
  const [menuPosition, setMenuPosition] = useState<{ top: number; left: number } | null>(null);

  useLayoutEffect(() => {
    if (!menuOpen) return;

    const updateMenuPosition = () => {
      const button = actionButtonRef.current;
      const menu = menuRef.current;
      if (!button || !menu) return;

      const buttonRect = button.getBoundingClientRect();
      const menuRect = menu.getBoundingClientRect();
      const spaceBelow = window.innerHeight - buttonRect.bottom;
      const top =
        spaceBelow >= menuRect.height + 8 || buttonRect.top < menuRect.height + 8
          ? buttonRect.bottom + 4
          : buttonRect.top - menuRect.height - 4;
      const left = Math.max(
        8,
        Math.min(buttonRect.right - menuRect.width, window.innerWidth - menuRect.width - 8)
      );

      setMenuPosition({ top, left });
    };

    updateMenuPosition();
    window.addEventListener('resize', updateMenuPosition);
    window.addEventListener('scroll', updateMenuPosition, true);
    return () => {
      window.removeEventListener('resize', updateMenuPosition);
      window.removeEventListener('scroll', updateMenuPosition, true);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!menuOpen) return;
    const closeOnOutsideClick = (event: PointerEvent) => {
      if (
        event.target instanceof Node &&
        !menuRef.current?.contains(event.target) &&
        !actionButtonRef.current?.contains(event.target)
      ) {
        setMenuOpen(false);
      }
    };
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setMenuOpen(false);
    };
    document.addEventListener('pointerdown', closeOnOutsideClick);
    document.addEventListener('keydown', closeOnEscape);
    return () => {
      document.removeEventListener('pointerdown', closeOnOutsideClick);
      document.removeEventListener('keydown', closeOnEscape);
    };
  }, [menuOpen]);

  const closeMenuAnd = (action: () => void) => {
    setMenuOpen(false);
    action();
  };

  return (
    <article
      role="listitem"
      aria-selected={isSelected}
      className={`group grid grid-cols-[minmax(0,1fr)_40px] items-center gap-2 border-b border-slate-100 px-3 py-2.5 transition-colors last:border-b-0 md:grid-cols-[minmax(0,1fr)_170px_110px_48px] md:px-4 ${
        isSelected ? 'bg-blue-100/70' : 'bg-white hover:bg-slate-50'
      }`}
    >
      <div className="flex min-w-0 items-center gap-3">
        <input
          type="checkbox"
          checked={isSelected}
          onChange={() => onToggleSelect(item.relativePath)}
          aria-label={`Select ${item.name}`}
          className="h-4 w-4 shrink-0 rounded border-slate-400 text-blue-600 focus:ring-blue-500"
        />
        <span className="flex h-8 w-8 shrink-0 items-center justify-center">
          {item.isDirectory ? <Icons.Folder /> : <Icons.File />}
        </span>
        <div className="min-w-0 flex-1">
          <div className="flex min-w-0 items-center gap-2">
            <button
              type="button"
              onClick={() =>
                item.isDirectory
                  ? onNavigate(item.relativePath)
                  : onToggleSelect(item.relativePath)
              }
              aria-pressed={!item.isDirectory ? isSelected : undefined}
              className="min-w-0 truncate text-left text-sm font-medium text-slate-800 hover:text-blue-700 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
            >
              {item.name}
            </button>
            {item.shareToken && (
              <span className="shrink-0 rounded-full bg-blue-50 px-2 py-0.5 text-[10px] font-medium text-blue-800">
                Shared
              </span>
            )}
          </div>
          <div className="mt-0.5 flex min-w-0 items-center gap-2 text-xs text-slate-500 md:hidden">
            <span className="shrink-0">{item.isDirectory ? 'Folder' : formatBytes(item.size)}</span>
            <span aria-hidden="true">·</span>
            <span className="truncate">{formatDate(item.modified)}</span>
          </div>
        </div>
      </div>

      <span className="hidden truncate text-xs text-slate-600 md:block">{formatDate(item.modified)}</span>
      <span className="hidden text-xs tabular-nums text-slate-600 md:block">
        {item.isDirectory ? '—' : formatBytes(item.size)}
      </span>

      <div className="relative flex justify-end">
        <button
          ref={actionButtonRef}
          type="button"
          aria-label={`More actions for ${item.name}`}
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          onClick={() => {
            setMenuPosition(null);
            setMenuOpen((open) => !open);
          }}
          className="rounded-full p-2 text-slate-600 hover:bg-slate-200 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
        >
          <Icons.More />
        </button>
        {menuOpen && createPortal(
          <div
            ref={menuRef}
            role="menu"
            style={{
              position: 'fixed',
              top: menuPosition?.top ?? 0,
              left: menuPosition?.left ?? 0,
              visibility: menuPosition ? 'visible' : 'hidden'
            }}
            className="z-[60] min-w-44 rounded-lg border border-slate-200 bg-white p-1 shadow-xl"
          >
            {!item.isDirectory && (
              <>
                <a
                  role="menuitem"
                  href={`/api/download?connectionId=${encodeURIComponent(activeConnectionId)}&path=${encodeURIComponent(item.relativePath)}`}
                  onClick={() => setMenuOpen(false)}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
                >
                  <Icons.Download />
                  Download
                </a>
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => closeMenuAnd(() => onShare(item))}
                  className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
                >
                  <Icons.Share />
                  {item.shareToken ? 'Manage sharing' : 'Share'}
                </button>
              </>
            )}
            <button
              type="button"
              role="menuitem"
              onClick={() => closeMenuAnd(() => onRename(item))}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-slate-700 hover:bg-slate-100"
            >
              <Icons.Edit />
              Rename
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => closeMenuAnd(() => onDelete(item))}
              className="flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-rose-700 hover:bg-rose-50"
            >
              <Icons.Trash />
              Delete
            </button>
          </div>,
          document.body
        )}
      </div>
    </article>
  );
});

export default FileRow;
