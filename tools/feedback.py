#!/usr/bin/env python3
"""Feedback on the lesson material (SPEC §4.17), sent from the app to feedback.php.

The server keeps every remark as one line in trompet/data/feedback.jsonl (not readable over the web).
This tool fetches it over FTP (credentials from ~/.netrc, never shown) into content/work/feedback.jsonl
(the private content repo: the remarks are about the book) and writes status changes back.

  tools/feedback.py pull                 download and list the open remarks
  tools/feedback.py list [--all]         list (open, or all) from the local copy
  tools/feedback.py done ID [ID ...]     mark as fixed (status "fixed"), merge with the server, upload
  tools/feedback.py reopen ID [ID ...]   back to "open"

Working them off (an LLM or by hand): pull, fix the .hls/sync/lessen.json named by les/piece/measures,
build, test, deploy, then `done` the ids. The app shows the status under the form ("verwerkt").
"""
import json
import subprocess
import sys
import tempfile
from pathlib import Path

REMOTE = 'ftp://ftp.steeman.be/trompet/data/feedback.jsonl'
LOCAL = Path(__file__).resolve().parent.parent / 'content' / 'work' / 'feedback.jsonl'


def curl(*args: str) -> subprocess.CompletedProcess:
    return subprocess.run(['curl', '-sS', '--connect-timeout', '20', '--retry', '3', '--netrc', *args],
                          capture_output=True, text=True)


def download() -> list[dict]:
    with tempfile.NamedTemporaryFile(suffix='.jsonl', delete=False) as t:
        r = curl('-o', t.name, REMOTE)
        if r.returncode not in (0,):
            if 'RETR' in r.stderr or '550' in r.stderr:  # no remarks yet
                return []
            sys.exit(f'download mislukt: {r.stderr.strip()}')
        return parse(Path(t.name).read_text(encoding='utf-8'))


def parse(text: str) -> list[dict]:
    return [json.loads(line) for line in text.splitlines() if line.strip()]


def save_local(es: list[dict]):
    LOCAL.parent.mkdir(parents=True, exist_ok=True)
    LOCAL.write_text(''.join(json.dumps(e, ensure_ascii=False) + '\n' for e in es), encoding='utf-8')


def show(es: list[dict], all_=False):
    for e in es:
        if not all_ and e.get('status') != 'open':
            continue
        where = f"deel {e.get('deel')} les {e.get('lesInDeel')}" + (f" · {e['piece']}" if e.get('piece') else '')
        if e.get('measures'):
            where += f" · maat {e['measures']}"
        what = '; '.join([*e.get('presets', []), e.get('text', '')]).strip('; ')
        print(f"{e['id']}  {e.get('time', '')[:16]}  [{e.get('status')}]  {where}\n    {what}")


def set_status(ids: list[str], status: str):
    remote = download()
    known = {e['id'] for e in remote}
    missing = [i for i in ids if i not in known]
    if missing:
        sys.exit(f'onbekende id: {", ".join(missing)}')
    for e in remote:
        if e['id'] in ids:
            e['status'] = status
    with tempfile.NamedTemporaryFile('w', suffix='.jsonl', delete=False, encoding='utf-8') as t:
        t.write(''.join(json.dumps(e, ensure_ascii=False) + '\n' for e in remote))
    r = curl('-T', t.name, REMOTE)
    if r.returncode:
        sys.exit(f'upload mislukt: {r.stderr.strip()}')
    save_local(remote)
    print(f'{len(ids)} op "{status}" gezet')


def main():
    a = sys.argv[1:]
    if not a or a[0] in ('-h', '--help'):
        print(__doc__)
    elif a[0] == 'pull':
        es = download()
        save_local(es)
        print(f'{len(es)} opmerkingen, {sum(e.get("status") == "open" for e in es)} open → {LOCAL}')
        show(es)
    elif a[0] == 'list':
        show(parse(LOCAL.read_text(encoding='utf-8')) if LOCAL.exists() else [], '--all' in a)
    elif a[0] in ('done', 'reopen') and len(a) > 1:
        set_status(a[1:], 'fixed' if a[0] == 'done' else 'open')
    else:
        sys.exit(__doc__)


if __name__ == '__main__':
    main()
