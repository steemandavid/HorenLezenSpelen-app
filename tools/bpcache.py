#!/usr/bin/env python3
"""basic-pitch (ONNX, tools/.venv-scan) on every book track: note and onset probabilities per pitch,
cached in content/work/bp/<deel>-<track>.npz for tools/syncfit.py. Usage: bpcache.py [deel3 ...]"""
import glob, os, re, sys
from concurrent.futures import ProcessPoolExecutor
import numpy as np
ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))


def one(mp3):
    from basic_pitch.inference import run_inference
    from basic_pitch import ICASSP_2022_MODEL_PATH
    deel, tr = re.search(r'(deel\d)/track(\d+)\.mp3', mp3).groups()
    out = os.path.join(ROOT, 'content/work/bp', f'{deel}-{int(tr):03d}.npz')
    if os.path.exists(out): return
    import contextlib, io
    with contextlib.redirect_stdout(io.StringIO()):
        o = run_inference(mp3, ICASSP_2022_MODEL_PATH)
    np.savez_compressed(out, note=o['note'].astype(np.float16), onset=o['onset'].astype(np.float16))
    return out


if __name__ == '__main__':
    os.makedirs(os.path.join(ROOT, 'content/work/bp'), exist_ok=True)
    fs = [f for d in (sys.argv[1:] or ['deel3', 'deel2', 'deel1']) for f in sorted(glob.glob(os.path.join(ROOT, 'app/public/audio', d, 'track*.mp3')))]
    with ProcessPoolExecutor(8) as ex:
        n = sum(1 for r in ex.map(one, fs) if r)
    print(len(fs), 'tracks,', n, 'nieuw')
