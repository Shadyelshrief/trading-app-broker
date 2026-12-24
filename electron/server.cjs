const { createReadStream } = require('node:fs');
const { stat } = require('node:fs/promises');
const { createServer } = require('node:http');
const path = require('node:path');
const httpProxy = require('http-proxy');

const contentTypes = {
  '.css': 'text/css',
  '.html': 'text/html',
  '.ico': 'image/x-icon',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript',
  '.json': 'application/json',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2'
};

async function startDesktopServer({ assetsDir, brokerUrl, feederUrl, port = 0 }) {
  const root = path.resolve(assetsDir);
  const proxy = httpProxy.createProxyServer({ changeOrigin: true, ws: true });
  proxy.on('error', (_error, _request, response) => {
    if (response.writeHead && !response.headersSent) {
      response.writeHead(502).end('Backend unavailable');
    } else {
      response.destroy();
    }
  });

  const server = createServer(async (request, response) => {
    const url = new URL(request.url, 'http://localhost');

    if (url.pathname.startsWith('/api/')) {
      request.url = request.url.replace(/^\/api\//, '/b1/');
      proxy.web(request, response, { target: brokerUrl });
      return;
    }
    if (url.pathname.startsWith('/feeder-api/')) {
      request.url = request.url.replace(/^\/feeder-api\//, '/api/');
      proxy.web(request, response, { target: feederUrl });
      return;
    }

    if (request.method !== 'GET' && request.method !== 'HEAD') {
      response.writeHead(405).end();
      return;
    }

    let file;
    try {
      file = path.resolve(root, decodeURIComponent(url.pathname).slice(1));
    } catch {
      response.writeHead(400).end();
      return;
    }
    if (file !== root && !file.startsWith(root + path.sep)) {
      response.writeHead(403).end();
      return;
    }

    try {
      if (!(await stat(file)).isFile()) throw new Error('Not a file');
    } catch {
      if (path.extname(file)) {
        response.writeHead(404).end();
        return;
      }
      file = path.join(root, 'index.html');
    }

    response.setHeader('Content-Type', contentTypes[path.extname(file)] || 'application/octet-stream');
    if (request.method === 'HEAD') {
      response.end();
    } else {
      createReadStream(file).on('error', () => response.destroy()).pipe(response);
    }
  });

  server.on('upgrade', (request, socket, head) => {
    if (!request.url.startsWith('/feeder-ws/')) {
      socket.destroy();
      return;
    }
    request.url = request.url.replace(/^\/feeder-ws\//, '/ws/');
    proxy.ws(request, socket, head, { target: feederUrl });
  });

  await new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', resolve);
  });

  return {
    url: `http://127.0.0.1:${server.address().port}/`,
    close: () => new Promise((resolve) => server.close(resolve))
  };
}

module.exports = { startDesktopServer };
