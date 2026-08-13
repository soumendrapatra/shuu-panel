/**
 * File Manager component — list, browse, upload, create, delete, rename, edit files.
 */

import React, { useEffect, useState, useCallback, useRef } from 'react';
import {
  Folder, FileText, File, Trash2, Edit2, Download, Upload,
  Plus, FolderPlus, RefreshCw, ChevronRight, X, Save
} from 'lucide-react';
import { files as filesApi } from '../api/client';
import type { FileEntry } from '../api/client';
import { Modal, ConfirmModal, Spinner } from './UI';
import { useToast } from './Toast';
import { format } from 'date-fns';
import MonacoEditor from '@monaco-editor/react';

const TEXT_EXTENSIONS = new Set([
  '.js', '.ts', '.tsx', '.jsx', '.json', '.py', '.txt', '.md',
  '.yml', '.yaml', '.env', '.cfg', '.ini', '.sh', '.html', '.css',
  '.toml', '.rs', '.go', '.java', '.rb', '.php', '.xml', '.sql',
  '.gitignore', '.dockerignore',
]);

function isTextFile(name: string): boolean {
  const dot = name.lastIndexOf('.');
  if (dot === -1) return true; // no extension — assume text
  const ext = name.slice(dot).toLowerCase();
  return TEXT_EXTENSIONS.has(ext);
}

