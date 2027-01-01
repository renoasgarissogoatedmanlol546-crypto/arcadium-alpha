// Measures how large the drawing of every cosmetic is, so the shop can fill a tile with the item alone. Writes cosmetics/crops.js.
// Run it after adding or redrawing an item: node tools/crop-items.cjs      Needs Google Chrome or Edge. tools/build-catalog.cjs says when an item is missing.
const fs = require('fs'), os = require('os'), path = require('path'), { execFileSync } = require('child_process'), { pathToFileURL } = require('url'), root = path.join(__dirname, '..');
const chrome = [process.env.CHROME, 'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/usr/bin/google-chrome'].find(p => p && fs.existsSync(p));
if (!chrome) throw new Error('Chrome not found. Set CHROME to its path.');
const measure = async () => {
  const S = 400, c = Object.assign(document.createElement('canvas'), { width: S, height: S }), g = c.getContext('2d', { willReadFrequently: true }), out = {};
  for (const i of Cosmetics.items) if (Cosmetics.solo(i) && !['hc', 'bg', 'aura', 'skin', 'iris', 'lip'].includes(i.slot) && !/^no(hat|eyes|back|aura|pet|makeup|beard|ear)$/.test(i.id)) {
    const d = document.createElement('div'); d.innerHTML = Cosmetics.hero(Cosmetics.solo(i), '-100 -100 400 400'); const svg = d.firstChild; svg.setAttribute('width', S); svg.setAttribute('height', S);
    const im = new Image(); im.src = 'data:image/svg+xml,' + encodeURIComponent(new XMLSerializer().serializeToString(svg)); await im.decode(); g.clearRect(0, 0, S, S); g.drawImage(im, 0, 0);
    const px = g.getImageData(0, 0, S, S).data, ear = i.slot == 'ear'; let l = S, t = S, r = -1, b = -1;
    for (let y = 0; y < S; y++) for (let x = 0; x < (ear ? 198 : S); x++) if (px[(y * S + x) * 4 + 3] > 60) { l = Math.min(l, x); r = Math.max(r, x + 1); t = Math.min(t, y); b = Math.max(b, y + 1); } // of a pair of earrings, the left one
    if (r < 0) throw new Error(i.id + ' draws nothing'); const w = Math.max(r - l, (b - t) * 1.12, 30) * 1.14, h = w / 1.12; out[i.id] = [(l + r - w) / 2 - 100, (t + b - h) / 2 - 100, w, h].map(Math.round).join(' ');
  }
  return out;
};
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'crops-')), files = [...fs.readFileSync(path.join(root, 'index.html'), 'utf8').matchAll(/src="?(cosmetics\/[\w-]+\.js)/g)].map(m => m[1]), upTo = files.slice(0, files.indexOf('cosmetics/catalog.js') + 1);
try {
  const page = path.join(dir, 'page.html'); fs.writeFileSync(page, `<!doctype html><meta charset="utf-8">${upTo.map(f => `<script src="${pathToFileURL(path.join(root, f))}"></script>`).join('')}<pre id="out"></pre><script>(${measure})().then(r => out.textContent = 'DONE' + JSON.stringify(r), e => out.textContent = 'FAIL ' + e.stack)</script>`);
  const dom = execFileSync(chrome, ['--headless=new', '--user-data-dir=' + path.join(dir, 'profile'), '--no-first-run', '--virtual-time-budget=100000', '--dump-dom', pathToFileURL(page).href], { encoding: 'utf8', maxBuffer: 5e7, timeout: 100000, stdio: ['ignore', 'pipe', 'ignore'] }), got = dom.match(/<pre id="out">DONE(\{.*?\})<\/pre>/);
  if (!got) throw new Error((dom.match(/FAIL [^<]*/) || ['No answer from the page'])[0]); const all = JSON.parse(got[1]);
  fs.writeFileSync(path.join(root, 'cosmetics/crops.js'), '/* The part of the drawing each item fills. Made by tools/crop-items.cjs, do not edit. */\nCosmetics.CROPS = ' + JSON.stringify(all).replace(/","/g, '",\n"') + ';\n'); console.log(Object.keys(all).length + ' items measured.');
} finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5 }); }
