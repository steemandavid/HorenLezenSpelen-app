// Render MusicXML files to SVG next to them (for the scan report, tools/scanpipe.py):
//   node tools/scanrender.mjs a.musicxml b.musicxml ...   -> a.svg, b.svg
// Uses Verovio from app/node_modules, with about the settings of the app.
import { readFileSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { dirname, join } from 'node:path'

const root = dirname(dirname(fileURLToPath(import.meta.url)))
const req = createRequire(join(root, 'app', 'package.json'))
const { default: createVerovioModule } = await import(req.resolve('verovio/wasm'))
const { VerovioToolkit } = await import(req.resolve('verovio/esm'))
const tk = new VerovioToolkit(await createVerovioModule())
for (const file of process.argv.slice(2)) {
  try {
    tk.setOptions({ scale: 40, pageWidth: 2100, pageHeight: 60000, adjustPageHeight: true, breaks: 'encoded',
      header: 'none', footer: 'none', svgViewBox: true, pageMarginTop: 20, pageMarginBottom: 20 })
    tk.loadData(readFileSync(file, 'utf8'))
    let svg = ''
    for (let p = 1; p <= tk.getPageCount(); p++) svg += tk.renderToSVG(p)
    writeFileSync(file.replace(/\.musicxml$/, '.svg'), svg)
  } catch (e) {
    console.error(file, String(e).slice(0, 200))
  }
}
