"use strict";
/**
 * Security module: path traversal prevention, safe path resolution.
 *
 * CRITICAL: Every file operation that uses a user-supplied path MUST call safePath().
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.ForbiddenPathError = void 0;
exports.safePath = safePath;
exports.sanitizeFilename = sanitizeFilename;
exports.validatePackageName = validatePackageName;
const path_1 = __importDefault(require("path"));
const fs_1 = __importDefault(require("fs"));
class ForbiddenPathError extends Error {
    constructor(message = 'Path traversal or symlink escape detected') {
        super(message);
        this.name = 'ForbiddenPathError';
    }
}
exports.ForbiddenPathError = ForbiddenPathError;
/**
 * Safely resolve a user-supplied path relative to a server root.
 *
 * Protection against:
 * - ../../../etc/passwd traversal
 * - Absolute paths (/etc/passwd)
 * - Null bytes
 * - URL-encoded traversal
 * - Double slashes
 * - Symlink escapes (resolves symlinks and re-checks boundary)
 *
 * @param serverRoot - Absolute path that acts as the jail (e.g. /opt/panel/servers/srv_abc)
 * @param userInput  - Untrusted path string from client
 * @returns Absolute safe path guaranteed to be inside serverRoot
 * @throws ForbiddenPathError if path escapes the jail
 */
function safePath(serverRoot, userInput) {
    // Reject null bytes
    if (userInput.includes('\0')) {
        throw new ForbiddenPathError('Path contains null bytes');
    }
    // Reject obvious absolute paths (Linux)
    if (userInput.startsWith('/')) {
        throw new ForbiddenPathError('Absolute paths are not allowed');
    }
    // Normalize the root (resolve symlinks on the root itself)
    let realRoot;
    try {
        realRoot = fs_1.default.realpathSync(serverRoot);
    }
    catch {
        // If root doesn't exist yet, fall back to path.resolve normalization
        realRoot = path_1.default.resolve(serverRoot);
    }
    // Resolve the user path relative to root
    const resolved = path_1.default.resolve(realRoot, userInput);
    // Check that resolved path is within root
    // Use trailing separator to prevent /opt/servers/abc123 matching /opt/servers/abc
    const rootWithSep = realRoot.endsWith(path_1.default.sep) ? realRoot : realRoot + path_1.default.sep;
    if (resolved !== realRoot && !resolved.startsWith(rootWithSep)) {
        throw new ForbiddenPathError(`Path escapes server root: ${userInput}`);
    }
    // Now check symlink resolution of the resolved path (symlink attack prevention)
    // Only possible if the path exists; skip check if it doesn't exist yet (e.g. file create)
    if (fs_1.default.existsSync(resolved)) {
        let realResolved;
        try {
            realResolved = fs_1.default.realpathSync(resolved);
        }
        catch {
            throw new ForbiddenPathError('Could not resolve real path');
        }
        if (realResolved !== realRoot && !realResolved.startsWith(rootWithSep)) {
            throw new ForbiddenPathError(`Symlink escape detected: ${userInput} -> ${realResolved}`);
        }
    }
    return resolved;
}
/**
 * Sanitize a filename component (not a full path).
 * Strips path separators and other dangerous characters.
 * Returns the sanitized filename.
 */
function sanitizeFilename(name) {
    if (!name || typeof name !== 'string') {
        throw new ForbiddenPathError('Filename must be a non-empty string');
    }
    // Remove null bytes
    let safe = name.replace(/\0/g, '');
    // Remove path separators (both Unix and Windows)
    safe = safe.replace(/[/\\]/g, '');
    // Remove leading/trailing whitespace
    safe = safe.trim();
    if (!safe) {
        throw new ForbiddenPathError('Filename is empty after sanitization');
    }
    // Disallow pure . or .. after stripping
    if (safe === '.' || safe === '..') {
        throw new ForbiddenPathError('Invalid filename: . or ..');
    }
    return safe;
}
/**
 * Validate a package name to prevent shell injection via npm/pip install.
 */
function validatePackageName(name) {
    // npm: @scope/package or package — allow version specifier
    // pip: package name with optional version
    const npmRe = /^(@[a-zA-Z0-9-_]+\/)?[a-zA-Z0-9-_.]+(@[\w.^~>=<|,-]+)?$/;
    const pipRe = /^[a-zA-Z0-9-_.]+([>=<!]=?[\w.*]+)?$/;
    return npmRe.test(name) || pipRe.test(name);
}
//# sourceMappingURL=pathSafety.js.map