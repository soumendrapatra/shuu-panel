/**
 * File manager service — all file operations are jailed to server root via safePath().
 */

import fs from 'fs';
import path from 'path';
import { safePath, sanitizeFilename } from '../security/pathSafety';
import { config } from '../config';

export interface FileEntry {
  name: string;
  path: string;  // relative to server root
  type: 'file' | 'directory';
  size: number;
  modifiedAt: string;
  isSymlink: boolean;
}

/**
 * Get the absolute server root directory.
 */
export function getServerRoot(serverId: string): string {
  return path.join(config.serverRoot, serverId);
}

/**
 * Ensure the server directory exists.
 */
export function ensureServerDirectory(serverId: string): void {
  const root = getServerRoot(serverId);
  fs.mkdirSync(root, { recursive: true });
}

/**
 * List directory contents.
 */
export async function listDirectory(
  serverId: string,
  dirPath: string
): Promise<FileEntry[]> {
  const root = getServerRoot(serverId);
  const target = safePath(root, dirPath || '.');

  const entries = fs.readdirSync(target, { withFileTypes: true });
  const results: FileEntry[] = [];

  for (const entry of entries) {
    const entryPath = path.join(target, entry.name);
    const relPath = path.relative(root, entryPath);

    let size = 0;
    let modifiedAt = new Date().toISOString();
    let isSymlink = entry.isSymbolicLink();

    try {
      const stat = fs.lstatSync(entryPath);
      size = stat.isDirectory() ? 0 : stat.size;
      modifiedAt = stat.mtime.toISOString();
    } catch {
      continue;
    }

    results.push({
      name: entry.name,
      path: relPath,
      type: entry.isDirectory() || (isSymlink && fs.statSync(entryPath).isDirectory())
        ? 'directory'
        : 'file',
      size,
      modifiedAt,
      isSymlink,
    });
  }

  // Sort: directories first, then files, both alphabetical
  results.sort((a, b) => {
    if (a.type !== b.type) return a.type === 'directory' ? -1 : 1;
    return a.name.localeCompare(b.name);
  });

  return results;
}

/**
 * Read a text file for editing.
 */
export async function readFile(
  serverId: string,
  filePath: string
): Promise<string> {
  const root = getServerRoot(serverId);
  const target = safePath(root, filePath);
  const stat = fs.statSync(target);
  if (stat.isDirectory()) throw new Error('Path is a directory');
  if (stat.size > 10 * 1024 * 1024) throw new Error('File too large to edit (>10MB)');
  return fs.readFileSync(target, 'utf8');
}

/**
 * Write a text file.
 */
export async function writeFile(
  serverId: string,
  filePath: string,
  content: string
): Promise<void> {
  const root = getServerRoot(serverId);
  const target = safePath(root, filePath);
  // Ensure parent directory exists
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, content, 'utf8');
}

/**
 * Create a new empty file.
 */
export async function createFile(
  serverId: string,
  filePath: string
): Promise<void> {
  const root = getServerRoot(serverId);
  const target = safePath(root, filePath);
  if (fs.existsSync(target)) throw new Error('File already exists');
  fs.mkdirSync(path.dirname(target), { recursive: true });
  fs.writeFileSync(target, '');
}

/**
 * Create a new directory.
 */
export async function createDirectory(
  serverId: string,
  dirPath: string
): Promise<void> {
  const root = getServerRoot(serverId);
  const target = safePath(root, dirPath);
  fs.mkdirSync(target, { recursive: true });
}

/**
 * Delete a file or directory (recursive).
 */
export async function deletePath(
  serverId: string,
  targetPath: string
): Promise<void> {
  const root = getServerRoot(serverId);
  const target = safePath(root, targetPath);

  // Never allow deleting the root itself
  if (target === root || target === path.resolve(root)) {
    throw new Error('Cannot delete the server root directory');
  }

  const stat = fs.lstatSync(target);
  if (stat.isDirectory()) {
    fs.rmSync(target, { recursive: true, force: true });
  } else {
    fs.unlinkSync(target);
  }
}

/**
 * Rename/move a file or directory within the server root.
 */
export async function renamePath(
  serverId: string,
  oldPath: string,
  newPath: string
): Promise<void> {
  const root = getServerRoot(serverId);
  const src = safePath(root, oldPath);
  const dst = safePath(root, newPath);
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.renameSync(src, dst);
}

/**
 * Resolve the absolute path of a file for streaming download.
 * Returns the safe absolute path.
 */
export function resolveForDownload(serverId: string, filePath: string): string {
  const root = getServerRoot(serverId);
  const target = safePath(root, filePath);
  if (!fs.existsSync(target)) throw new Error('File not found');
  const stat = fs.statSync(target);
  if (stat.isDirectory()) throw new Error('Cannot download a directory');
  return target;
}

/**
 * Write an uploaded file buffer to the server directory.
 */
export async function saveUpload(
  serverId: string,
  destDir: string,
  filename: string,
  buffer: Buffer
): Promise<void> {
  const root = getServerRoot(serverId);
  const safeFilename = sanitizeFilename(filename);
  const dirPath = safePath(root, destDir || '.');
  const filePath = path.join(dirPath, safeFilename);

  // Re-verify the final combined path
  safePath(root, path.relative(root, filePath));

  fs.mkdirSync(dirPath, { recursive: true });
  fs.writeFileSync(filePath, buffer);
}

/**
 * Get total disk usage for a server directory in bytes.
 */
export function getDiskUsage(serverId: string): number {
  const root = getServerRoot(serverId);
  if (!fs.existsSync(root)) return 0;
  return calculateDirSize(root);
}

function calculateDirSize(dir: string): number {
  let total = 0;
  try {
    const entries = fs.readdirSync(dir, { withFileTypes: true });
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue; // skip symlinks to prevent loops
      if (entry.isDirectory()) {
        total += calculateDirSize(full);
      } else {
        try {
          total += fs.statSync(full).size;
        } catch {
          // ignore
        }
      }
    }
  } catch {
    // ignore
  }
  return total;
}
