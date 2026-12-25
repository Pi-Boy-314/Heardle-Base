#!/usr/bin/env python3
"""Cut the clips for Stems: 8 seconds in four files: drums, then with bass, then with the melody, then everything.

Run through `npm run songs:games`. It splits each song into drums, bass, voice and the rest with demucs, or reads
them from songs-stems/htdemucs/<id>/ when they are already there.

Output: public/audio/<hash>.m4a (not in git) and "stems" in src/settings/game-audio.json: [{ id, files: [4 names] }]
The same file holds the drops (build_drops.py) and the mashups (build_mashups.py).
"""
import argparse, hashlib, json, re, subprocess, tempfile
from pathlib import Path
import numpy as np, soundfile as sf

ROOT = Path(__file__).resolve().parent.parent
RATE, HOP = 44100, 512
PARTS = ('drums', 'bass', 'other', 'vocals')
read = lambda p: json.loads((ROOT / p).read_text())


def songs_in_game():
    """id -> song, without the extra versions (live, lofi, ...), which only "Original or Remix?" plays."""
    return {s['id']: s for s in read('src/settings/music.json') if not s.get('extra')}


def encoder():
    """The best AAC encoder this computer has: Apple's when there is one."""
    found = subprocess.run(['ffmpeg', '-hide_banner', '-encoders'], capture_output=True, text=True, stdin=subprocess.DEVNULL).stdout
    return ['-c:a', 'aac_at', '-profile:a', '4'] if 'aac_at' in found else ['-c:a', 'aac']


def saved_stems(folder, song):
    """The four parts of a song that was split before, or None."""
    files = {k: folder / 'htdemucs' / song / f'{k}.mp3' for k in PARTS} if folder else {}
    return {k: decode(p) for k, p in files.items()} if files and all(p.exists() for p in files.values()) else None


def decode(path, rate=RATE, channels=2):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', str(channels), '-ar', str(rate), '-f', 'f32le', '-'],
                         stdin=subprocess.DEVNULL, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, channels).T.copy()


def save(x, name, root, fade_out=.12, fade_in=.01):
    """Write one mono clip at an even loudness."""
    x = x.mean(0) if x.ndim > 1 else x
    x = x * min(.13 / (np.sqrt(np.mean(x ** 2)) + 1e-9), .95 / (np.abs(x).max() + 1e-9))
    for n, end in ((int(fade_in * RATE), False), (int(fade_out * RATE), True)):
        ramp = np.linspace(0, 1, n)
        if end: x[-n:] *= ramp[::-1]
        else: x[:n] *= ramp
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, x, RATE)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, *encoder(), '-b:a', '40k', '-map_metadata', '-1',
                        '-movflags', '+faststart', str(root / 'public/audio' / f'{name}.m4a')], stdin=subprocess.DEVNULL, check=True)


