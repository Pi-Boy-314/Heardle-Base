#!/usr/bin/env python3
"""Find the drops for Call the Drop and cut their clips, to the millisecond.

Run through `npm run songs:games`. It takes a folder of full songs, named by song id.

A round is only fair if it really is a build and a drop, the drop is on the first beat of a bar, and the tempo is right:
  1. beat_this finds the beats and where the bars start (kept in --work, so a second run is quick)
  2. every bar line is compared with what comes before and after it: the kick and bass come back, it gets louder, and the
     build before it was audible, had a pulse, and got brighter or busier
  3. the exact moment is the first kick: its onsets on the 32 beats after the line are fitted to an even grid
  4. the build and the drop are measured apart from each other and must agree in tempo and phase, or the song is left out

Output: <root>/public/audio/<hash>.m4a (not in git) and "drops" in <root>/src/settings/game-audio.json:
  [{ id, clip, at, beat, bpm }]  one clip: a tick, then the build (`at` seconds, whole bars), then the drop.
The tick tells the game where the sound starts, however much padding a browser's AAC decoder leaves in front (drop.js).
"""
import argparse, hashlib, json, re, struct, subprocess, tempfile, zlib
from pathlib import Path
import numpy as np
from scipy.signal import butter, hilbert, sosfiltfilt, stft
from build_game_audio import encoder, songs_in_game

ROOT = Path(__file__).resolve().parent.parent
RATE = 44100
HOP = .01                    # of the loudness curves
LEAD, TICK = .1, .02         # where the sound starts in a clip, and where the tick before it is (drop.js knows both)
DROP = 5.0
EARLY = .004                 # the cut is this long before the first kick


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '1', '-ar', str(RATE), '-f', 'f32le', '-'],
                         stdin=subprocess.DEVNULL, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).astype(np.float64)


def beats_of_all(files, work):
    """Beats and bar starts of every song, one file each in `work`."""
    todo = [p for p in files if not (work / f'{p.stem}.npz').exists()]
    if not todo: return
    import torch
    from beat_this.inference import Audio2Beats
    torch.set_num_threads(3)
    model = Audio2Beats(checkpoint_path='final0', device='cpu', dbn=False)
    for i, p in enumerate(todo):
        try:
            x = decode(p).astype(np.float32); beats, bars = model(x, RATE)
            np.savez(work / f'{p.stem}.npz', beats=beats, bars=bars)
        except Exception as e: print('  skipped', p.stem, repr(e)[:120], flush=True)
        if i % 10 == 9: print(f'  ... beats of {i + 1}/{len(todo)}', flush=True)


