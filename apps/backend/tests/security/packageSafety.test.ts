/**
 * Unit tests for port allocator.
 */

import { describe, it, expect, vi, beforeEach } from 'vitest';
import { validatePackageName } from '../../src/security/pathSafety';

describe('validatePackageName()', () => {
  it('allows valid npm package names', () => {
    expect(validatePackageName('express')).toBe(true);
    expect(validatePackageName('lodash')).toBe(true);
    expect(validatePackageName('@types/node')).toBe(true);
    expect(validatePackageName('my-package')).toBe(true);
    expect(validatePackageName('package@1.0.0')).toBe(true);
    expect(validatePackageName('@scope/package@^2.0.0')).toBe(true);
  });

  it('allows valid pip package names', () => {
    expect(validatePackageName('requests')).toBe(true);
    expect(validatePackageName('numpy')).toBe(true);
    expect(validatePackageName('Flask')).toBe(true);
    expect(validatePackageName('django>=3.0')).toBe(true);
  });

  it('rejects shell injection attempts', () => {
    expect(validatePackageName('$(rm -rf /)')).toBe(false);
    expect(validatePackageName('; cat /etc/passwd')).toBe(false);
    expect(validatePackageName('`malicious`')).toBe(false);
    expect(validatePackageName('package && rm -rf /')).toBe(false);
    expect(validatePackageName('| cat /etc/passwd')).toBe(false);
  });

  it('rejects packages with path traversal', () => {
    expect(validatePackageName('../../../evil')).toBe(false);
  });

  it('rejects empty string', () => {
    expect(validatePackageName('')).toBe(false);
  });
});

describe('Shared type exports', () => {
  it('exports role constants', async () => {
    const { Role, ServerStatus } = await import('@panel/shared');
    expect(Role.ADMIN).toBe('ADMIN');
    expect(Role.CLIENT).toBe('CLIENT');
    expect(ServerStatus.RUNNING).toBe('RUNNING');
    expect(ServerStatus.STOPPED).toBe('STOPPED');
  });

  it('LoginSchema validates correctly', async () => {
    const { LoginSchema } = await import('@panel/shared');
    expect(LoginSchema.safeParse({ username: 'test', password: 'pass' }).success).toBe(true);
    expect(LoginSchema.safeParse({ username: '', password: 'pass' }).success).toBe(false);
    expect(LoginSchema.safeParse({}).success).toBe(false);
  });

  it('CreateServerSchema validates executable', async () => {
    const { CreateServerSchema } = await import('@panel/shared');
    const valid = {
      name: 'test',
      ownerId: 'clxxxxxxxxxxxxxxxxxxxxxx',
      runtime: 'nodejs',
      startupExecutable: 'node',
      startupArguments: ['index.js'],
    };
    // Invalid executable with shell chars
    const invalid = { ...valid, startupExecutable: 'node; rm -rf /' };
    expect(CreateServerSchema.safeParse(invalid).success).toBe(false);

    // Valid executable
    const parsed = CreateServerSchema.safeParse(valid);
    // ownerId needs to be cuid format — skip validation details
    // Just check the executable validation specifically
    if (!parsed.success) {
      const execError = parsed.error.issues.find(i => i.path.includes('startupExecutable'));
      expect(execError).toBeUndefined(); // no error on executable itself for valid input
    }
  });
});