def spectrum(mono, n=2048):
    """Loudness over time, and how much is starting at each moment."""
    frames = np.lib.stride_tricks.sliding_window_view(mono, n)[::HOP] * np.hanning(n)
    mag = np.concatenate([np.abs(np.fft.rfft(f, axis=1)) for f in np.array_split(frames, max(1, len(frames) // 4000))])
    onset = np.maximum(0, np.diff(np.log1p(mag), axis=0, prepend=np.log1p(mag[:1]))).sum(1)
    return (mag ** 2).sum(1), onset


def tempo(onset):
    """Beats a minute, 80 to 160, and where the first beat is, in seconds."""
    o = onset - np.convolve(onset, np.ones(43) / 43, 'same')
    fps, best = RATE / HOP, (0, 120, 0)
    ac = np.correlate(o[:12000], o[:12000], 'full')[len(o[:12000]) - 1:]
    for bpm in np.arange(80, 160, .25):
        lag = 60 / bpm * fps
        score = sum(np.interp(lag * k, np.arange(len(ac)), ac) for k in (1, 2, 4, 8))
        if score > best[0]: best = (score, bpm, lag)
    _, bpm, lag = best
    steps = np.arange(0, len(o) - lag, lag)
    phase = max(np.arange(0, lag, 1), key=lambda p: np.interp(steps + p, np.arange(len(o)), o).sum())
    return float(bpm), float(phase / fps)


def split(path, model, dev, start):
    """13 seconds of one song from `start`, as four parts."""
    import torch
    from demucs.apply import apply_model
    part = torch.tensor(decode(path)[:, int(start * RATE):int((start + 13) * RATE)])
    ref = part.mean(0); norm = (part - ref.mean()) / (ref.std() + 1e-8)
    with torch.no_grad(): out = apply_model(model, norm[None].to(dev), split=True, overlap=.25)[0].cpu().numpy() * float(ref.std())
    return dict(zip(model.sources, out))


def loud_start(path):
    """Where the piece begins: on a beat, in a full part of the song. A late one is likelier to have the voice in it."""
    mono = decode(path).mean(0); seconds = len(mono) / RATE
    if seconds < 70: return None
    full, onset = spectrum(mono); bpm, first = tempo(onset); fps = RATE / HOP
    loud = [full[int(t * fps):int((t + 12) * fps)].mean() for t in range(15, int(seconds) - 20)]
    start = 15 + int(np.argmax(np.array(loud) > np.quantile(loud, .85))) if loud else 30
    return first + round((start - first) * bpm / 60) * 60 / bpm


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder', type=Path)
    ap.add_argument('--count', type=int, default=60)
    ap.add_argument('--stems', type=Path, help='parts split before')
    ap.add_argument('--work', type=Path, help='what is learned about each song, kept for the next run')
    a = ap.parse_args()
    work = a.work or a.folder.with_name(a.folder.name + '-parts'); work.mkdir(parents=True, exist_ok=True)
    music = songs_in_game()
    files = {p.stem: p for p in a.folder.iterdir() if p.stem in music}
    # Whole songs only: no interludes, and only the first version of a song.
    seen, songs = set(), []
    for s in sorted(music.values(), key=lambda s: len(s['title'])):
        base = re.sub(r'\s*[(\[].*', '', s['title']).lower() or s['title'].lower()
        if base in seen or 'interlude' in s['title'].lower() or s['id'] not in files: continue
        seen.add(base); songs.append(s['id'])

    model, dev = None, None

    def parts(song, start):
        nonlocal model, dev
        whole = saved_stems(a.stems, song)
        if whole: return {k: v[:, int(start * RATE):int((start + 13) * RATE)] for k, v in whole.items()}
        if model is None:
            import torch
            from demucs.pretrained import get_model
            dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
            model = get_model('htdemucs').to(dev).eval()
        return split(files[song], model, dev, start)

    found = []
    for i, song in enumerate(songs):
        cache = work / f'{song}.stems.json'
        if not cache.exists():
            start = loud_start(files[song])
            if start is None: cache.write_text('null')
            else:
                stem = parts(song, start)
                rms = {k: float(np.sqrt(np.mean(v[:, :8 * RATE] ** 2))) for k, v in stem.items()}
                cache.write_text(json.dumps(dict(start=start, rms=rms)))
        if (got := json.loads(cache.read_text())): found.append(dict(id=song, **got))
        if (i + 1) % 20 == 0: print(f'  ... {i + 1}/{len(songs)}', flush=True)

    out, tag = [], lambda *k: hashlib.sha1('|'.join(['g1', *k]).encode()).hexdigest()[:12]
    # Stems: every layer has to add something you can hear.
    clear = lambda f: min(f['rms'][k] for k in ('drums', 'bass', 'other')) / (max(f['rms'].values()) + 1e-9)
    good = sorted((f for f in found if clear(f) > .12), key=clear, reverse=True)[:a.count]
    (ROOT / 'public/audio').mkdir(parents=True, exist_ok=True)
    for f in good:
        names = [tag('stem', f['id'], str(n)) for n in range(4)]
        if not all((ROOT / 'public/audio' / f'{n}.m4a').exists() for n in names):
            stem, mix = parts(f['id'], f['start']), 0
            for name, part in zip(names, PARTS):
                mix = mix + stem[part][:, :8 * RATE]; save(mix.copy(), name, ROOT)
        out.append(dict(id=f['id'], files=names))
    held = ROOT / 'src/settings/game-audio.json'
    held.write_text(json.dumps({**json.loads(held.read_text()), 'stems': out}, indent=1) + '\n')
    print(len(out), f'songs for Stems, from {len(found)}')


if __name__ == '__main__':
    main()
