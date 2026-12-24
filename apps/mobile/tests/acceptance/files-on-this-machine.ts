/**
 * Stands in for `src/storage/expo-files` in a test that runs in Node: the phone's files are
 * on this machine. It is in a file of its own, without imports, because each phone a test
 * starts loads its modules anew.
 */
export function filesOnThisMachine() {
  const fs = jest.requireActual<typeof import('node:fs')>('node:fs');
  const os = jest.requireActual<typeof import('node:os')>('node:os');
  const path = jest.requireActual<typeof import('node:path')>('node:path');
  const made: string[] = [];
  return {
    async createTemporaryDirectory() {
      made.push(fs.mkdtempSync(path.join(os.tmpdir(), 'transfer-api-')));
      return made.at(-1);
    },
    async removePath(target: string) {
      fs.rmSync(target, { recursive: true, force: true });
    },
    async removeTemporaryFiles() {
      for (const directory of made.splice(0))
        fs.rmSync(directory, { recursive: true, force: true });
    },
    async openDatabaseFile(file: string) {
      return jest
        .requireActual<typeof import('../../src/storage/node')>(
          '../../src/storage/node',
        )
        .openNodeDatabase(file);
    },
    async readFileBytes(file: string) {
      return new Uint8Array(fs.readFileSync(file));
    },
    async writeFileBytes(file: string, bytes: Uint8Array) {
      fs.writeFileSync(file, bytes);
    },
  };
}
