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

/**
 * Reads a Vault export. Exports written before folders were included (no
 * `format` field, entries only) still import, without folders.
 */
export function parseVaultExport(text: string): ExportedItem[] {
  let doc: any;
  try {
    doc = JSON.parse(text);
  } catch {
    throw new Error('This is not a Cloistr Vault export (it is not valid JSON).');
  }
  if (!doc || !Array.isArray(doc.entries) || (doc.format !== undefined && doc.format !== EXPORT_FORMAT)) {
    throw new Error('This is not a Cloistr Vault export.');
  }
  const folderNames = new Map<string, string>(
    (Array.isArray(doc.folders) ? doc.folders : []).map((f: VaultFolder) => [f.id, f.name])
  );
  return doc.entries.map((e: VaultEntry) => {
    const entry: Partial<VaultEntry> = { ...e };
    delete entry.id;
    delete entry.created_at;
    delete entry.updated_at;
    delete entry.folder_id;
    return {
      entry: { ...entry, fields: entry.fields ?? {}, notes: entry.notes ?? '', favorite: !!entry.favorite } as ExportedItem['entry'],
      folderName: e.folder_id ? folderNames.get(e.folder_id) : undefined,
    };
  });
}
