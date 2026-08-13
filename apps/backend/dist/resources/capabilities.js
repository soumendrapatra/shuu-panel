"use strict";
/**
 * Capability detection — detect what the host environment supports.
 * This runs once at startup and informs the UI about available features.
 */
var __importDefault = (this && this.__importDefault) || function (mod) {
    return (mod && mod.__esModule) ? mod : { "default": mod };
};
Object.defineProperty(exports, "__esModule", { value: true });
exports.detectCapabilities = detectCapabilities;
const fs_1 = __importDefault(require("fs"));
const child_process_1 = require("child_process");
let cachedReport = null;
function detectCapabilities() {
    if (cachedReport)
        return cachedReport;
    const warnings = [];
    let cgroupsAvailable = false;
    let cgroupsWritable = false;
    let procAvailable = false;
    let ulimitAvailable = false;
    // Check /proc
    try {
        fs_1.default.accessSync('/proc/version', fs_1.default.constants.R_OK);
        procAvailable = true;
    }
    catch {
        warnings.push('/proc is not accessible — process monitoring will be limited');
    }
    // Check cgroups v1 or v2
    const cgroupPaths = ['/sys/fs/cgroup', '/sys/fs/cgroup/memory'];
    for (const cgPath of cgroupPaths) {
        if (fs_1.default.existsSync(cgPath)) {
            cgroupsAvailable = true;
            try {
                // Try to write to detect writability
                fs_1.default.accessSync(cgPath, fs_1.default.constants.W_OK);
                cgroupsWritable = true;
            }
            catch {
                // Not writable
            }
            break;
        }
    }
    if (!cgroupsAvailable) {
        warnings.push('cgroups not found — hard resource limits unavailable');
    }
    else if (!cgroupsWritable) {
        warnings.push('cgroups not writable — hard resource limits unavailable in this environment (CoCalc/container). ' +
            'Memory and CPU limits are soft/informational only.');
    }
    // Check ulimit
    try {
        (0, child_process_1.execSync)('ulimit -v 2>/dev/null', { shell: true, timeout: 1000 });
        ulimitAvailable = true;
    }
    catch {
        warnings.push('ulimit may not be available');
    }
    const hardLimitsEnforceable = cgroupsWritable;
    if (!hardLimitsEnforceable) {
        warnings.push('⚠️ Hard resource limits (CPU/RAM) are NOT enforced in this environment. ' +
            'This is expected when running inside CoCalc or similar containers. ' +
            'Limits shown in the UI are informational only.');
    }
    cachedReport = {
        cgroupsAvailable,
        cgroupsWritable,
        procAvailable,
        ulimitAvailable,
        hardLimitsEnforceable,
        warnings,
    };
    return cachedReport;
}
//# sourceMappingURL=capabilities.js.map