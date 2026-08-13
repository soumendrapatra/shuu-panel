/**
 * Capability detection — detect what the host environment supports.
 * This runs once at startup and informs the UI about available features.
 */

import fs from 'fs';
import { execSync } from 'child_process';
import type { CapabilityReport } from '@panel/shared';

let cachedReport: CapabilityReport | null = null;

export function detectCapabilities(): CapabilityReport {
  if (cachedReport) return cachedReport;

  const warnings: string[] = [];
  let cgroupsAvailable = false;
  let cgroupsWritable = false;
  let procAvailable = false;
  let ulimitAvailable = false;

  // Check /proc
  try {
    fs.accessSync('/proc/version', fs.constants.R_OK);
    procAvailable = true;
  } catch {
    warnings.push('/proc is not accessible — process monitoring will be limited');
  }

  // Check cgroups v1 or v2
  const cgroupPaths = ['/sys/fs/cgroup', '/sys/fs/cgroup/memory'];
  for (const cgPath of cgroupPaths) {
    if (fs.existsSync(cgPath)) {
      cgroupsAvailable = true;
      try {
        // Try to write to detect writability
        fs.accessSync(cgPath, fs.constants.W_OK);
        cgroupsWritable = true;
      } catch {
        // Not writable
      }
      break;
    }
  }

  if (!cgroupsAvailable) {
    warnings.push('cgroups not found — hard resource limits unavailable');
  } else if (!cgroupsWritable) {
    warnings.push(
      'cgroups not writable — hard resource limits unavailable in this environment (CoCalc/container). ' +
      'Memory and CPU limits are soft/informational only.'
    );
  }

  // Check ulimit
  try {
    execSync('ulimit -v 2>/dev/null', { shell: true, timeout: 1000 } as any);
    ulimitAvailable = true;
  } catch {
    warnings.push('ulimit may not be available');
  }

  const hardLimitsEnforceable = cgroupsWritable;

  if (!hardLimitsEnforceable) {
    warnings.push(
      '⚠️ Hard resource limits (CPU/RAM) are NOT enforced in this environment. ' +
      'This is expected when running inside CoCalc or similar containers. ' +
      'Limits shown in the UI are informational only.'
    );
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
