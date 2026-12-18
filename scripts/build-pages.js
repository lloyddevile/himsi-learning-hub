'use strict';

const fs = require('node:fs/promises');
const path = require('node:path');

const projectRoot = path.resolve(__dirname, '..');
const outputDir = path.join(projectRoot, 'dist');

async function buildPages() {
  const rawApiUrl = process.env.PUBLIC_API_URL;

  if (!rawApiUrl) {
    throw new Error('PUBLIC_API_URL is required to build the Cloudflare Pages site.');
  }

  const apiUrl = rawApiUrl.trim().replace(/\/+$/, '');
  let parsedApiUrl;

  try {
    parsedApiUrl = new URL(apiUrl);
  } catch {
    throw new Error('PUBLIC_API_URL must be an absolute API origin, such as https://api.example.onrender.com.');
  }

  if (
    !['http:', 'https:'].includes(parsedApiUrl.protocol)
    || parsedApiUrl.pathname !== '/'
    || parsedApiUrl.search
    || parsedApiUrl.hash
    || (parsedApiUrl.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(parsedApiUrl.hostname))
  ) {
    throw new Error('PUBLIC_API_URL must be an HTTPS origin without a path, query, or fragment.');
  }

  const configPath = path.join(projectRoot, 'js', 'config.js');
  const configSource = await fs.readFile(configPath, 'utf8');
  const configPlaceholder = "window.HIMSI_API_BASE_URL = '';";

  if (!configSource.includes(configPlaceholder)) {
    throw new Error('The local API URL placeholder is missing from js/config.js.');
  }

  const pagesDir = path.join(projectRoot, 'pages');
  await fs.rm(outputDir, { recursive: true, force: true });
  await fs.mkdir(outputDir, { recursive: true });
  await fs.cp(pagesDir, path.join(outputDir, 'pages'), { recursive: true });
  await fs.copyFile(
    path.join(pagesDir, 'index.html'),
    path.join(outputDir, 'index.html'),
  );
  await fs.mkdir(path.join(outputDir, 'admin'), { recursive: true });
  await fs.copyFile(
    path.join(pagesDir, 'admin', 'index.html'),
    path.join(outputDir, 'admin', 'index.html'),
  );
  await fs.cp(path.join(projectRoot, 'css'), path.join(outputDir, 'css'), { recursive: true });
  await fs.cp(path.join(projectRoot, 'js'), path.join(outputDir, 'js'), { recursive: true });
  await fs.writeFile(
    path.join(outputDir, 'js', 'config.js'),
    configSource.replace(configPlaceholder, `window.HIMSI_API_BASE_URL = ${JSON.stringify(apiUrl)};`),
  );
  await fs.writeFile(path.join(outputDir, '_redirects'), '/admin /admin/index.html 200\n');
  await fs.writeFile(path.join(outputDir, '.assetsignore'), '_redirects\n');

  console.log(`Built Cloudflare static assets for ${apiUrl}`);
}

buildPages().catch(error => {
  console.error(error.message);
  process.exitCode = 1;
});
