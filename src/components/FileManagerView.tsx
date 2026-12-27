import {
  Check,
  ClipboardCopy,
  ClipboardPaste,
  Copy,
  Download,
  File,
  FileSpreadsheet,
  FileText,
  Folder,
  FolderOpen,
  FolderPlus,
  HardDrive,
  Image as ImageIcon,
  Pencil,
  RefreshCw,
  Scissors,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  DriveInfo,
  FileClipboardState,
  FileEntry,
  SessionPermissions,
  SessionRole,
} from '../types';

interface FileManagerViewProps {
  role: SessionRole;
  permissions: SessionPermissions;
  agentConnected: boolean;
  agentDrives: DriveInfo[];
  agentCurrentPath: string;
  agentFiles: FileEntry[];
  agentFsNotice: string | null;
  lastClipboard: { text: string; fromRole: string; ts: number } | null;
  onPushClipboard: (text: string) => void;
  onRequestAgentDrives: () => void;
  onRequestAgentList: (path: string) => void;
  onRequestAgentPaste: (mode: 'copy' | 'cut', paths: string[], destination: string) => void;
  onRequestAgentMkdir: (parentPath: string, name: string) => void;
  onRequestAgentRename: (path: string, newName: string) => void;
  onRequestAgentDelete: (path: string) => void;
}

