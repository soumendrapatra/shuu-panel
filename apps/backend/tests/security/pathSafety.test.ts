/**
 * Unit tests for safePath() — path traversal and symlink attack prevention.
 */

import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import os from 'os';
import { safePath, sanitizeFilename } from '../../src/security/pathSafety';

let tmpDir: string;
let serverRoot: string;

beforeEach(() => {
  tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'panel-test-'));
  serverRoot = path.join(tmpDir, 'servers', 'test-server');
  fs.mkdirSync(serverRoot, { recursive: true });
});

afterEach(() => {
  fs.rmSync(tmpDir, { recursive: true, force: true });
});

describe('safePath()', () => {
  it('allows normal file access', () => {
    fs.writeFileSync(path.join(serverRoot, 'index.js'), 'hello');
    const result = safePath(serverRoot, 'index.js');
    expect(result).toBe(path.join(serverRoot, 'index.js'));
  });

  it('allows nested directory access', () => {
    fs.mkdirSync(path.join(serverRoot, 'src', 'utils'), { recursive: true });
    const result = safePath(serverRoot, 'src/utils');
    expect(result).toContain('src');
  });

  it('rejects ../  path traversal', () => {
    expect(() => safePath(serverRoot, '../etc/passwd')).toThrow();
  });

  it('rejects deep ../../../ traversal', () => {
    expect(() => safePath(serverRoot, '../../../etc/shadow')).toThrow();
  });

  it('rejects absolute paths', () => {
    expect(() => safePath(serverRoot, '/etc/passwd')).toThrow();
  });

  it('rejects null bytes', () => {
    expect(() => safePath(serverRoot, 'file\0.txt')).toThrow();
  });

  it('rejects path that resolves exactly to root going up', () => {
    // Attempt: 'subdir/../../..' — resolves to parent of server root
    expect(() => safePath(serverRoot, 'subdir/../../..')).toThrow();
  });

  it('allows access to root itself (empty path)', () => {
    const result = safePath(serverRoot, '.');
    expect(result).toBe(path.resolve(serverRoot));
  });

  it('rejects Windows-style path separators used for traversal', () => {
    if (process.platform === 'win32') {
      expect(() => safePath(serverRoot, '..\\etc\\passwd')).toThrow();
    } else {
      // On Linux these are literal filename chars, but the null byte check should handle injection
      // The resolved path should still be within root
      // Windows-style paths like ..\etc\passwd should not escape on Linux
      // as backslash is a valid filename character, path.resolve treats it literally
      const result = safePath(serverRoot, '..\\etc\\passwd');
      // On Linux: resolves to serverRoot + '/..\\etc\\passwd' which is a literal filename
      // This should be INSIDE the root (the backslash is part of the filename)
      expect(result).toContain(serverRoot);
    }
  });

  // Symlink attack test (only runs where symlinks are supported)
  it('rejects symlink escapes', () => {
    // Create a file outside the root
    const secret = path.join(tmpDir, 'secret.txt');
    fs.writeFileSync(secret, 'secret content');

    // Create a symlink inside the server root pointing outside
    const symlinkPath = path.join(serverRoot, 'evil-link');
    try {
      fs.symlinkSync(secret, symlinkPath);
    } catch {
      // Symlinks might not be supported in all test envs
      return;
    }

    expect(() => safePath(serverRoot, 'evil-link')).toThrow();
  });
});

describe('sanitizeFilename()', () => {
  it('allows normal filenames', () => {
    expect(sanitizeFilename('index.js')).toBe('index.js');
    expect(sanitizeFilename('my-file_v2.txt')).toBe('my-file_v2.txt');
    expect(sanitizeFilename('.env')).toBe('.env');
  });

  it('strips path separators', () => {
    expect(sanitizeFilename('../../etc/passwd')).toBe('....etcpasswd');
    // Actually: strips all / and \ characters
    const result = sanitizeFilename('evil/path');
    expect(result).not.toContain('/');
  });

  it('rejects . and .. as filenames', () => {
    expect(() => sanitizeFilename('.')).toThrow();
    expect(() => sanitizeFilename('..')).toThrow();
  });

  it('strips null bytes', () => {
    const result = sanitizeFilename('file\0name.txt');
    expect(result).not.toContain('\0');
  });
});
