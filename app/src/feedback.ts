/**
 * Feedback on the lesson material (SPEC §4.17): per lesson (and optionally per piece) a few ready-made
 * remarks, the measures and free text. Sent to feedback.php, which keeps everything in one file on the
 * server, to be worked off later (tools/feedback.py). What cannot be sent (offline) waits in a queue.
 */
import { deelOf, inDeel, lesText } from './deel'

/** Ready-made remarks, from what came up while converting the book. */
export const PRESETS = [
  'Track en trompet of tikken lopen niet gelijk',
  'Aftellen klopt niet met de opname',
  'Noten verkeerd (toonhoogte)',
  'Ritme verkeerd',
  'Voortekens of toonsoort verkeerd',
  'Maatsoort verkeerd',
  'Herhaling, volta, D.C./D.S. of coda verkeerd',
  'Dynamiek, articulatie of bogen ontbreken of verkeerd',
  'Tempo of tempoaanduiding verkeerd',
  'Titel, track of bladzijde verkeerd',
  'Stuk ontbreekt of hoort niet bij deze les',
  'Solo: lengte of tonen verkeerd',
  'Echo: maatsoort, opmaat of tonen verkeerd',
  'Duet: tweede stem verkeerd',
  'Nieuwe noten of begrippen van de les verkeerd',
  'Partituur: tekens overlappen of staan slecht',
]

const URL_ = 'feedback.php'
const QUEUE = 'hlsq:feedback' // not synced: only this device sends it
export interface FeedbackPiece { id: string; title: string }
interface Entry { id?: string; time?: string; piece: string; title: string; presets: string[]; measures: string; text: string; status?: string }

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!)

async function post(body: unknown): Promise<boolean> {
  try {
    const r = await fetch(URL_, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body), credentials: 'same-origin' })
    return r.ok && (await r.json()).ok === true
  } catch { return false }
}

/** Send what is still waiting (after an earlier failure). */
export async function flushFeedback() {
  const q: unknown[] = JSON.parse(localStorage.getItem(QUEUE) ?? '[]')
  if (!q.length) return
  const left: unknown[] = []
  for (const b of q) if (!(await post(b))) left.push(b)
  if (left.length) localStorage.setItem(QUEUE, JSON.stringify(left))
  else localStorage.removeItem(QUEUE)
}

/** The dialog for lesson `les` (internal number, part in the hundreds), with the pieces of the lesson. */
export function openFeedback(les: number, pieces: FeedbackPiece[], pieceId = '') {
  document.getElementById('fbDlg')?.remove()
  const d = document.createElement('div')
  d.id = 'fbDlg'
  d.className = 'fbdlg'
  d.innerHTML = `<div class="fbbox" role="dialog" aria-modal="true" aria-label="Feedback over ${lesText(les)}">
    <h3>Feedback over ${lesText(les)}</h3>
    <p class="hint">Klopt er iets niet aan het lesmateriaal? Kies wat past, vul aan, en verstuur. Het wordt centraal bewaard en later verbeterd.</p>
    <label class="fbl">Over
      <select id="fbPiece"><option value="">de hele les</option>${pieces.map((p) => `<option value="${esc(p.id)}" ${p.id === pieceId ? 'selected' : ''}>${esc(p.title)}</option>`).join('')}</select>
    </label>
    <div class="fbpre">${PRESETS.map((p, i) => `<label><input type="checkbox" value="${i}"><span>${esc(p)}</span></label>`).join('')}</div>
    <label class="fbl">Maat of maten <input id="fbMeasures" type="text" placeholder="bv. 5, 12-14" autocomplete="off"></label>
    <label class="fbl">Toelichting <textarea id="fbText" rows="4" placeholder="Wat is er fout, en hoe hoort het (zoals in het boek)?"></textarea></label>
    <div class="fbbtns"><span class="fbmsg" id="fbMsg"></span><button id="fbCancel">Sluiten</button><button class="primary" id="fbSend">Versturen</button></div>
    <div class="fbold" id="fbOld"></div>
  </div>`
  document.body.appendChild(d)
  const $ = <T extends HTMLElement>(id: string) => d.querySelector<T>('#' + id)!
  const close = () => d.remove()
  $('fbCancel').onclick = close
  d.onclick = (e) => { if (e.target === d) close() }
  d.onkeydown = (e) => { if (e.key === 'Escape') close() }
  const showOld = async () => {
    try {
      const r = await fetch(`${URL_}?les=${les}`, { credentials: 'same-origin' })
      if (!r.ok || !(r.headers.get('content-type') ?? '').includes('json')) return
      const es: Entry[] = (await r.json()).entries ?? []
      $('fbOld').innerHTML = es.length ? `<h4>Eerder gemeld over deze les</h4>${es.map((e) => `<div class="fbe ${e.status === 'open' ? '' : 'done'}"><small>${(e.time ?? '').slice(0, 10)} · ${e.status === 'open' ? 'open' : 'verwerkt'}${e.title ? ' · ' + esc(e.title) : ''}${e.measures ? ' · maat ' + esc(e.measures) : ''}</small><div>${[...e.presets, e.text].filter(Boolean).map(esc).join('; ')}</div></div>`).join('')}` : ''
    } catch { /* offline: no list */ }
  }
  $('fbSend').onclick = async () => {
    const presets = [...d.querySelectorAll<HTMLInputElement>('.fbpre input:checked')].map((x) => PRESETS[Number(x.value)])
    const text = $<HTMLTextAreaElement>('fbText').value.trim()
    if (!presets.length && !text) { $('fbMsg').textContent = 'Kies een opmerking of schrijf iets.'; return }
    const sel = $<HTMLSelectElement>('fbPiece')
    const body = {
      les, deel: deelOf(les), lesInDeel: inDeel(les), piece: sel.value, title: sel.value ? sel.selectedOptions[0].text : '',
      presets, measures: $<HTMLInputElement>('fbMeasures').value.trim(), text, version: document.querySelector('script[src*="assets/index-"]')?.getAttribute('src') ?? '',
    }
    $<HTMLButtonElement>('fbSend').disabled = true
    await flushFeedback()
    if (await post(body)) {
      $('fbMsg').textContent = 'Verstuurd, bedankt.'
      d.querySelectorAll<HTMLInputElement>('.fbpre input').forEach((x) => (x.checked = false))
      $<HTMLTextAreaElement>('fbText').value = ''
      $<HTMLInputElement>('fbMeasures').value = ''
      void showOld()
    } else {
      const q = JSON.parse(localStorage.getItem(QUEUE) ?? '[]')
      q.push(body)
      localStorage.setItem(QUEUE, JSON.stringify(q))
      $('fbMsg').textContent = 'Geen verbinding: wordt later verstuurd.'
    }
    $<HTMLButtonElement>('fbSend').disabled = false
  }
  void showOld()
  $<HTMLSelectElement>('fbPiece').focus()
}
