const assert = require('node:assert/strict');
const { createServer } = require('node:http');
const { createHash } = require('node:crypto');
const { connect } = require('node:net');
const { mkdtemp, writeFile, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const test = require('node:test');
const { startDesktopServer } = require('./server.cjs');

test('serves Angular routes and forwards broker and feeder requests', async () => {
  const assetsDir = await mkdtemp(path.join(tmpdir(), 'broker-desktop-'));
  await writeFile(path.join(assetsDir, 'index.html'), '<title>Desktop app</title>');
  await writeFile(path.join(assetsDir, 'main.js'), 'console.log("ready")');

  const broker = createServer((request, response) => response.end(request.url));
  const feeder = createServer((request, response) => response.end(request.url));
  await Promise.all([
    new Promise((resolve) => broker.listen(0, '127.0.0.1', resolve)),
    new Promise((resolve) => feeder.listen(0, '127.0.0.1', resolve))
  ]);

  const desktop = await startDesktopServer({
    assetsDir,
    brokerUrl: `http://127.0.0.1:${broker.address().port}`,
    feederUrl: `http://127.0.0.1:${feeder.address().port}`
  });

  try {
    assert.match(await (await fetch(`${desktop.url}login`)).text(), /Desktop app/);
    const script = await fetch(`${desktop.url}main.js`);
    assert.match(script.headers.get('content-type'), /javascript/);
    assert.equal(await (await fetch(`${desktop.url}api/orders`)).text(), '/b1/orders');
    assert.equal(await (await fetch(`${desktop.url}feeder-api/v1/auth`)).text(), '/api/v1/auth');
  } finally {
    await desktop.close();
    await Promise.all([new Promise((resolve) => broker.close(resolve)), new Promise((resolve) => feeder.close(resolve))]);
    await rm(assetsDir, { recursive: true, force: true });
  }
});

test('forwards feeder WebSocket upgrades to /ws', async () => {
  const assetsDir = await mkdtemp(path.join(tmpdir(), 'broker-desktop-'));
  const feeder = createServer();
  let upstreamSocket;
  let forwardedPath;
  feeder.on('upgrade', (request, socket) => {
    upstreamSocket = socket;
    forwardedPath = request.url;
    const accept = createHash('sha1')
      .update(request.headers['sec-websocket-key'] + '258EAFA5-E914-47DA-95CA-C5AB0DC85B11')
      .digest('base64');
    socket.write(`HTTP/1.1 101 Switching Protocols\r\nUpgrade: websocket\r\nConnection: Upgrade\r\nSec-WebSocket-Accept: ${accept}\r\n\r\n`);
  });
  await new Promise((resolve) => feeder.listen(0, '127.0.0.1', resolve));
  const desktop = await startDesktopServer({
    assetsDir,
    brokerUrl: 'http://127.0.0.1:9090',
    feederUrl: `http://127.0.0.1:${feeder.address().port}`
  });

  try {
    const socket = connect(new URL(desktop.url).port, '127.0.0.1');
    const response = new Promise((resolve, reject) => {
      socket.once('data', (data) => resolve(data.toString()));
      socket.once('error', reject);
    });
    socket.write('GET /feeder-ws/stream HTTP/1.1\r\nHost: localhost\r\nConnection: Upgrade\r\nUpgrade: websocket\r\nSec-WebSocket-Version: 13\r\nSec-WebSocket-Key: dGhlIHNhbXBsZSBub25jZQ==\r\n\r\n');
    assert.match(await response, /101 Switching Protocols/);
    assert.equal(forwardedPath, '/ws/stream');
    socket.destroy();
  } finally {
    upstreamSocket?.destroy();
    await desktop.close();
    await new Promise((resolve) => feeder.close(resolve));
    await rm(assetsDir, { recursive: true, force: true });
  }
});

test('uses the requested stable port across app restarts', async () => {
  const assetsDir = await mkdtemp(path.join(tmpdir(), 'broker-desktop-'));
  const reservation = createServer();
  await new Promise((resolve) => reservation.listen(0, '127.0.0.1', resolve));
  const port = reservation.address().port;
  await new Promise((resolve) => reservation.close(resolve));
  try {
    const options = {
      assetsDir,
      brokerUrl: 'http://127.0.0.1:9090',
      feederUrl: 'http://127.0.0.1:7070',
      port
    };
    const first = await startDesktopServer(options);
    assert.equal(first.url, `http://127.0.0.1:${port}/`);
    await first.close();
    const second = await startDesktopServer(options);
    try {
      assert.equal(second.url, first.url);
    } finally {
      await second.close();
    }
  } finally {
    await rm(assetsDir, { recursive: true, force: true });
  }
});
