import type { ReactNode } from 'react';

interface IconProps {
  className?: string;
  children: ReactNode;
}

interface IconClassNameProps {
  className?: string;
}

function IconBase({ children, className = 'h-5 w-5' }: IconProps) {
  return (
    <svg
      aria-hidden="true"
      className={className}
      fill="none"
      stroke="currentColor"
      strokeLinecap="round"
      strokeLinejoin="round"
      strokeWidth="1.8"
      viewBox="0 0 24 24"
    >
      {children}
    </svg>
  );
}

const Icons = {
  Server: () => (
    <IconBase className="h-5 w-5">
      <rect x="3" y="3" width="18" height="8" rx="2" />
      <rect x="3" y="13" width="18" height="8" rx="2" />
      <path d="M7 7h.01M7 17h.01M11 7h6M11 17h6" />
    </IconBase>
  ),
  Menu: () => (
    <IconBase>
      <path d="M4 6h16M4 12h16M4 18h16" />
    </IconBase>
  ),
  Info: () => (
    <IconBase>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 11v5M12 8h.01" />
    </IconBase>
  ),
  Sun: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2v2m0 16v2M4.93 4.93l1.42 1.42m11.3 11.3 1.42 1.42M2 12h2m16 0h2M4.93 19.07l1.42-1.42m11.3-11.3 1.42-1.42" />
    </IconBase>
  ),
  Moon: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <path d="M20.2 15.1A8.5 8.5 0 0 1 8.9 3.8 8.5 8.5 0 1 0 20.2 15.1z" />
    </IconBase>
  ),
  Close: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <path d="m6 6 12 12M18 6 6 18" />
    </IconBase>
  ),
  Refresh: () => (
    <IconBase>
      <path d="M20 7v5h-5M4 17v-5h5" />
      <path d="M5.6 9a7 7 0 0 1 11.6-2L20 12M4 12l2.8 5a7 7 0 0 0 11.6-2" />
    </IconBase>
  ),
  Search: () => (
    <IconBase>
      <circle cx="10.8" cy="10.8" r="6.8" />
      <path d="m16 16 4.5 4.5" />
    </IconBase>
  ),
  ChevronRight: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-4 w-4'}>
      <path d="m9 18 6-6-6-6" />
    </IconBase>
  ),
  ChevronDown: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-4 w-4'}>
      <path d="m6 9 6 6 6-6" />
    </IconBase>
  ),
  Home: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <path d="m3 10 9-7 9 7" />
      <path d="M5 9v11h14V9M9 20v-6h6v6" />
    </IconBase>
  ),
  Network: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <rect x="3" y="4" width="18" height="6" rx="2" />
      <rect x="3" y="14" width="18" height="6" rx="2" />
      <path d="M7 7h.01M7 17h.01M11 7h6M11 17h6" />
    </IconBase>
  ),
  HardDrive: () => (
    <IconBase>
      <rect x="3" y="4" width="18" height="16" rx="2" />
      <path d="M3 14h18M7 17h.01M11 17h.01" />
    </IconBase>
  ),
  Upload: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <path d="M12 16V4m0 0L7 9m5-5 5 5" />
      <path d="M5 14v5a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-5" />
    </IconBase>
  ),
  FolderPlus: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
      <path d="M12 11v6m-3-3h6" />
    </IconBase>
  ),
  Folder: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5 text-amber-500'}>
      <path d="M3 7a2 2 0 0 1 2-2h5l2 2h7a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z" />
    </IconBase>
  ),
  File: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5 text-slate-400'}>
      <path d="M6 3h8l5 5v13H6z" />
      <path d="M14 3v6h5M9 14h6M9 17h6" />
    </IconBase>
  ),
  Download: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-4 w-4'}>
      <path d="M12 3v12m0 0 4-4m-4 4-4-4" />
      <path d="M5 17v3h14v-3" />
    </IconBase>
  ),
  Share: () => (
    <IconBase className="h-4 w-4">
      <circle cx="18" cy="5" r="3" />
      <circle cx="6" cy="12" r="3" />
      <circle cx="18" cy="19" r="3" />
      <path d="m8.7 10.7 6.6-4.4m-6.6 7 6.6 4.4" />
    </IconBase>
  ),
  Edit: () => (
    <IconBase className="h-4 w-4">
      <path d="m15 5 4 4M4 20l4-.8L19 8a2.1 2.1 0 0 0-3-3L5 16z" />
    </IconBase>
  ),
  Trash: () => (
    <IconBase className="h-4 w-4">
      <path d="M4 7h16M10 11v6m4-6v6M6 7l1 14h10l1-14M9 7V4h6v3" />
    </IconBase>
  ),
  More: () => (
    <IconBase>
      <circle cx="5" cy="12" r="1" />
      <circle cx="12" cy="12" r="1" />
      <circle cx="19" cy="12" r="1" />
    </IconBase>
  ),
  Check: () => (
    <IconBase>
      <path d="m5 12 4 4L19 6" />
    </IconBase>
  ),
  Plus: ({ className }: IconClassNameProps) => (
    <IconBase className={className ?? 'h-5 w-5'}>
      <path d="M12 5v14M5 12h14" />
    </IconBase>
  ),
  Spinner: () => (
    <svg
      aria-hidden="true"
      className="h-5 w-5 animate-spin text-blue-600"
      fill="none"
      viewBox="0 0 24 24"
    >
      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 0 1 8-8v4a4 4 0 0 0-4 4z" />
    </svg>
  )
};

export default Icons;