function formatSize(bytes: number): string {
  if (bytes === 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}

function getEditorLanguage(name: string): string {
  const ext = name.split('.').pop()?.toLowerCase();
  const langMap: Record<string, string> = {
    js: 'javascript', ts: 'typescript', tsx: 'typescript', jsx: 'javascript',
    py: 'python', json: 'json', md: 'markdown', yml: 'yaml', yaml: 'yaml',
    sh: 'shell', html: 'html', css: 'css', sql: 'sql', rs: 'rust',
  };
  return langMap[ext || ''] || 'plaintext';
}

interface FileManagerProps {
  serverId: string;
}

export function FileManager({ serverId }: FileManagerProps) {
  const toast = useToast();
  const [currentPath, setCurrentPath] = useState('');
  const [entries, setEntries] = useState<FileEntry[]>([]);
  const [loading, setLoading] = useState(true);

  const [editFile, setEditFile] = useState<{ path: string; content: string } | null>(null);
  const [editDirty, setEditDirty] = useState(false);
  const [editSaving, setEditSaving] = useState(false);

  const [deleteTarget, setDeleteTarget] = useState<FileEntry | null>(null);
  const [renameTarget, setRenameTarget] = useState<FileEntry | null>(null);
  const [renameTo, setRenameTo] = useState('');
  const [newItemModal, setNewItemModal] = useState<'file' | 'folder' | null>(null);
  const [newItemName, setNewItemName] = useState('');

  const uploadRef = useRef<HTMLInputElement>(null);
  const [uploading, setUploading] = useState(false);

  const load = useCallback(async (path = currentPath) => {
    setLoading(true);
    try {
      const res = await filesApi.list(serverId, path || '.');
      setEntries(res.data);
    } catch (err: any) {
      toast.error(err.message || 'Failed to list files');
    } finally {
      setLoading(false);
    }
  }, [serverId, currentPath, toast]);

  useEffect(() => { load(); }, [currentPath]);

  const navigateTo = (path: string) => {
    setCurrentPath(path);
  };

  const breadcrumbs = currentPath
    ? ['', ...currentPath.split('/').filter(Boolean)]
    : [''];

  const openFile = async (entry: FileEntry) => {
    if (entry.type === 'directory') {
      navigateTo(entry.path);
      return;
    }
    if (!isTextFile(entry.name)) {
      toast.info('Binary file — download to view');
      return;
    }
    try {
      const res = await filesApi.read(serverId, entry.path);
      setEditFile({ path: entry.path, content: res.data.content });
      setEditDirty(false);
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const saveFile = async () => {
    if (!editFile) return;
    setEditSaving(true);
    try {
      await filesApi.write(serverId, editFile.path, editFile.content);
      toast.success('File saved');
      setEditDirty(false);
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setEditSaving(false);
    }
  };

  const doDelete = async () => {
    if (!deleteTarget) return;
    try {
      await filesApi.delete(serverId, deleteTarget.path);
      toast.success('Deleted');
      setDeleteTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const doRename = async () => {
    if (!renameTarget) return;
    const dir = currentPath || '.';
    const newPath = dir === '.' ? renameTo : `${dir}/${renameTo}`;
    try {
      await filesApi.rename(serverId, renameTarget.path, newPath);
      toast.success('Renamed');
      setRenameTarget(null);
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const doCreate = async () => {
    const dir = currentPath || '.';
    const itemPath = dir === '.' ? newItemName : `${dir}/${newItemName}`;
    try {
      if (newItemModal === 'file') {
        await filesApi.createFile(serverId, itemPath);
      } else {
        await filesApi.mkdir(serverId, itemPath);
      }
      toast.success(`${newItemModal === 'file' ? 'File' : 'Folder'} created`);
      setNewItemModal(null);
      setNewItemName('');
      load();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const uploadedFiles = e.target.files;
    if (!uploadedFiles || uploadedFiles.length === 0) return;

    setUploading(true);
    const formData = new FormData();
    for (const file of Array.from(uploadedFiles)) {
      formData.append('file', file);
    }

    try {
      await filesApi.upload(serverId, formData, currentPath || '.');
      toast.success(`${uploadedFiles.length} file(s) uploaded`);
      load();
    } catch (err: any) {
      toast.error(err.message || 'Upload failed');
    } finally {
      setUploading(false);
      if (uploadRef.current) uploadRef.current.value = '';
    }
  };

  // If editor is open, show editor
  if (editFile) {
    const filename = editFile.path.split('/').pop() || editFile.path;
    return (
      <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-lg)', overflow: 'hidden' }}>
        {/* Editor toolbar */}
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
          padding: '8px 16px', background: 'var(--color-bg-3)',
          borderBottom: '1px solid var(--color-border)',
        }}>
          <div className="flex items-center gap-3">
            <FileText size={15} style={{ color: 'var(--color-accent-2)' }} />
            <span style={{ fontFamily: 'var(--font-mono)', fontSize: 13 }}>
              {editFile.path}
              {editDirty && <span style={{ color: 'var(--color-warning)', marginLeft: 6 }}>●</span>}
            </span>
          </div>
          <div className="flex gap-2">
            <button className="btn btn-primary btn-sm" onClick={saveFile} disabled={!editDirty || editSaving}>
              {editSaving ? <Spinner size="sm" /> : <Save size={13} />}
              Save
            </button>
            <button
              className="btn btn-ghost btn-sm"
              onClick={() => {
                if (editDirty && !confirm('Discard unsaved changes?')) return;
                setEditFile(null);
              }}
            >
              <X size={13} /> Close
            </button>
          </div>
        </div>

        {/* Monaco editor */}
        <MonacoEditor
          height="500px"
          language={getEditorLanguage(filename)}
          value={editFile.content}
          theme="vs-dark"
          onChange={(val) => {
            setEditFile((f) => f ? { ...f, content: val || '' } : null);
            setEditDirty(true);
          }}
          options={{
            fontSize: 13,
            fontFamily: 'JetBrains Mono, Fira Code, monospace',
            minimap: { enabled: false },
            scrollBeyondLastLine: false,
            lineNumbers: 'on',
            wordWrap: 'on',
            padding: { top: 12 },
          }}
        />
      </div>
    );
  }

  return (
    <div className="file-manager">
      {/* Toolbar */}
      <div className="file-manager-toolbar">
        {/* Breadcrumbs */}
        <div className="breadcrumbs">
          {breadcrumbs.map((part, idx) => {
            const pathTo = breadcrumbs.slice(1, idx + 1).join('/');
            const isCurrent = idx === breadcrumbs.length - 1;
            return (
              <React.Fragment key={idx}>
                {idx > 0 && <span className="breadcrumb-sep"><ChevronRight size={12} /></span>}
                <span
                  className={`breadcrumb-item${isCurrent ? ' current' : ''}`}
                  onClick={() => !isCurrent && navigateTo(pathTo)}
                >
                  {idx === 0 ? '/' : part}
                </span>
              </React.Fragment>
            );
          })}
        </div>

        {/* Actions */}
        <div className="flex gap-2">
          <button className="btn btn-ghost btn-sm" onClick={() => load()} disabled={loading}>
            <RefreshCw size={13} /> Refresh
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setNewItemModal('file'); setNewItemName(''); }}>
            <Plus size={13} /> File
          </button>
          <button className="btn btn-ghost btn-sm" onClick={() => { setNewItemModal('folder'); setNewItemName(''); }}>
            <FolderPlus size={13} /> Folder
          </button>
          <button
            className="btn btn-secondary btn-sm"
            onClick={() => uploadRef.current?.click()}
            disabled={uploading}
          >
            {uploading ? <Spinner size="sm" /> : <Upload size={13} />}
            Upload
          </button>
          <input
            ref={uploadRef}
            type="file"
            multiple
            style={{ display: 'none' }}
            onChange={handleUpload}
            id="file-upload-input"
          />
        </div>
      </div>

      {/* File list */}
      <div className="file-list">
        {loading ? (
          <div style={{ display: 'flex', justifyContent: 'center', padding: 32 }}>
            <Spinner />
          </div>
        ) : entries.length === 0 ? (
          <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--color-text-3)', fontSize: 13 }}>
            Empty directory
          </div>
        ) : (
          entries.map((entry) => (
            <div key={entry.path} className="file-item" onDoubleClick={() => openFile(entry)}>
              <div className="file-icon">
                {entry.type === 'directory'
                  ? <Folder size={18} style={{ color: '#f59e0b' }} />
                  : isTextFile(entry.name)
                    ? <FileText size={18} style={{ color: 'var(--color-accent-2)' }} />
                    : <File size={18} style={{ color: 'var(--color-text-3)' }} />
                }
              </div>
              <div className="file-name">{entry.name}{entry.isSymlink ? ' ↪' : ''}</div>
              <div className="file-meta">
                {entry.type === 'file' && <span>{formatSize(entry.size)}</span>}
                <span>{format(new Date(entry.modifiedAt), 'MMM d, HH:mm')}</span>
              </div>

              {/* Actions */}
              <div className="flex gap-1" onClick={(e) => e.stopPropagation()}>
                {isTextFile(entry.name) && entry.type === 'file' && (
                  <button
                    className="btn btn-ghost btn-sm btn-icon"
                    onClick={() => openFile(entry)}
                    title="Edit"
                  >
                    <Edit2 size={13} />
                  </button>
                )}
                {entry.type === 'file' && (
                  <a
                    href={filesApi.downloadUrl(serverId, entry.path)}
                    download={entry.name}
                    className="btn btn-ghost btn-sm btn-icon"
                    title="Download"
                  >
                    <Download size={13} />
                  </a>
                )}
                <button
                  className="btn btn-ghost btn-sm btn-icon"
                  onClick={() => { setRenameTarget(entry); setRenameTo(entry.name); }}
                  title="Rename"
                >
                  <Edit2 size={13} />
                </button>
                <button
                  className="btn btn-ghost btn-sm btn-icon"
                  onClick={() => setDeleteTarget(entry)}
                  title="Delete"
                  style={{ color: 'var(--color-danger)' }}
                >
                  <Trash2 size={13} />
                </button>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Delete confirm */}
      <ConfirmModal
        open={!!deleteTarget}
        onClose={() => setDeleteTarget(null)}
        onConfirm={doDelete}
        title="Delete Item"
        message={`Delete "${deleteTarget?.name}"? This cannot be undone.`}
        confirmLabel="Delete"
        danger
      />

      {/* Rename modal */}
      <Modal
        open={!!renameTarget}
        onClose={() => setRenameTarget(null)}
        title="Rename"
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setRenameTarget(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={doRename} disabled={!renameTo}>Rename</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">New name</label>
          <input
            className="form-input"
            value={renameTo}
            onChange={(e) => setRenameTo(e.target.value)}
            autoFocus
            onKeyDown={(e) => { if (e.key === 'Enter') doRename(); }}
          />
        </div>
      </Modal>

      {/* New item modal */}
      <Modal
        open={!!newItemModal}
        onClose={() => setNewItemModal(null)}
        title={newItemModal === 'file' ? 'Create File' : 'Create Folder'}
        footer={
          <>
            <button className="btn btn-ghost" onClick={() => setNewItemModal(null)}>Cancel</button>
            <button className="btn btn-primary" onClick={doCreate} disabled={!newItemName}>Create</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">{newItemModal === 'file' ? 'File name' : 'Folder name'}</label>
          <input
            className="form-input"
            value={newItemName}
            onChange={(e) => setNewItemName(e.target.value)}
            placeholder={newItemModal === 'file' ? 'e.g. index.js' : 'e.g. src'}
            autoFocus
            onKeyDown={(e) => { if (e.key === 'Enter') doCreate(); }}
          />
        </div>
      </Modal>
    </div>
  );
}
