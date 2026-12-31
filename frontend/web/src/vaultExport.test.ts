/**
 * An import file may come from anyone. parseVaultExport refuses anything that
 * is not a Vault export, field by field, with a message that says why
 * (cloistr-pr review of !195).
 */
import { buildExport, parseVaultExport, EXPORT_FORMAT } from './vaultExport';

const T = '2026-01-01T00:00:00.000Z';
const good = (over: Record<string, unknown> = {}) => ({
  format: EXPORT_FORMAT, version: 1, exported_at: T,
  folders: [{ id: 'f1', name: 'Work', created_at: T }],
  entries: [{ id: 'a', type: 'login', name: 'GitHub', fields: { username: 'me' }, notes: '', favorite: false, folder_id: 'f1', created_at: T, updated_at: T }],
  ...over,
});
const parse = (doc: unknown) => () => parseVaultExport(typeof doc === 'string' ? doc : JSON.stringify(doc));

it('reads its own export back', () => {
  const items = parseVaultExport(JSON.stringify(buildExport(good() as any)));
  expect(items).toHaveLength(1);
  expect(items[0].folderName).toBe('Work');
  expect(items[0].entry).not.toHaveProperty('id');
});

it('refuses text that is not JSON', () => {
  expect(parse('not json {')).toThrow(/not valid JSON/);
});

it.each([
  ['an array', []],
  ['a number', 5],
  ['null', null],
  ['another format', good({ format: 'bitwarden' })],
  ['another version', good({ version: 2 })],
  ['no item list', good({ entries: 'abc' })],
  ['no folder list', good({ folders: undefined })],
])('refuses %s as the file', (_what, doc) => {
  expect(parse(doc)).toThrow(/not a valid Cloistr Vault export/);
});

it.each([
  ['a number', 5],
  ['a string', 'abc'],
  ['null', null],
  ['an array', []],
  ['an unknown type', { type: 'bitcoin-wallet', name: 'x' }],
  ['a name that is not text', { type: 'login', name: 5 }],
  ['fields that are not text', { type: 'login', name: 'x', fields: { password: 5 } }],
  ['notes that are not text', { type: 'note', name: 'x', notes: { a: 1 } }],
  ['a folder id that is not text', { type: 'login', name: 'x', folder_id: 7 }],
  ['custom fields of the wrong shape', { type: 'login', name: 'x', custom_fields: [{ label: 1 }] }],
  ['attachments of the wrong shape', { type: 'login', name: 'x', attachments: ['x'] }],
])('refuses an item that is %s, naming it', (_what, entry) => {
  expect(parse(good({ entries: [{ type: 'login', name: 'ok' }, entry] }))).toThrow(/item 2/);
});

it.each([
  ['a number', 5],
  ['a string', 'abc'],
  ['null', null],
  ['an id that is null', { id: null, name: 'Work' }],
  ['no name', { id: 'f2', name: ' ' }],
])('refuses a folder that is %s', (_what, folder) => {
  expect(parse(good({ folders: [folder] }))).toThrow(/folder 1/);
});

it('imports an item whose folder is not in the file with no folder', () => {
  const items = parseVaultExport(JSON.stringify(good({ folders: [] })));
  expect(items[0].folderName).toBeUndefined();
});

it('accepts an older export (no format, no folders) under the same item checks', () => {
  const old = { exported_at: T, entries: [{ id: 'a', type: 'note', name: 'n', notes: 'x', created_at: T, updated_at: T }] };
  expect(parseVaultExport(JSON.stringify(old))).toHaveLength(1);
  expect(parse({ exported_at: T, entries: [5] })).toThrow(/item 1/);
});

it('refuses any other JSON that merely has an item list', () => {
  expect(parse({ entries: [{ type: 'login', name: 'x' }] })).toThrow(/no format/);
  expect(parse({ exported_at: T, folders: [], entries: [] })).toThrow(/no format/);
});

it.each([
  ['an empty name', ''],
  ['a blank name', '   '],
  ['no name', undefined],
])('imports an item with %s as Untitled, keeping the rest of the file', (_what, name) => {
  const items = parseVaultExport(JSON.stringify(good({ entries: [
    { type: 'login', name: 'GitHub' },
    { type: 'note', name, notes: 'kept' },
  ] })));
  expect(items.map((i) => i.entry.name)).toEqual(['GitHub', 'Untitled']);
  expect(items[1].entry.notes).toBe('kept');
});
