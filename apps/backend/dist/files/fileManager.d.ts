/**
 * File manager service — all file operations are jailed to server root via safePath().
 */
export interface FileEntry {
    name: string;
    path: string;
    type: 'file' | 'directory';
    size: number;
    modifiedAt: string;
    isSymlink: boolean;
}
/**
 * Get the absolute server root directory.
 */
export declare function getServerRoot(serverId: string): string;
/**
 * Ensure the server directory exists.
 */
export declare function ensureServerDirectory(serverId: string): void;
/**
 * List directory contents.
 */
export declare function listDirectory(serverId: string, dirPath: string): Promise<FileEntry[]>;
/**
 * Read a text file for editing.
 */
export declare function readFile(serverId: string, filePath: string): Promise<string>;
/**
 * Write a text file.
 */
export declare function writeFile(serverId: string, filePath: string, content: string): Promise<void>;
/**
 * Create a new empty file.
 */
export declare function createFile(serverId: string, filePath: string): Promise<void>;
/**
 * Create a new directory.
 */
export declare function createDirectory(serverId: string, dirPath: string): Promise<void>;
/**
 * Delete a file or directory (recursive).
 */
export declare function deletePath(serverId: string, targetPath: string): Promise<void>;
/**
 * Rename/move a file or directory within the server root.
 */
export declare function renamePath(serverId: string, oldPath: string, newPath: string): Promise<void>;
/**
 * Resolve the absolute path of a file for streaming download.
 * Returns the safe absolute path.
 */
export declare function resolveForDownload(serverId: string, filePath: string): string;
/**
 * Write an uploaded file buffer to the server directory.
 */
export declare function saveUpload(serverId: string, destDir: string, filename: string, buffer: Buffer): Promise<void>;
/**
 * Get total disk usage for a server directory in bytes.
 */
export declare function getDiskUsage(serverId: string): number;
//# sourceMappingURL=fileManager.d.ts.map