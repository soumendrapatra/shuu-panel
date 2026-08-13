/**
 * Security module: path traversal prevention, safe path resolution.
 *
 * CRITICAL: Every file operation that uses a user-supplied path MUST call safePath().
 */
export declare class ForbiddenPathError extends Error {
    constructor(message?: string);
}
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
export declare function safePath(serverRoot: string, userInput: string): string;
/**
 * Sanitize a filename component (not a full path).
 * Strips path separators and other dangerous characters.
 * Returns the sanitized filename.
 */
export declare function sanitizeFilename(name: string): string;
/**
 * Validate a package name to prevent shell injection via npm/pip install.
 */
export declare function validatePackageName(name: string): boolean;
//# sourceMappingURL=pathSafety.d.ts.map