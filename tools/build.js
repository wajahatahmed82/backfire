// Produces two single-file builds from the same bundle:
//   dist/index.html    full standalone page, for GitHub Pages / itch.io
//   dist/artifact.html content-only, for hosts that supply their own <html> shell
// Run `npx esbuild src/main.js --bundle --format=iife --minify --outfile=dist/bundle.js` first.
const fs = require('fs');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');

const css = read('css/style.css');
const js = read('dist/bundle.js').replace(/<\/script/gi, '<\\/script');

const TITLE = 'BACKFIRE';
const DESC = 'Every bullet you fire comes back at you. Forever. A one-thumb arcade shooter.';

const body = `
<div id="app">
  <canvas id="game"></canvas>
  <div id="ui"></div>
</div>
<script>${js}</script>`;

const standalone = `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover,user-scalable=no,maximum-scale=1">
<meta name="apple-mobile-web-app-capable" content="yes">
<meta name="mobile-web-app-capable" content="yes">
<meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="${TITLE}">
<meta name="theme-color" content="#06070f">
<meta name="description" content="${DESC}">
<meta property="og:title" content="${TITLE}">
<meta property="og:description" content="${DESC}">
<meta property="og:type" content="website">
<meta name="twitter:card" content="summary_large_image">
<title>${TITLE}</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 100 100'%3E%3Crect width='100' height='100' fill='%2306070f'/%3E%3Cpath d='M50 18a32 32 0 1 1-25 52' fill='none' stroke='%23ff2fb0' stroke-width='9' stroke-linecap='round'/%3E%3Cpath d='M63 50 L36 59 L41 50 L36 41 Z' fill='%2338f2ff'/%3E%3C/svg%3E">
<style>${css}</style>
</head>
<body>${body}
</body>
</html>`;

// Hosts that inject their own shell get the same content without the wrapper.
const artifact = `<title>${TITLE}</title>
<style>${css}</style>${body}`;

fs.mkdirSync(path.join(ROOT, 'dist'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'dist/index.html'), standalone);
fs.writeFileSync(path.join(ROOT, 'dist/artifact.html'), artifact);

// GitHub Pages serves from /docs. One file means one request on mobile.
fs.mkdirSync(path.join(ROOT, 'docs'), { recursive: true });
fs.writeFileSync(path.join(ROOT, 'docs/index.html'), standalone);
fs.writeFileSync(path.join(ROOT, 'docs/.nojekyll'), '');

const kb = (p) => (fs.statSync(path.join(ROOT, p)).size / 1024).toFixed(1) + ' KB';
console.log('dist/index.html    ' + kb('dist/index.html'));
console.log('dist/artifact.html ' + kb('dist/artifact.html'));
console.log('docs/index.html    ' + kb('docs/index.html') + '  (GitHub Pages)');
