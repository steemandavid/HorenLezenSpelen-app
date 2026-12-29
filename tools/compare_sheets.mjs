// MusicXML -> PNG with the settings of tools/scanrender.mjs (for tools/compare_sheets.py): node compare_sheets.mjs OUTDIR a.musicxml ...
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { basename, dirname, join } from 'node:path'
const root = dirname(dirname(fileURLToPath(import.meta.url)))
const req = createRequire(join(root, 'app', 'package.json'))
const { default: createVerovioModule } = await import(req.resolve('verovio/wasm'))
const { VerovioToolkit } = await import(req.resolve('verovio/esm'))
const { chromium } = req('playwright')
const tk = new VerovioToolkit(await createVerovioModule())
const b = await chromium.launch()
const pg = await b.newPage({ viewport: { width: 1800, height: 1200 } })
const [out, ...files] = process.argv.slice(2)
for (const f of files) {
  tk.setOptions({ scale: 60, pageWidth: 2600, pageHeight: 60000, adjustPageHeight: true, breaks: 'encoded', header: 'none', footer: 'none', svgViewBox: true, pageMarginTop: 60, pageMarginBottom: 60 })
  tk.loadData(readFileSync(f, 'utf8'))
  await pg.setContent(`<body style="margin:0;background:#fff"><div style="width:1800px">${tk.renderToSVG(1)}</div></body>`)
  await pg.locator('svg').first().screenshot({ path: join(out, basename(f).replace(/\.musicxml$/, '.png')) })
}
await b.close()