class Song:
    def __init__(self, path, work):
        self.x = x = decode(path); self.seconds = len(x) / RATE
        z = np.load(work / f'{path.stem}.npz'); self.beats, self.bars = z['beats'], z['bars']
        band = lambda kind, f: sosfiltfilt(butter(4, f, kind, fs=RATE, output='sos'), x)
        n = int(HOP * RATE)
        power = lambda y: (y[:len(y) // n * n].reshape(-1, n) ** 2).mean(1)
        low = band('band', [30, 150])
        self.low, self.full, self.high = power(low), power(x), power(band('high', 5000))
        f, _, s = stft(x, RATE, nperseg=1024, noverlap=1024 - n, padded=False, boundary='zeros')
        m = np.log1p(100 * np.abs(s)); self.flux = np.maximum(0, np.diff(m, axis=1, prepend=m[:, :1])).sum(0)
        # envelopes at 1 ms, for the exact start of a hit: the thump, and the click on top of it
        k = RATE // 1000; self.ms = k / RATE
        env = lambda y: np.abs(y[:len(y) // k * k].reshape(-1, k)).max(1)
        self.thump = env(np.abs(hilbert(sosfiltfilt(butter(2, 160, 'low', fs=RATE, output='sos'), x), 1 << int(np.ceil(np.log2(len(x))))))[:len(x)])
        self.click = env(band('high', 1500))

    def db(self, curve, a, b):
        i, j = max(0, int(round(a / HOP))), min(len(curve), int(round(b / HOP)))
        return 10 * np.log10(curve[i:j].mean() + 1e-10) if j > i else -100.

    def fit(self, t, step, lo, hi):
        """An even grid through the beats found from t+lo beats to t+hi beats: (period, time of the beat at t, how many)."""
        b = self.beats[(self.beats >= t + lo * step - .06) & (self.beats < t + hi * step - .06)]
        if len(b) < 8: return None
        k = np.round((b - t) / step); keep = np.abs(b - t - k * step) < .25 * step
        for _ in range(3):
            if keep.sum() < 8: return None
            p, t0 = np.polyfit(k[keep], b[keep], 1); k = np.round((b - t0) / p); keep = np.abs(b - t0 - k * p) < .045
        return float(p), float(t0), int(keep.sum())

    def onset(self, env, g, reach=.06):
        """Where the sharpest rise near g starts, and how much it rises (0 to its new peak). None: nothing there."""
        a, b = int((g - reach) / self.ms), int((g + reach) / self.ms)
        if a < 60 or b + 60 > len(env): return None
        e = np.convolve(env[a - 50:b + 60], np.ones(4) / 4, 'same')
        rise = e[6:] - e[:-6]
        i = 50 + int(np.argmax(rise[47:len(e) - 63])) + 0     # the middle of the steepest 6 ms is at i
        base = e[i - 30:i + 1].min(); peak = e[i:i + 45].max()
        j = i + 3
        while j > i - 30 and e[j] > base + .2 * (peak - base): j -= 1
        return (a - 50 + j) * self.ms, float(peak - base), float(peak)


def phase(song, t, p):
    """Which of four beats the bars start on around t, going by beat_this: (0..3 beats after t, how sure)."""
    d = song.bars[np.abs(song.bars - t) < 33 * p]
    if len(d) < 4: return 0, 0.
    k = np.round((d - t) / p).astype(int); on = np.abs(d - t - k * p) < .07
    n = np.bincount(k[on] % 4, minlength=4)
    return int(np.argmax(n)), float(n.max() / len(d))


def look(s, t, p, top, toplow):
    """What happens at the bar line t: levels before and after, in beats of length p."""
    F = lambda a, b: s.db(s.full, t + a * p, t + b * p)
    L = lambda a, b: s.db(s.low, t + a * p, t + b * p)
    H = lambda a, b: s.db(s.high, t + a * p, t + b * p)
    flux = lambda a, b: s.flux[max(0, int((t + a * p) / HOP)):int((t + b * p) / HOP)].mean()
    after_low, after = L(0, 16), F(0, 16)
    return dict(
        rel=after - top, rellow=after_low - toplow,
        jump1=L(0, 8) - L(-4, -.1), jump2=L(0, 8) - L(-8, -.1), jumpfull=after - F(-8, -.1), jumpnear=F(0, 4) - F(-4, -.1),
        thin=after_low - L(-16, -8), thin4=after_low - L(-16, -.1), still=F(-8, -4) - top,
        first=L(0, 1) - after_low, onbeat=L(0, 1) - L(-1, -.05),
        heard=min(F(a, a + 4) for a in (-16, -12, -8)) - top, build=F(-16, -1) - top,
        bright=max(H(-4, -.5), H(-8, -4)) - H(-16, -8), busy=float(max(flux(-4, -.5), flux(-8, -4)) / (flux(-16, -8) + 1e-9)),
        rise=F(-8, -1) - F(-16, -8), gap=F(-8, -1) - min(F(a / 2 - 2, a / 2 - 1.5) for a in range(4)),
        holds=min(F(a, a + 4) for a in (0, 4, 8, 12)) - after, lows=min(L(a, a + 4) for a in (0, 4, 8, 12)) - after_low)


def score(v):
    cap = lambda x, a, b: max(a, min(b, x))
    return (.45 * cap(v['jump1'], 0, 22) + .25 * cap(v['jump2'], 0, 18) + .9 * cap(v['jumpfull'], -2, 9) + .5 * cap(v['jumpnear'], -2, 9)
            + .25 * cap(v['bright'], -4, 10) + 2.5 * cap(v['busy'] - 1, -.3, .8) + .2 * cap(v['gap'], 0, 15)
            + 1.2 * cap(v['rel'], -6, 0) + .5 * cap(v['rellow'], -8, 0) + .4 * cap(v['onbeat'], -4, 12))


def fails(v):
    """Why this line is no drop anyone would call one, or None."""
    if v['rel'] < -3.2 or v['rellow'] < -5: return 'not one of the loud parts'
    if v['jump1'] < 6 or v['jump2'] < 3.5: return 'the bass never left'
    if v['jumpfull'] < 1.2 or v['jumpnear'] < .8: return 'not louder'
    if v['build'] < -13 or v['heard'] < -20: return 'the build can hardly be heard'
    if v['still'] < -16: return 'the music stops too early'
    if v['thin'] < 3 and v['bright'] < 4: return 'a full part and a stop, not a build'
    if v['thin4'] < 5: return 'the bass is there through most of the build'
    if v['first'] < -5 or v['onbeat'] < 3: return 'the bass does not land on the line'
    if v['holds'] < -5 or v['lows'] < -7: return 'it does not stay'
    return None


def kicks(s, t0, p, lo, hi):
    """Hit times near the beats lo..hi of the grid, by the thump and by the click: the steadier of the two."""
    best = None
    for name, env in (('thump', s.thump), ('click', s.click)):
        found = [(k, o) for k in range(lo, hi) if (o := s.onset(env, t0 + k * p))]
        if not found: continue
        strong = np.quantile([o[1] for _, o in found], .8)
        got = [(k, o[0]) for k, o in found if o[1] > .35 * strong and o[1] > .3 * o[2]]
        if len(got) < 6: continue
        k = np.array([g[0] for g in got]); h = np.array([g[1] for g in got]); off = h - t0 - k * p
        mid = np.median(off); mad = np.median(np.abs(off - mid)); keep = np.abs(off - mid) < max(.008, 3 * mad)
        if keep.sum() < 6: continue
        step, at = np.polyfit(k[keep], h[keep], 1)
        r = np.abs(h[keep] - at - step * k[keep])
        o = dict(name=name, step=float(step), at=float(at), spread=float(np.median(r)), share=keep.sum() / (hi - lo))
        value = o['share'] - 40 * o['spread']
        if best is None or value > best[0]: best = (value, o)
    return best and best[1]


def pulse(s, t0, p):
    """In the last 8 seconds of the build: how many beats have something starting on them, against halfway between."""
    n = int(8 / p); at = lambda t: s.flux[max(0, int((t - .03) / HOP)):int((t + .04) / HOP) + 1].max()
    on = np.array([at(t0 - k * p) for k in range(1, n)]); between = np.array([at(t0 - (k - .25) * p) for k in range(1, n)])
    return float((on > between).mean()), float(on.mean() / (between.mean() + 1e-9))


def drops_of(s, why=None):
    """Every place in one song that passes, best first."""
    if s.seconds < 70 or len(s.beats) < 64: return []
    blocks = [(s.db(s.full, a, a + 6), s.db(s.low, a, a + 6)) for a in np.arange(0, s.seconds - 6, 2)]
    top, toplow = (float(np.quantile([b[i] for b in blocks], .9)) for i in (0, 1))
    step = float(np.median(np.diff(s.beats)))
    seen, lines = [], []
    for d in s.bars:
        for shift in (-2, -1, 0, 1, 2):
            t = d + shift * step
            if t < 17 * step or t > s.seconds - 17 * step: continue
            g = s.fit(t, step, -16, 16)
            if not g: continue
            p, t = g[0], g[1]
            if any(abs(t - u) < .3 * p for u in seen): continue
            seen.append(t)
            k, sure = phase(s, t, p)
            if k or sure < .6: continue
            v = look(s, t, p, top, toplow); lines.append((score(v), t, p, sure, v))
    if not lines: return []
    usual = float(np.quantile([l[0] for l in lines], .85))
    out = []
    for sc, t, p, sure, v in sorted(lines, key=lambda l: -l[0]):
        def no(reason):
            if why is not None: why.append((round(sc, 1), round(t, 2), reason, {k: round(x, 1) for k, x in v.items()}))
        if (r := fails(v)): no(r); continue
        if sc < 18: no('too weak'); continue
        if sc - usual < 3: no('other bar lines are as strong'); continue
        # the exact moment: fit the kicks of the drop to an even grid
        h = kicks(s, t, p, 0, 32)
        if not h or h['spread'] > .008 or h['share'] < .35: no(f'kicks unsure {h}'); continue
        if abs(h['step'] / p - 1) > .006 or abs(h['at'] - t) > .04: no(f"kicks disagree with the beats {h['step'] / p - 1:.4f} {h['at'] - t:.3f}"); continue
        first = [o for env in (s.thump, s.click) if (o := s.onset(env, h['at'], .03))]
        first = min(first, key=lambda o: abs(o[0] - h['at'])) if first else None
        if not first or abs(first[0] - h['at']) > .025: no('the first hit is off the grid'); continue
        hit = first[0]; period = h['step']
        # the build and the drop apart: same tempo, same phase
        a, b = s.fit(hit, period, -32, 0), s.fit(hit, period, 0, 32)
        if not a or not b or a[2] < 14 or b[2] < 20: no('too few beats on one side'); continue
        tempo = a[0] / b[0] - 1
        late = a[1] - b[1]
        ahead = kicks(s, hit, period, -16, -2)  # the build's own hits, when it has a steady run of them
        if ahead and ahead['spread'] < .006 and ahead['share'] > .6 and abs(ahead['step'] / period - 1) < .01:
            late = ahead['at'] - hit; tempo = ahead['step'] / period - 1
        if abs(tempo) > .005 or abs(late) > .03: no(f'build and drop disagree {tempo:.4f} {late:.3f}'); continue
        beats, strength = pulse(s, hit, period)
        if beats < .6 or strength < 1.1: no(f'no pulse to count {beats:.2f} {strength:.2f}'); continue
        out.append(dict(score=sc, stand=sc - usual, at=float(hit), grid=float(h['at']), beat=float(period), tempo=float(tempo), late=float(late),
                        spread=h['spread'], share=float(h['share']), by=h['name'], pulse=beats, sure=sure, v=v))
    return out


def counted(beat):
    """The beat people would count: beat_this now and then hears half or double of it."""
    return beat / 2 if beat > .78 else beat * 2 if beat < .33 else beat


def bars_for(beat):
    """Whole bars of build: 4, or 6 when they would go by too fast."""
    return 4 if 16 * beat >= 6.3 else 6


def clip_of(s, d):
    cut = d['at'] - EARLY
    beat = counted(d['beat']); start = cut - bars_for(beat) * 4 * beat
    if start < 0 or cut + DROP > s.seconds: return None
    a, m = int(round(start * RATE)), int(round(cut * RATE))
    x = s.x[a:m + int(DROP * RATE)].copy(); head = m - a
    x *= min(.95 / np.abs(x).max(), .16 / np.sqrt(np.mean(x[head:] ** 2)))
    fi, fo = int(.03 * RATE), int(.3 * RATE); x[:fi] *= np.linspace(0, 1, fi); x[-fo:] *= np.linspace(1, 0, fo)
    front = np.zeros(int(LEAD * RATE)); n = int(.006 * RATE); i = int(TICK * RATE) - n // 2
    front[i:i + n] = .6 * np.hanning(n) * np.cos(2 * np.pi * 1500 * (np.arange(n) - (n - 1) / 2) / RATE)
    return np.concatenate([front, x]), head / RATE


def build_length(d):
    """Seconds of build in the clip (the same sum as clip_of)."""
    cut = d['at'] - EARLY; beat = counted(d['beat'])
    return (int(round(cut * RATE)) - int(round((cut - bars_for(beat) * 4 * beat) * RATE))) / RATE


def encode(x, out):
    import soundfile as sf
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, x, RATE)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, *encoder(), '-b:a', '48k', '-map_metadata', '-1',
                        '-movflags', '+faststart', str(out)], stdin=subprocess.DEVNULL, check=True)


def start_of(x):
    """Where the sound starts in a decoded clip, from its tick (the same sum as drop.js)."""
    i = int(np.argmax(np.abs(x[:int(.3 * RATE)]) > .15)); a = max(0, i - int(.004 * RATE))
    e = x[a:a + int(.014 * RATE)] ** 2
    return int(round(a + (e * np.arange(len(e))).sum() / e.sum() + (LEAD - TICK) * RATE))


def checked(path, x):
    """How far off (ms) the join is in the encoded clip, decoded again."""
    y = decode(path); shift = start_of(y) - int(LEAD * RATE)
    m = int(LEAD * RATE) + int(x[1] * RATE); w = int(.15 * RATE); r = int(.01 * RATE)
    want = x[0][m - w:m + w]
    lag = max(range(-r, r + 1), key=lambda k: float(np.dot(y[m - w + shift + k:m + w + shift + k], want)))
    return lag / RATE * 1000


# ------------------------------------------------------------------ pictures, to judge by eye

FONT = dict(zip('0123456789.-', ['111101101101111', '010110010010111', '111001111100111', '111001111001111', '101101111001001', '111100111001111',
                                 '111100111101111', '111001001001001', '111101111101111', '111101111001111', '000000000000010', '000000111000000']))


def png(path, img):
    h, w = img.shape[:2]
    raw = b''.join(b'\0' + img[y].tobytes() for y in range(h))
    chunk = lambda k, d: struct.pack('>I', len(d)) + k + d + struct.pack('>I', zlib.crc32(k + d))
    Path(path).write_bytes(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


def write(img, x, y, text, colour=(255, 255, 255), size=3):
    for c in text:
        for i, bit in enumerate(FONT.get(c, '0' * 15)):
            if bit == '1': img[y + i // 3 * size:y + (i // 3 + 1) * size, x + i % 3 * size:x + (i % 3 + 1) * size] = colour
        x += 4 * size


def picture(s, d, number, w=800):
    """Spectrogram and low-end loudness from 10 s before to 6 s after. White: bar lines. Green: the drop."""
    t0, a, b = d['at'], -10, 6
    seg = s.x[max(0, int((t0 + a) * RATE)):int((t0 + b) * RATE)]
    f, _, z = stft(seg, RATE, nperseg=2048, noverlap=2048 - 441, padded=False)
    z = 20 * np.log10(np.abs(z) + 1e-6)
    rows = np.clip(np.searchsorted(f, np.geomspace(30, 16000, 180)), 1, len(f) - 1)[::-1]
    cols = np.linspace(0, z.shape[1] - 1, w).astype(int)
    v = np.clip((z[rows][:, cols] - (z.max() - 70)) / 65, 0, 1)
    spec = (np.stack([np.clip(v * 2, 0, 1), np.clip(v * 2 - .7, 0, 1), np.clip(.5 - np.abs(v - .35), 0, 1) + np.clip(v * 4 - 3, 0, 1)], 2).clip(0, 1) * 255).astype(np.uint8)
    low = np.zeros((70, w, 3), np.uint8) + 20
    top = s.db(s.low, t0, t0 + 5)
    for x in range(w):
        t = t0 + a + (b - a) * x / w
        h = int(np.clip((s.db(s.low, t, t + .06) - top + 36) / 42, 0, 1) * 68)
        low[70 - h:, x] = (255, 170, 60)
    img = np.concatenate([spec, np.zeros((4, w, 3), np.uint8), low])
    X = lambda t: int((t - a) / (b - a) * w)
    k = -40
    while k <= 20:
        if a <= k * 4 * counted(d['beat']) < b: img[:, X(k * 4 * counted(d['beat']))] = (170, 170, 170)
        k += 1
    img[:, X(0) - 1:X(0) + 2] = (40, 255, 80)
    img[:24, :150] = 0
    write(img, 6, 4, f'{number}', (255, 255, 0))
    write(img, 70, 4, f'{d["score"]:.0f}-{60 / counted(d["beat"]):.0f}')
    return np.pad(img, ((3, 3), (3, 3), (0, 0)), constant_values=90)


def sheets(chosen, folder, work, per=10):
    folder.mkdir(parents=True, exist_ok=True)
    pics = []
    for n, (path, d) in enumerate(chosen, 1):
        pics.append(picture(Song(path, work), d, n))
        if len(pics) == per or n == len(chosen):
            while len(pics) % 2: pics.append(np.zeros_like(pics[0]))
            png(folder / f'sheet{(n - 1) // per + 1}.png', np.concatenate([np.concatenate(pics[i:i + 2], 1) for i in range(0, len(pics), 2)]))
            pics = []


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder', type=Path); ap.add_argument('--count', type=int, default=40); ap.add_argument('--work', type=Path)
    ap.add_argument('--root', type=Path, default=ROOT); ap.add_argument('--sheets', type=Path); ap.add_argument('--beats-only', action='store_true')
    ap.add_argument('--leave-out', default='', help='song ids, comma separated, rejected by eye or ear')
    a = ap.parse_args()
    work = a.work or a.folder.with_name(a.folder.name + '-beats'); work.mkdir(parents=True, exist_ok=True)
    music = songs_in_game()
    files = sorted(p for p in a.folder.iterdir() if p.stem in music and p.suffix not in ('.part', '.log'))
    beats_of_all(files, work)
    if a.beats_only: return
    left = set(filter(None, a.leave_out.split(',')))
    found, report = [], {}
    for i, p in enumerate(files):
        title = music[p.stem]['title']
        if p.stem in left or 'interlude' in title.lower() or not (work / f'{p.stem}.npz').exists(): continue
        cache = work / f'{p.stem}.drops.json'
        if cache.exists() and cache.stat().st_mtime > Path(__file__).stat().st_mtime: got = json.loads(cache.read_text())
        else:
            s, why = Song(p, work), []
            got = [d for d in drops_of(s, why) if clip_of(s, d)]
            got = dict(drops=got[:3], no=sorted(why, key=lambda w: -w[0])[:6])
            cache.write_text(json.dumps(got, default=float))
        report[p.stem] = got
        if got['drops']: found.append((got['drops'][0], p))
        if i % 20 == 19: print(f'  ... {i + 1}/{len(files)} songs, {len(found)} with a drop', flush=True)
    # one version of each song, the clearest first
    base = lambda p: re.sub(r'\s*[(\[].*', '', music[p.stem]['title']).lower().strip() or music[p.stem]['title'].lower()
    seen, chosen = set(), []
    for d, p in sorted(found, key=lambda f: -(f[0]['score'] + .4 * f[0]['stand'])):
        if base(p) in seen or len(chosen) >= a.count: continue
        seen.add(base(p)); chosen.append((p, d))
    target = a.root / 'src/settings/game-audio.json'
    data = json.loads((target if target.exists() else ROOT / 'src/settings/game-audio.json').read_text())
    (a.root / 'public/audio').mkdir(parents=True, exist_ok=True); target.parent.mkdir(parents=True, exist_ok=True)
    data['drops'], errors = [], []
    for p, d in chosen:
        name = hashlib.sha1(f'g3|drop|{p.stem}|{d["at"]:.4f}|{d["beat"]:.6f}'.encode()).hexdigest()[:12]
        out = a.root / 'public/audio' / f'{name}.m4a'
        if not out.exists():
            x = clip_of(Song(p, work), d); encode(x[0], out); errors.append(checked(out, x))
        data['drops'].append(dict(id=p.stem, clip=name, at=round(build_length(d), 4), beat=round(counted(d['beat']), 6), bpm=round(60 / counted(d['beat']), 2)))
    target.write_text(json.dumps(data, indent=1) + '\n')
    (work / 'chosen.json').write_text(json.dumps([dict(id=p.stem, **d) for p, d in chosen], indent=1, default=float))
    if a.sheets: sheets(chosen, a.sheets, work)
    print(len(chosen), 'drops from', len(found), 'songs with one, of', len(report), '; join off by at most', round(max(map(abs, errors), default=0), 2), 'ms once encoded')


if __name__ == '__main__':
    main()