function formatSize(bytes: number): string {
  if (bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
  return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
}

function renderEntryIcon(entry: FileEntry) {
  if (entry.type === 'directory') {
    return <Folder className="w-4 h-4 text-amber-400 shrink-0" />;
  }
  const ext = (entry.ext || '').toLowerCase();
  if (['.png', '.jpg', '.jpeg', '.gif', '.webp', '.svg'].includes(ext)) {
    return <ImageIcon className="w-4 h-4 text-blue-400 shrink-0" />;
  }
  if (['.csv', '.xlsx', '.xls'].includes(ext)) {
    return <FileSpreadsheet className="w-4 h-4 text-emerald-400 shrink-0" />;
  }
  if (['.txt', '.md', '.json', '.log', '.py', '.ts'].includes(ext)) {
    return <FileText className="w-4 h-4 text-slate-300 shrink-0" />;
  }
  return <File className="w-4 h-4 text-slate-400 shrink-0" />;
}

export function FileManagerView({
  role,
  permissions,
  agentConnected,
  agentDrives,
  agentCurrentPath,
  agentFiles,
  agentFsNotice,
  lastClipboard,
  onPushClipboard,
  onRequestAgentDrives,
  onRequestAgentList,
  onRequestAgentPaste,
  onRequestAgentMkdir,
  onRequestAgentRename,
  onRequestAgentDelete,
}: FileManagerViewProps) {
  const [source, setSource] = useState<'workspace' | 'agent'>('workspace');
  const [drives, setDrives] = useState<DriveInfo[]>([]);
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [fileClipboard, setFileClipboard] = useState<FileClipboardState | null>(null);
  const [notice, setNotice] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [creatingFolder, setCreatingFolder] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [quickTextDraft, setQuickTextDraft] = useState('');
  const [copiedQuickText, setCopiedQuickText] = useState(false);

  // Optional local browser folder picker entries (read-only view via standard file input fallback)
  const [localPickedFolderName, setLocalPickedFolderName] = useState<string | null>(null);
  const [localPickedFiles, setLocalPickedFiles] = useState<FileEntry[]>([]);

  const fileUploadRef = useRef<HTMLInputElement | null>(null);
  const localFolderRef = useRef<HTMLInputElement | null>(null);

  const showToast = useCallback((type: 'ok' | 'err', text: string) => {
    setNotice({ type, text });
    window.setTimeout(() => {
      setNotice((prev) => (prev?.text === text ? null : prev));
    }, 4000);
  }, []);

  const loadWorkspaceDrives = useCallback(async () => {
    try {
      const res = await fetch('/api/files/drives');
      if (res.ok) {
        const data = (await res.json()) as { drives: DriveInfo[] };
        setDrives(data.drives || []);
      }
    } catch {
      // ignore
    }
  }, []);

  const loadWorkspacePath = useCallback(
    async (targetPath: string) => {
      setLoading(true);
      try {
        const res = await fetch(
          `/api/files/list?path=${encodeURIComponent(targetPath)}`,
        );
        const data = (await res.json()) as {
          currentPath?: string;
          entries?: FileEntry[];
          error?: string;
        };
        if (!res.ok) {
          showToast('err', data.error || 'خطا در باز کردن پوشه.');
          return;
        }
        setCurrentPath(data.currentPath || '');
        setEntries(data.entries || []);
        setSelectedPaths([]);
      } catch {
        showToast('err', 'ارتباط با سرور فایل برقرار نشد.');
      } finally {
        setLoading(false);
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (source === 'workspace') {
      void loadWorkspaceDrives();
      void loadWorkspacePath('');
    } else if (source === 'agent' && agentConnected) {
      onRequestAgentDrives();
      onRequestAgentList('');
    }
  }, [
    source,
    agentConnected,
    loadWorkspaceDrives,
    loadWorkspacePath,
    onRequestAgentDrives,
    onRequestAgentList,
  ]);

  useEffect(() => {
    if (agentFsNotice) {
      showToast('ok', agentFsNotice);
      if (source === 'agent') {
        onRequestAgentList(agentCurrentPath);
      }
    }
  }, [agentFsNotice, agentCurrentPath, onRequestAgentList, showToast, source]);

  const activeDrives = source === 'agent' ? agentDrives : drives;
  const activePath = source === 'agent' ? agentCurrentPath : currentPath;
  const activeEntries =
    localPickedFolderName && source === 'workspace' && currentPath === '__local__'
      ? localPickedFiles
      : source === 'agent'
        ? agentFiles
        : entries;

  const filteredEntries = searchQuery.trim()
    ? activeEntries.filter((e) =>
        e.name.toLowerCase().includes(searchQuery.trim().toLowerCase()),
      )
    : activeEntries;

  const filesDisabled = role === 'controller' && !permissions.allowFiles;

  const navigateTo = (targetPath: string) => {
    setLocalPickedFolderName(null);
    if (source === 'agent') {
      onRequestAgentList(targetPath);
      setSelectedPaths([]);
    } else {
      void loadWorkspacePath(targetPath);
    }
  };

  const toggleSelect = (itemPath: string) => {
    setSelectedPaths((prev) =>
      prev.includes(itemPath)
        ? prev.filter((p) => p !== itemPath)
        : [...prev, itemPath],
    );
  };

  const toggleSelectAll = () => {
    if (selectedPaths.length === filteredEntries.length) {
      setSelectedPaths([]);
    } else {
      setSelectedPaths(filteredEntries.map((e) => e.path));
    }
  };

  const copySelected = (mode: 'copy' | 'cut', explicitItems?: FileEntry[]) => {
    const items = explicitItems
      ? explicitItems
      : activeEntries.filter((e) => selectedPaths.includes(e.path));
    if (items.length === 0) return;
    setFileClipboard({
      mode,
      paths: items.map((i) => i.path),
      names: items.map((i) => i.name),
      source,
    });
    showToast(
      'ok',
      `${items.length} مورد ${mode === 'copy' ? 'کپی' : 'برش'} شد. پوشه مقصد را باز کرده و «جای‌گذاری» را بزنید.`,
    );
  };

  const handlePaste = async () => {
    if (!fileClipboard || filesDisabled) return;
    if (source === 'agent') {
      onRequestAgentPaste(fileClipboard.mode, fileClipboard.paths, activePath);
      if (fileClipboard.mode === 'cut') setFileClipboard(null);
      return;
    }
    try {
      const res = await fetch('/api/files/paste', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: fileClipboard.mode,
          paths: fileClipboard.paths,
          destination: activePath,
        }),
      });
      const data = (await res.json()) as { processed?: number; error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'جای‌گذاری انجام نشد.');
        return;
      }
      showToast(
        'ok',
        `${data.processed ?? 0} مورد با موفقیت ${fileClipboard.mode === 'copy' ? 'کپی' : 'منتقل'} شد.`,
      );
      if (fileClipboard.mode === 'cut') setFileClipboard(null);
      await loadWorkspaceDrives();
      await loadWorkspacePath(activePath);
    } catch {
      showToast('err', 'خطا در جای‌گذاری فایل.');
    }
  };

  const handleCreateFolder = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newFolderName.trim();
    if (!trimmed) return;
    if (source === 'agent') {
      onRequestAgentMkdir(activePath, trimmed);
      setNewFolderName('');
      setCreatingFolder(false);
      return;
    }
    try {
      const res = await fetch('/api/files/mkdir', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ parentPath: activePath, name: trimmed }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'ساخت پوشه ناموفق بود.');
        return;
      }
      setNewFolderName('');
      setCreatingFolder(false);
      await loadWorkspaceDrives();
      await loadWorkspacePath(activePath);
    } catch {
      showToast('err', 'خطا در ساخت پوشه.');
    }
  };

  const handleRename = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!renamingPath || !renameValue.trim()) return;
    if (source === 'agent') {
      onRequestAgentRename(renamingPath, renameValue.trim());
      setRenamingPath(null);
      return;
    }
    try {
      const res = await fetch('/api/files/rename', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ path: renamingPath, newName: renameValue.trim() }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        showToast('err', data.error || 'تغییر نام انجام نشد.');
        return;
      }
      setRenamingPath(null);
      await loadWorkspaceDrives();
      await loadWorkspacePath(activePath);
    } catch {
      showToast('err', 'خطا در تغییر نام.');
    }
  };

  const handleDelete = async (item: FileEntry) => {
    if (source === 'agent') {
      onRequestAgentDelete(item.path);
      return;
    }
    try {
      const res = await fetch(
        `/api/files/item?path=${encodeURIComponent(item.path)}`,
        { method: 'DELETE' },
      );
      if (!res.ok) {
        showToast('err', 'حذف مورد انجام نشد.');
        return;
      }
      showToast('ok', `«${item.name}» حذف شد.`);
      await loadWorkspaceDrives();
      await loadWorkspacePath(activePath);
    } catch {
      showToast('err', 'خطا در حذف مورد.');
    }
  };

  const handleUploadChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > 5 * 1024 * 1024) {
      showToast('err', 'حداکثر حجم مجاز برای آپلود ۵ مگابایت است.');
      return;
    }
    const reader = new FileReader();
    reader.onload = async () => {
      const result = String(reader.result || '');
      const base64 = result.includes(',') ? result.split(',')[1] : '';
      if (!base64) return;
      try {
        const res = await fetch('/api/files/upload', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            destination: activePath,
            name: file.name,
            dataBase64: base64,
          }),
        });
        const data = (await res.json()) as { error?: string };
        if (!res.ok) {
          showToast('err', data.error || 'آپلود انجام نشد.');
          return;
        }
        showToast('ok', `فایل «${file.name}» بارگذاری شد.`);
        await loadWorkspacePath(activePath);
      } catch {
        showToast('err', 'خطا در بارگذاری فایل.');
      }
    };
    reader.readAsDataURL(file);
  };

  const handleLocalFolderPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files;
    if (!fileList || fileList.length === 0) return;
    const mapped: FileEntry[] = Array.from(fileList)
      .slice(0, 150)
      .map((f) => ({
        name: f.webkitRelativePath || f.name,
        path: f.webkitRelativePath || f.name,
        type: 'file',
        sizeBytes: f.size,
        modifiedAt: f.lastModified,
        ext: f.name.includes('.') ? `.${f.name.split('.').pop()}` : '',
      }));
    const firstRoot = (fileList[0].webkitRelativePath || 'پوشه محلی').split('/')[0];
    setLocalPickedFolderName(firstRoot);
    setLocalPickedFiles(mapped);
    setCurrentPath('__local__');
  };

  // Keyboard Ctrl+C / Ctrl+X / Ctrl+V inside file manager
  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const tag = (e.target as HTMLElement).tagName;
    if (tag === 'INPUT' || tag === 'TEXTAREA') return;
    if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'c' && selectedPaths.length > 0) {
      e.preventDefault();
      copySelected('copy');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'x' && selectedPaths.length > 0) {
      e.preventDefault();
      copySelected('cut');
    } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'v' && fileClipboard) {
      e.preventDefault();
      void handlePaste();
    }
  };

  const breadcrumbs =
    activePath && activePath !== '__local__'
      ? activePath.replace(/\\/g, '/').split('/').filter(Boolean)
      : [];

  return (
    <div className="space-y-6 outline-none" tabIndex={0} onKeyDown={handleKeyDown}>
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white">
            مدیریت درایوها، پوشه‌ها و کپی/پیست
          </h1>
          <p className="text-sm text-slate-600 dark:text-slate-400">
            مرور درایوها، کپی و برش با میانبرهای Ctrl+C / Ctrl+X / Ctrl+V، آپلود،
            دانلود و همگام‌سازی متن
          </p>
        </div>

        {/* Source Segmented Control */}
        <div className="flex items-center gap-1 p-1 bg-slate-200/70 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl self-start sm:self-auto">
          <button
            type="button"
            onClick={() => {
              setLocalPickedFolderName(null);
              setSource('workspace');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap ${
              source === 'workspace'
                ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            درایو سرور
          </button>
          <button
            type="button"
            disabled={!agentConnected}
            onClick={() => {
              setLocalPickedFolderName(null);
              setSource('agent');
            }}
            className={`px-3 py-1.5 text-xs font-semibold rounded-lg transition-colors disabled:opacity-40 whitespace-nowrap ${
              source === 'agent'
                ? 'bg-white dark:bg-blue-600 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            درایو سیستم مقصد (Agent)
          </button>
        </div>
      </div>

      {filesDisabled && (
        <div className="px-4 py-3 text-sm bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-900/60 text-amber-800 dark:text-amber-200 rounded-xl">
          دسترسی به درایوها و فایل‌ها توسط سیستم میزبان غیرفعال شده است.
        </div>
      )}

      {notice && (
        <div
          className={`px-4 py-3 text-sm rounded-xl border ${
            notice.type === 'ok'
              ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-900/60 text-emerald-800 dark:text-emerald-200'
              : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900/60 text-rose-700 dark:text-rose-200'
          }`}
        >
          {notice.text}
        </div>
      )}

      {/* Main Explorer Split */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-5 items-start">
        {/* Drives Sidebar */}
        <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-4 space-y-4">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <HardDrive className="w-4 h-4 text-blue-500" />
              درایوها و پوشه‌ها
            </span>
          </div>

          <div className="space-y-1">
            {activeDrives.map((drive) => {
              const isActive =
                !localPickedFolderName && activePath === drive.path;
              return (
                <button
                  key={drive.id}
                  type="button"
                  onClick={() => navigateTo(drive.path)}
                  className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-xl text-xs font-medium transition-colors text-right ${
                    isActive
                      ? 'bg-blue-50 dark:bg-blue-500/15 text-blue-700 dark:text-blue-300'
                      : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800/60'
                  }`}
                >
                  <span className="flex items-center gap-2 truncate">
                    {drive.path === '' ? (
                      <HardDrive className="w-3.5 h-3.5 shrink-0" />
                    ) : (
                      <FolderOpen className="w-3.5 h-3.5 shrink-0 text-amber-400" />
                    )}
                    <span className="truncate">{drive.label}</span>
                  </span>
                </button>
              );
            })}
          </div>

          {/* Local Folder Picker */}
          <div className="pt-3 border-t border-slate-200/70 dark:border-slate-800 space-y-2">
            <input
              ref={localFolderRef}
              type="file"
              className="hidden"
              multiple
              webkitdirectory=""
              onChange={handleLocalFolderPick}
            />
            <button
              type="button"
              onClick={() => localFolderRef.current?.click()}
              className="w-full py-2 px-3 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 rounded-xl transition-colors"
            >
              انتخاب پوشه از رایانه من
            </button>
          </div>
        </div>

        {/* Folder Contents Table */}
        <div className="lg:col-span-3 bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl overflow-hidden shadow-sm">
          {/* Toolbar */}
          <div className="p-4 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            {/* Breadcrumb */}
            <div className="flex items-center gap-1.5 text-xs min-w-0 flex-wrap">
              <button
                type="button"
                onClick={() => navigateTo('')}
                className="font-semibold text-blue-600 dark:text-blue-400 hover:underline whitespace-nowrap"
              >
                {localPickedFolderName
                  ? `پوشه محلی: ${localPickedFolderName}`
                  : source === 'agent'
                    ? 'درایو سیستم'
                    : 'ریشه سرور'}
              </button>
              {breadcrumbs.map((part, idx) => {
                const target = breadcrumbs.slice(0, idx + 1).join('/');
                return (
                  <span key={target} className="flex items-center gap-1.5">
                    <span className="text-slate-400">/</span>
                    <button
                      type="button"
                      onClick={() => navigateTo(target)}
                      className="text-slate-700 dark:text-slate-200 hover:text-blue-400 truncate max-w-[140px]"
                    >
                      {part}
                    </button>
                  </span>
                );
              })}
            </div>

            {/* Actions */}
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-1/2 -translate-y-1/2" />
                <input
                  type="text"
                  placeholder="جستجو..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  className="w-32 sm:w-40 pr-8 pl-2.5 py-1.5 text-xs bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-lg text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
                />
              </div>

              <button
                type="button"
                disabled={filesDisabled || Boolean(localPickedFolderName)}
                onClick={() => setCreatingFolder((v) => !v)}
                className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800 disabled:opacity-45 rounded-lg"
              >
                <FolderPlus className="w-3.5 h-3.5" />
                پوشه جدید
              </button>

              {source === 'workspace' && !localPickedFolderName && (
                <>
                  <input
                    ref={fileUploadRef}
                    type="file"
                    className="hidden"
                    onChange={handleUploadChange}
                  />
                  <button
                    type="button"
                    disabled={filesDisabled}
                    onClick={() => fileUploadRef.current?.click()}
                    className="flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 rounded-lg"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    آپلود
                  </button>
                </>
              )}

              <button
                type="button"
                onClick={() => navigateTo(activePath)}
                aria-label="تازه‌سازی"
                className="p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white border border-slate-200 dark:border-slate-700 rounded-lg"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Active Copy / Cut / Paste Bar */}
          {(selectedPaths.length > 0 || fileClipboard) && !localPickedFolderName && (
            <div className="px-4 py-2.5 bg-slate-50 dark:bg-slate-900/90 border-b border-slate-200/80 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3 text-xs">
              <div className="flex flex-wrap items-center gap-2">
                {selectedPaths.length > 0 && (
                  <>
                    <span className="text-slate-500 dark:text-slate-400 tabular-nums">
                      {selectedPaths.length} مورد انتخاب‌شده:
                    </span>
                    <button
                      type="button"
                      onClick={() => copySelected('copy')}
                      className="flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-blue-500 text-slate-800 dark:text-white rounded-md font-medium"
                    >
                      <Copy className="w-3 h-3" />
                      کپی
                    </button>
                    <button
                      type="button"
                      onClick={() => copySelected('cut')}
                      className="flex items-center gap-1 px-2.5 py-1 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-amber-500 text-slate-800 dark:text-white rounded-md font-medium"
                    >
                      <Scissors className="w-3 h-3" />
                      برش
                    </button>
                  </>
                )}
              </div>

              {fileClipboard && (
                <div className="flex items-center gap-2">
                  <span className="text-blue-600 dark:text-blue-400 font-medium">
                    {fileClipboard.paths.length} مورد آماده{' '}
                    {fileClipboard.mode === 'copy' ? 'کپی' : 'انتقال'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handlePaste()}
                    className="flex items-center gap-1 px-3 py-1 bg-blue-600 hover:bg-blue-700 text-white font-semibold rounded-md"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5" />
                    جای‌گذاری اینجا
                  </button>
                  <button
                    type="button"
                    onClick={() => setFileClipboard(null)}
                    className="p-1 text-slate-400 hover:text-rose-500"
                    aria-label="لغو کلیپ‌بورد فایل"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* New Folder Form */}
          {creatingFolder && (
            <form
              onSubmit={handleCreateFolder}
              className="px-4 py-3 bg-blue-50/50 dark:bg-blue-950/20 border-b border-slate-200/80 dark:border-slate-800 flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                maxLength={80}
                placeholder="نام پوشه جدید..."
                value={newFolderName}
                onChange={(e) => setNewFolderName(e.target.value)}
                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-[#080D18] border border-slate-200 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white"
              />
              <button
                type="submit"
                className="px-3 py-1.5 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 rounded-lg"
              >
                ایجاد
              </button>
              <button
                type="button"
                onClick={() => setCreatingFolder(false)}
                className="px-2.5 py-1.5 text-xs text-slate-500 hover:text-slate-800 dark:hover:text-white"
              >
                انصراف
              </button>
            </form>
          )}

          {/* Entries Table */}
          {filteredEntries.length === 0 ? (
            <div className="px-6 py-12 text-center text-xs text-slate-500 dark:text-slate-400">
              {loading ? 'در حال بارگذاری محتوای پوشه...' : 'این پوشه خالی است.'}
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-xs">
                <thead>
                  <tr className="border-b border-slate-200/80 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                    <th className="py-2.5 px-4 w-10 text-right">
                      <input
                        type="checkbox"
                        checked={
                          filteredEntries.length > 0 &&
                          selectedPaths.length === filteredEntries.length
                        }
                        onChange={toggleSelectAll}
                        className="accent-blue-600"
                      />
                    </th>
                    <th className="py-2.5 px-3 text-right font-medium">نام</th>
                    <th className="py-2.5 px-3 text-right font-medium">حجم</th>
                    <th className="py-2.5 px-3 text-right font-medium">تاریخ تغییر</th>
                    <th className="py-2.5 px-4 text-left font-medium">عملیات</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                  {filteredEntries.map((item) => (
                    <tr
                      key={item.path}
                      className="hover:bg-slate-50 dark:hover:bg-slate-800/40 transition-colors"
                    >
                      <td className="py-2.5 px-4">
                        <input
                          type="checkbox"
                          checked={selectedPaths.includes(item.path)}
                          onChange={() => toggleSelect(item.path)}
                          className="accent-blue-600"
                        />
                      </td>
                      <td className="py-2.5 px-3">
                        {renamingPath === item.path ? (
                          <form onSubmit={handleRename} className="flex items-center gap-2">
                            <input
                              type="text"
                              autoFocus
                              value={renameValue}
                              onChange={(e) => setRenameValue(e.target.value)}
                              className="px-2 py-1 text-xs bg-white dark:bg-[#080D18] border border-blue-500 rounded"
                            />
                            <button
                              type="submit"
                              className="text-blue-500 font-semibold"
                            >
                              ثبت
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingPath(null)}
                              className="text-slate-400"
                            >
                              لغو
                            </button>
                          </form>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              if (item.type === 'directory') navigateTo(item.path);
                            }}
                            className={`flex items-center gap-2.5 text-right font-medium ${
                              item.type === 'directory'
                                ? 'text-slate-900 dark:text-white hover:text-blue-500'
                                : 'text-slate-700 dark:text-slate-200 cursor-default'
                            }`}
                          >
                            {renderEntryIcon(item)}
                            <span className="truncate max-w-[260px]">{item.name}</span>
                          </button>
                        )}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums ltr-dir text-right text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {item.type === 'directory' ? 'پوشه' : formatSize(item.sizeBytes)}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-500 dark:text-slate-400 whitespace-nowrap">
                        {new Date(item.modifiedAt).toLocaleDateString('fa-IR')}
                      </td>
                      <td className="py-2.5 px-4">
                        {!localPickedFolderName && (
                          <div className="flex items-center justify-end gap-1">
                            <button
                              type="button"
                              onClick={() => copySelected('copy', [item])}
                              title="کپی"
                              className="p-1.5 text-slate-400 hover:text-blue-400 rounded"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => copySelected('cut', [item])}
                              title="برش"
                              className="p-1.5 text-slate-400 hover:text-amber-400 rounded"
                            >
                              <Scissors className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setRenamingPath(item.path);
                                setRenameValue(item.name);
                              }}
                              title="تغییر نام"
                              className="p-1.5 text-slate-400 hover:text-slate-900 dark:hover:text-white rounded"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            {source === 'workspace' && item.type === 'file' && (
                              <a
                                href={`/api/files/download?path=${encodeURIComponent(item.path)}`}
                                download={item.name}
                                title="دانلود"
                                className="p-1.5 text-slate-400 hover:text-emerald-400 rounded"
                              >
                                <Download className="w-3.5 h-3.5" />
                              </a>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDelete(item)}
                              title="حذف"
                              className="p-1.5 text-slate-400 hover:text-rose-500 rounded"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>

      {/* Quick Text Copy & Paste Sync Strip */}
      <div className="bg-white dark:bg-[#0E1628] border border-slate-200/80 dark:border-slate-800/90 rounded-2xl p-5 grid grid-cols-1 lg:grid-cols-2 gap-5">
        <div className="space-y-2.5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
            کپی و پیست متن بین دو سیستم
          </h2>
          <div className="flex items-center gap-2">
            <input
              type="text"
              value={quickTextDraft}
              onChange={(e) => setQuickTextDraft(e.target.value)}
              placeholder="متن، مسیر پوشه یا لینک برای ارسال به سیستم مقابل..."
              className="flex-1 px-3.5 py-2 text-xs bg-slate-50 dark:bg-[#080D18] border border-slate-200 dark:border-slate-800 rounded-xl text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-blue-500/40"
            />
            <button
              type="button"
              disabled={!quickTextDraft || role === 'none' || !permissions.allowClipboard}
              onClick={() => {
                onPushClipboard(quickTextDraft);
                setQuickTextDraft('');
                showToast('ok', 'متن به کلیپ‌بورد سیستم مقابل ارسال شد.');
              }}
              className="flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 hover:bg-blue-700 disabled:opacity-45 rounded-xl whitespace-nowrap"
            >
              <ClipboardCopy className="w-3.5 h-3.5" />
              ارسال
            </button>
          </div>
        </div>

        <div className="space-y-2.5">
          <div className="flex items-center justify-between text-xs">
            <span className="font-semibold text-slate-700 dark:text-slate-200">
              آخرین متن دریافتی
            </span>
            {lastClipboard && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    await navigator.clipboard.writeText(lastClipboard.text);
                    setCopiedQuickText(true);
                    window.setTimeout(() => setCopiedQuickText(false), 1600);
                  } catch {
                    // ignore
                  }
                }}
                className="flex items-center gap-1 text-blue-500 font-medium"
              >
                {copiedQuickText ? (
                  <Check className="w-3.5 h-3.5" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
                {copiedQuickText ? 'کپی شد' : 'کپی در حافظه من'}
              </button>
            )}
          </div>
          <div className="text-xs font-mono text-slate-600 dark:text-slate-300 bg-slate-50 dark:bg-[#080D18] border border-slate-200/80 dark:border-slate-800 rounded-xl px-3.5 py-2 truncate">
            {lastClipboard ? lastClipboard.text : 'هنوز متنی دریافت نشده است.'}
          </div>
        </div>
      </div>
    </div>
  );
}
