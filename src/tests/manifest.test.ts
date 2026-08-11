import { describe, expect, it } from 'vitest';
import { validateManifest } from '../lib/plugins/manifest';

const valid = {
  id: 'com.example.thing',
  name: 'Thing',
  version: '1.0.0',
  apiVersion: 1,
  entry: 'index.js',
  permissions: ['ui:command']
};

describe('validateManifest', () => {
  it('accepts a well-formed manifest', () => {
    expect(validateManifest(valid).ok).toBe(true);
  });

  it('rejects path traversal in entry', () => {
    const r = validateManifest({ ...valid, entry: '../../etc/passwd.js' });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/relative path/);
  });

  it('rejects unknown permissions', () => {
    const r = validateManifest({ ...valid, permissions: ['fs:writeEverything'] });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/unknown permission/);
  });

  it('requires allowedHosts when net:fetch is requested', () => {
    const r = validateManifest({ ...valid, permissions: ['net:fetch'] });
    expect(r.ok).toBe(false);
    expect(r.errors.join(' ')).toMatch(/allowedHosts/);
  });

  it('rejects a mismatched api version', () => {
    expect(validateManifest({ ...valid, apiVersion: 99 }).ok).toBe(false);
  });

  it('rejects garbage', () => {
    expect(validateManifest(null).ok).toBe(false);
    expect(validateManifest({}).ok).toBe(false);
  });
});
