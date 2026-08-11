export const PLUGIN_API_VERSION = 1;

export const PERMISSIONS = [
  'ui:command',
  'ui:panel',
  'ui:message-renderer',
  'backend:register',
  'backend:invoke',
  'net:fetch',
  'storage:local'
] as const;

export type Permission = (typeof PERMISSIONS)[number];

export interface PluginManifest {
  id: string;
  name: string;
  version: string;
  apiVersion: number;
  entry: string;
  description?: string;
  author?: string;
  license?: string;
  permissions: Permission[];
  /** Required when `net:fetch` is requested. Exact hostnames, no wildcards. */
  allowedHosts?: string[];
  contributes?: {
    commands?: Array<{ name: string; title: string }>;
    backends?: Array<{ kind: string; label: string }>;
  };
}

export interface ValidationResult {
  ok: boolean;
  errors: string[];
}

const ID_RE = /^[a-z0-9]+(\.[a-z0-9-]+)+$/;
const SEMVER_RE = /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/;

/**
 * Validate before anything is executed. A malformed manifest is a hard reject,
 * never a "best effort load": the permission list is the entire security model.
 */
export function validateManifest(input: unknown): ValidationResult {
  const errors: string[] = [];
  const m = input as Partial<PluginManifest> | null;

  if (!m || typeof m !== 'object') return { ok: false, errors: ['manifest is not an object'] };

  if (typeof m.id !== 'string' || !ID_RE.test(m.id)) {
    errors.push('id must be reverse-domain style, e.g. com.example.thing');
  }
  if (typeof m.name !== 'string' || !m.name.trim()) errors.push('name is required');
  if (typeof m.version !== 'string' || !SEMVER_RE.test(m.version)) {
    errors.push('version must be semver');
  }
  if (m.apiVersion !== PLUGIN_API_VERSION) {
    errors.push(`apiVersion must be ${PLUGIN_API_VERSION}`);
  }
  if (typeof m.entry !== 'string' || !m.entry.endsWith('.js')) {
    errors.push('entry must be a .js file');
  }
  if (typeof m.entry === 'string' && (m.entry.includes('..') || m.entry.startsWith('/'))) {
    errors.push('entry must be a relative path inside the plugin directory');
  }
  if (!Array.isArray(m.permissions)) {
    errors.push('permissions must be an array (use [] for none)');
  } else {
    for (const p of m.permissions) {
      if (!PERMISSIONS.includes(p as Permission)) errors.push(`unknown permission '${String(p)}'`);
    }
    if (m.permissions.includes('net:fetch') && !m.allowedHosts?.length) {
      errors.push("net:fetch requires a non-empty allowedHosts list");
    }
  }

  return { ok: errors.length === 0, errors };
}

/** Human-readable permission blurbs for the install review screen. */
export const PERMISSION_LABELS: Record<Permission, string> = {
  'ui:command': 'Add slash commands',
  'ui:panel': 'Show its own panel',
  'ui:message-renderer': 'Render message content',
  'backend:register': 'Add new backends',
  'backend:invoke': 'Send requests to your backends',
  'net:fetch': 'Contact specific servers on the internet',
  'storage:local': 'Store its own settings on this device'
};
