const assert = require('node:assert/strict');
const { mkdtemp, readFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { createCredentialStore } = require('./credentials.cjs');

test('remembered credentials are encrypted, restored, and removed', async () => {
  const userData = await mkdtemp(path.join(tmpdir(), 'broker-credentials-'));
  const safeStorage = {
    isAsyncEncryptionAvailable: async () => true,
    encryptStringAsync: async (value) => Buffer.from(value).reverse(),
    decryptStringAsync: async (value) => ({ result: Buffer.from(value).reverse().toString() })
  };
  const store = createCredentialStore(userData, safeStorage);
  try {
    await store.save({ username: 'trader', password: 'secret-123' });
    const disk = await readFile(path.join(userData, 'remembered-login.bin'));
    assert.equal(disk.includes(Buffer.from('secret-123')), false);
    assert.deepEqual(await store.load(), { username: 'trader', password: 'secret-123' });
    await store.clear();
    assert.equal(await store.load(), null);
  } finally {
    await rm(userData, { recursive: true, force: true });
  }
});

test('credentials are not saved when device encryption is unavailable', async () => {
  const userData = await mkdtemp(path.join(tmpdir(), 'broker-credentials-'));
  const store = createCredentialStore(userData, { isAsyncEncryptionAvailable: async () => false });
  try {
    await assert.rejects(store.save({ username: 'trader', password: 'secret-123' }), /unavailable/);
    assert.equal(await store.load(), null);
  } finally {
    await rm(userData, { recursive: true, force: true });
  }
});
