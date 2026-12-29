/**
 * vault-core R29: renaming a folder keeps its items in it.
 * vault-core R30: deleting a folder asks first, naming how many items move
 * to no folder, and keeps them.
 */
import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import FolderTree from './FolderTree';

const renameFolder = vi.fn(async () => {});
const deleteFolder = vi.fn(async () => {});
const T = '2026-01-01T00:00:00.000Z';
vi.mock('../contexts/VaultContext', () => ({
  useVault: () => ({
    isLocked: false,
    vaultData: {
      folders: [{ id: 'f1', name: 'Work', created_at: T }],
      entries: [
        { id: 'a', folder_id: 'f1' },
        { id: 'b', folder_id: 'f1' },
        { id: 'c' },
      ],
    },
    addFolder: vi.fn(),
    renameFolder,
    deleteFolder,
  }),
}));
vi.mock('react-hot-toast', () => {
  const toast: any = vi.fn();
  toast.success = vi.fn();
  toast.error = vi.fn();
  return { __esModule: true, default: toast };
});

beforeEach(() => {
  vi.clearAllMocks();
});

it('R29: renames a folder in place', async () => {
  render(<FolderTree selectedFolderId={null} onSelectFolder={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Rename folder Work' }));
  const input = screen.getByRole('textbox', { name: 'Folder name' });
  expect(input).toHaveValue('Work');
  fireEvent.change(input, { target: { value: 'Office' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  await waitFor(() => expect(renameFolder).toHaveBeenCalledWith('f1', 'Office'));
});

it('R29: a blank name does not rename', async () => {
  render(<FolderTree selectedFolderId={null} onSelectFolder={() => {}} />);
  fireEvent.click(screen.getByRole('button', { name: 'Rename folder Work' }));
  const input = screen.getByRole('textbox', { name: 'Folder name' });
  fireEvent.change(input, { target: { value: '   ' } });
  fireEvent.keyDown(input, { key: 'Enter' });
  expect(renameFolder).not.toHaveBeenCalled();
});

it('R30: asks first, naming how many items move, and deletes only on yes', async () => {
  const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
  render(<FolderTree selectedFolderId={null} onSelectFolder={() => {}} />);
  const del = screen.getByRole('button', { name: 'Delete folder Work' });

  fireEvent.click(del);
  expect(confirm).toHaveBeenCalledWith('Delete the folder "Work"? Its 2 items stay in your vault, with no folder.');
  expect(deleteFolder).not.toHaveBeenCalled();

  fireEvent.click(del);
  await waitFor(() => expect(deleteFolder).toHaveBeenCalledWith('f1'));
});
