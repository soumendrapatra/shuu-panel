"use strict";
/**
 * File manager service — all file operations are jailed to server root via safePath().
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.getServerRoot = getServerRoot;
exports.ensureServerDirectory = ensureServerDirectory;
exports.listDirectory = listDirectory;
exports.readFile = readFile;
exports.writeFile = writeFile;
exports.createFile = createFile;
exports.createDirectory = createDirectory;
exports.deletePath = deletePath;
exports.renamePath = renamePath;
exports.resolveForDownload = resolveForDownload;
exports.saveUpload = saveUpload;
exports.getDiskUsage = getDiskUsage;
const fs_1 = __importDefault(require("fs"));
const path_1 = __importDefault(require("path"));
const pathSafety_1 = require("../security/pathSafety");
const config_1 = require("../config");
/**
 * Get the absolute server root directory.
 */
function getServerRoot(serverId) {
    return path_1.default.join(config_1.config.serverRoot, serverId);
}
/**
 * Ensure the server directory exists.
 */
function ensureServerDirectory(serverId) {
    const root = getServerRoot(serverId);
    fs_1.default.mkdirSync(root, { recursive: true });
}
/**
 * List directory contents.
 */
async function listDirectory(serverId, dirPath) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, dirPath || '.');
    const entries = fs_1.default.readdirSync(target, { withFileTypes: true });
    const results = [];
    for (const entry of entries) {
        const entryPath = path_1.default.join(target, entry.name);
        const relPath = path_1.default.relative(root, entryPath);
        let size = 0;
        let modifiedAt = new Date().toISOString();
        let isSymlink = entry.isSymbolicLink();
        try {
            const stat = fs_1.default.lstatSync(entryPath);
            size = stat.isDirectory() ? 0 : stat.size;
            modifiedAt = stat.mtime.toISOString();
        }
        catch {
            continue;
        }
        results.push({
            name: entry.name,
            path: relPath,
            type: entry.isDirectory() || (isSymlink && fs_1.default.statSync(entryPath).isDirectory())
                ? 'directory'
                : 'file',
            size,
            modifiedAt,
            isSymlink,
        });
    }
    // Sort: directories first, then files, both alphabetical
    results.sort((a, b) => {
        if (a.type !== b.type)
            return a.type === 'directory' ? -1 : 1;
        return a.name.localeCompare(b.name);
    });
    return results;
}
/**
 * Read a text file for editing.
 */
async function readFile(serverId, filePath) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, filePath);
    const stat = fs_1.default.statSync(target);
    if (stat.isDirectory())
        throw new Error('Path is a directory');
    if (stat.size > 10 * 1024 * 1024)
        throw new Error('File too large to edit (>10MB)');
    return fs_1.default.readFileSync(target, 'utf8');
}
/**
 * Write a text file.
 */
async function writeFile(serverId, filePath, content) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, filePath);
    // Ensure parent directory exists
    fs_1.default.mkdirSync(path_1.default.dirname(target), { recursive: true });
    fs_1.default.writeFileSync(target, content, 'utf8');
}
/**
 * Create a new empty file.
 */
async function createFile(serverId, filePath) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, filePath);
    if (fs_1.default.existsSync(target))
        throw new Error('File already exists');
    fs_1.default.mkdirSync(path_1.default.dirname(target), { recursive: true });
    fs_1.default.writeFileSync(target, '');
}
/**
 * Create a new directory.
 */
async function createDirectory(serverId, dirPath) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, dirPath);
    fs_1.default.mkdirSync(target, { recursive: true });
}
/**
 * Delete a file or directory (recursive).
 */
async function deletePath(serverId, targetPath) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, targetPath);
    // Never allow deleting the root itself
    if (target === root || target === path_1.default.resolve(root)) {
        throw new Error('Cannot delete the server root directory');
    }
    const stat = fs_1.default.lstatSync(target);
    if (stat.isDirectory()) {
        fs_1.default.rmSync(target, { recursive: true, force: true });
    }
    else {
        fs_1.default.unlinkSync(target);
    }
}
/**
 * Rename/move a file or directory within the server root.
 */
async function renamePath(serverId, oldPath, newPath) {
    const root = getServerRoot(serverId);
    const src = (0, pathSafety_1.safePath)(root, oldPath);
    const dst = (0, pathSafety_1.safePath)(root, newPath);
    fs_1.default.mkdirSync(path_1.default.dirname(dst), { recursive: true });
    fs_1.default.renameSync(src, dst);
}
/**
 * Resolve the absolute path of a file for streaming download.
 * Returns the safe absolute path.
 */
function resolveForDownload(serverId, filePath) {
    const root = getServerRoot(serverId);
    const target = (0, pathSafety_1.safePath)(root, filePath);
    if (!fs_1.default.existsSync(target))
        throw new Error('File not found');
    const stat = fs_1.default.statSync(target);
    if (stat.isDirectory())
        throw new Error('Cannot download a directory');
    return target;
}
/**
 * Write an uploaded file buffer to the server directory.
 */
async function saveUpload(serverId, destDir, filename, buffer) {
    const root = getServerRoot(serverId);
    const safeFilename = (0, pathSafety_1.sanitizeFilename)(filename);
    const dirPath = (0, pathSafety_1.safePath)(root, destDir || '.');
    const filePath = path_1.default.join(dirPath, safeFilename);
    // Re-verify the final combined path
    (0, pathSafety_1.safePath)(root, path_1.default.relative(root, filePath));
    fs_1.default.mkdirSync(dirPath, { recursive: true });
    fs_1.default.writeFileSync(filePath, buffer);
}
/**
 * Get total disk usage for a server directory in bytes.
 */
function getDiskUsage(serverId) {
    const root = getServerRoot(serverId);
    if (!fs_1.default.existsSync(root))
        return 0;
    return calculateDirSize(root);
}
function calculateDirSize(dir) {
    let total = 0;
    try {
        const entries = fs_1.default.readdirSync(dir, { withFileTypes: true });
        for (const entry of entries) {
            const full = path_1.default.join(dir, entry.name);
            if (entry.isSymbolicLink())
                continue; // skip symlinks to prevent loops
            if (entry.isDirectory()) {
                total += calculateDirSize(full);
            }
            else {
                try {
                    total += fs_1.default.statSync(full).size;
                }
                catch {
                    // ignore
                }
            }
        }
    }
    catch {
        // ignore
    }
    return total;
}
//# sourceMappingURL=fileManager.js.map