const { spawn } = require('node:child_process');
const path = require('node:path');

const root = path.resolve(__dirname, '..');

async function main() {
  const angular = spawn(process.execPath, [path.join(root, 'node_modules/@angular/cli/bin/ng.js'), 'serve', '--port', '4200'], {
    cwd: root,
    stdio: ['inherit', 'pipe', 'pipe']
  });

  let electron;
  const stop = () => {
    if (electron && !electron.killed) electron.kill();
    if (!angular.killed) angular.kill();
  };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);

  try {
    await new Promise((resolve, reject) => {
      let recentOutput = '';
      const timeout = setTimeout(() => reject(new Error('Angular did not start on port 4200.')), 120000);
      const ready = () => { clearTimeout(timeout); resolve(); };
      const failed = error => { clearTimeout(timeout); reject(error); };
      angular.stdout.on('data', chunk => {
        process.stdout.write(chunk);
        recentOutput = (recentOutput + chunk.toString()).slice(-2000);
        if (/Local:\s+http:\/\/localhost:4200\//.test(recentOutput)) ready();
      });
      angular.stderr.on('data', chunk => process.stderr.write(chunk));
      angular.once('error', failed);
      angular.once('exit', code => failed(new Error(`Angular exited with code ${code ?? 1}.`)));
    });

    electron = spawn(require('electron'), [root], { cwd: root, stdio: 'inherit' });
    const exitCode = await new Promise((resolve, reject) => {
      electron.once('error', reject);
      electron.once('exit', code => resolve(code ?? 1));
    });
    process.exitCode = exitCode;
  } finally {
    stop();
  }
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
