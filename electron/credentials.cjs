const { readFile, writeFile, unlink } = require('node:fs/promises');
const path = require('node:path');

function createCredentialStore(userData, safeStorage) {
  const file = path.join(userData, 'remembered-login.bin');

  return {
    async load() {
      try {
        const encrypted = await readFile(file);
        const { result } = await safeStorage.decryptStringAsync(encrypted);
        const credentials = JSON.parse(result);
        return typeof credentials.username === 'string' && typeof credentials.password === 'string'
          ? credentials
          : null;
      } catch (error) {
        if (error.code === 'ENOENT') return null;
        throw error;
      }
    },
    async save(credentials) {
      if (typeof credentials?.username !== 'string' || typeof credentials?.password !== 'string') {
        throw new TypeError('Invalid credentials');
      }
      if (!(await safeStorage.isAsyncEncryptionAvailable())) {
        throw new Error('Device credential encryption is unavailable');
      }
      const encrypted = await safeStorage.encryptStringAsync(JSON.stringify(credentials));
      await writeFile(file, encrypted, { mode: 0o600 });
    },
    async clear() {
      try {
        await unlink(file);
      } catch (error) {
        if (error.code !== 'ENOENT') throw error;
      }
    }
  };
}

module.exports = { createCredentialStore };
