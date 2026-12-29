/**
 * Vault's own export file: every item and every folder, in plain text, so
 * that importing it back gives the same vault (vault-core R34).
 */
import type { VaultData, VaultEntry, VaultFolder } from './contexts/VaultContext';

export const EXPORT_FORMAT = 'cloistr-vault-export';

export interface VaultExport {
  format: typeof EXPORT_FORMAT;
  version: 1;
  exported_at: string;
  folders: VaultFolder[];
  entries: VaultEntry[];
}

export function buildExport(data: VaultData, now = new Date()): VaultExport {
  return {
    format: EXPORT_FORMAT,
    version: 1,
    exported_at: now.toISOString(),
    folders: data.folders.map(({ id, name, created_at }) => ({ id, name, created_at })),
    entries: data.entries.map(({ id, type, name, fields, notes, favorite, folder_id, created_at, updated_at, custom_fields, attachments }) => ({
      id, type, name, fields, notes, favorite, folder_id, created_at, updated_at, custom_fields, attachments,
    })),
  };
}

/** An item from an export, with its folder named rather than numbered. */
export interface ExportedItem {
  entry: Omit<VaultEntry, 'id' | 'created_at' | 'updated_at' | 'folder_id'>;
  folderName?: string;
}

/** Largest file the import dialog will read (vault-core R31, hostile input). */
export const MAX_IMPORT_BYTES = 50 * 1024 * 1024;

const ENTRY_TYPES = new Set(['login', 'note', 'card', 'identity', 'totp']);

function isPlainObject(v: unknown): v is Record<string, unknown> {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function bad(what: string): never {
  throw new Error(`This is not a valid Cloistr Vault export: ${what}.`);
}

function checkEntry(e: unknown, n: number): VaultEntry {
  const at = `item ${n}`;
  if (!isPlainObject(e)) bad(`${at} is not an item`);
  if (typeof e.type !== 'string' || !ENTRY_TYPES.has(e.type)) bad(`${at} has an unknown type`);
  if (e.name !== undefined && e.name !== null && typeof e.name !== 'string') bad(`${at} has a name that is not text`);
  if (e.fields !== undefined) {
    if (!isPlainObject(e.fields) || !Object.values(e.fields).every((v) => typeof v === 'string')) bad(`${at} has fields that are not text`);
  }
  if (e.notes !== undefined && typeof e.notes !== 'string') bad(`${at} has notes that are not text`);
  if (e.favorite !== undefined && typeof e.favorite !== 'boolean') bad(`${at} has a favourite flag that is not true or false`);
  if (e.folder_id !== undefined && e.folder_id !== null && typeof e.folder_id !== 'string') bad(`${at} has a folder that is not a folder id`);
  if (e.custom_fields !== undefined) {
    if (!Array.isArray(e.custom_fields) || !e.custom_fields.every((f) => isPlainObject(f) && typeof f.label === 'string' && typeof f.value === 'string')) {
      bad(`${at} has custom fields that are not label and value text`);
    }
  }
  if (e.attachments !== undefined) {
    if (!Array.isArray(e.attachments) || !e.attachments.every((f) => isPlainObject(f) && typeof f.name === 'string' && typeof f.data === 'string')) {
      bad(`${at} has attachments that are not files`);
    }
  }
  // A saved item may have a blank name; keep it, named Untitled, rather
  // than refusing the whole file.
  const name = typeof e.name === 'string' && e.name.trim() !== '' ? e.name : 'Untitled';
  return { ...e, name } as unknown as VaultEntry;
}

/**
 * Reads a Vault export, refusing anything that is not one. Every item and
 * folder is checked field by field, because the file may come from anyone.
 * Exports written before folders were included (no `format`, `exported_at`
 * and `entries` only) are accepted under the same item checks, without
 * folders. An item whose folder is not in the file is imported with no folder.
 */
export function parseVaultExport(text: string): ExportedItem[] {
  let doc: unknown;
  try {
    doc = JSON.parse(text);
  } catch {
    bad('it is not valid JSON');
  }
  if (!isPlainObject(doc)) bad('it is not an export object');
  const legacy = doc.format === undefined;
  if (legacy) {
    if (typeof doc.exported_at !== 'string' || doc.folders !== undefined) bad('it has no format and is not an older Vault export');
  } else if (doc.format !== EXPORT_FORMAT || doc.version !== 1) {
    bad('it is a different format or version');
  }
  if (!Array.isArray(doc.entries)) bad('it has no list of items');

  const folderNames = new Map<string, string>();
  if (!legacy) {
    if (!Array.isArray(doc.folders)) bad('it has no list of folders');
    doc.folders.forEach((f: unknown, i: number) => {
      if (!isPlainObject(f) || typeof f.id !== 'string' || typeof f.name !== 'string' || f.name.trim() === '') {
        bad(`folder ${i + 1} is not a folder with an id and a name`);
      }
      folderNames.set(f.id, f.name);
    });
  }

  return doc.entries.map((raw: unknown, i: number) => {
    const e = checkEntry(raw, i + 1);
    const entry: Partial<VaultEntry> = { ...e };
    delete entry.id;
    delete entry.created_at;
    delete entry.updated_at;
    delete entry.folder_id;
    return {
      entry: { ...entry, fields: entry.fields ?? {}, notes: entry.notes ?? '', favorite: !!entry.favorite } as ExportedItem['entry'],
      folderName: typeof e.folder_id === 'string' ? folderNames.get(e.folder_id) : undefined,
    };
  });
}
