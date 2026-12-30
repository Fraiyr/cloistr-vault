/**
 * vault-core R47: no committed build output, backup copies or demo apps that
 * look like real clients. The demo Expo app shipped a "demo123" password and
 * no encryption; the binary was a stray local build.
 */
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';

const repo = resolve(__dirname, '../../..');

it.each([
  'home',
  'backend/cmd/server/main_simple.go.bak',
  'frontend/web/src/App.tsx.clean',
  'frontend/web-simple',
  'frontend/mobile-expo',
  // Started a demo set-up from a path that no longer exists, ran the removed
  // Expo app and killed every `go run` and `expo start` on the machine.
  'scripts/start-network-server.sh',
])('%s is not in the repository', (path) => {
  expect(existsSync(resolve(repo, path))).toBe(false);
});
