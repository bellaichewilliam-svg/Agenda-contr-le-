// node blender/ville_ui/faire.js : écrans posés dans la ville -> ville_ui/png/*.png
const { chromium } = require('playwright'), fs = require('fs');
(async () => { fs.mkdirSync(__dirname + '/png', { recursive: true }); const b = await chromium.launch(), p = await b.newPage({ viewport: { width: 1440, height: 1000 } }); await p.goto('file://' + __dirname + '/ui.html'); await p.evaluate(() => document.fonts.ready);
  for (const id of await p.$$eval('.x:not(#plan)', e => e.map(x => x.id))) await p.locator('#' + id).screenshot({ path: `${__dirname}/png/${id}.png`, omitBackground: false }); await b.close(); })();
