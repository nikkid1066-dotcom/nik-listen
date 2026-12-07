import { spawn } from 'node:child_process';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const pythonExe = path.join(root, 'api', '.venv', 'Scripts', 'python.exe');

console.log('[nik-listen] Starting Python InnerTube API on http://127.0.0.1:5105 ...');
const api = spawn(pythonExe, ['app.py'], {
  cwd: path.join(root, 'api'),
  stdio: 'inherit',
});

console.log('[nik-listen] Starting Vite Web App on http://localhost:5175 ...');
const web = spawn('npm.cmd', ['run', 'dev'], {
  cwd: path.join(root, 'web'),
  stdio: 'inherit',
  shell: true,
});

function shutdown() {
  api.kill();
  web.kill();
  process.exit(0);
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);
api.on('exit', (code) => {
  console.error(`[nik-listen] API exited with code ${code}`);
});
web.on('exit', (code) => {
  console.error(`[nik-listen] Web exited with code ${code}`);
  api.kill();
  process.exit(code ?? 0);
});
