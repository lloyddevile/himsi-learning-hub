'use strict';

const { spawnSync } = require('node:child_process');

const env = { ...process.env };
if (!env.PUBLIC_API_URL) {
  env.PUBLIC_API_URL = 'https://api-not-configured.invalid';
  console.warn('PUBLIC_API_URL is unset; API requests will not work until the Render backend is deployed.');
}

const windows = process.platform === 'win32';
const command = windows ? process.env.ComSpec || 'cmd.exe' : 'npm';
const args = windows
  ? ['/d', '/s', '/c', 'npm run build:pages']
  : ['run', 'build:pages'];
const result = spawnSync(command, args, { env, stdio: 'inherit' });

if (result.error) {
  console.error('Could not start the frontend build:', result.error.message);
  process.exitCode = 1;
} else {
  process.exitCode = result.status === null ? 1 : result.status;
}
