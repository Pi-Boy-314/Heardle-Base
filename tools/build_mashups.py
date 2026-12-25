#!/usr/bin/env python3
"""Make the clips for Mashup: the music of one song under the voice of another, in the same key, tempo and bar.

Run through `npm run songs:games`. It takes a folder of full songs, named by song id, and reads the split parts
from songs-stems/htdemucs/<id>/ when they are there.

How a pair is chosen (after AutoMashUpper, Davies and others, 2014):
  1. demucs splits every song into drums, bass, voice and the rest; beat_this finds the beats and where each bar starts
  2. each song offers its best sung stretches and its fullest instrumental stretches, all 4, 6 or 8 bars long
  3. every voice is tried over every backing, up to 4 half steps up or down: do its chords, beat by beat, fit the other song's?
  4. the best fits are kept, no song more than three times
How a pair is mixed: the voice follows the backing's tempo, both move toward a shared key, and the voice is ridden up and
down so that you can always hear both. Then every finished mashup has to pass: the voice is neither buried nor on top, the beat is
steady, and the sung notes belong to the chords under them. One that fails is left out, and the next best pair is tried.

Output: public/audio/<hash>.m4a (not in git) and "mashups" in src/settings/game-audio.json: [{ ids: [music, voice], file }]
"""
import argparse, hashlib, json, subprocess, tempfile
from concurrent.futures import ProcessPoolExecutor
from pathlib import Path
import numpy as np
from scipy.signal import butter, lfilter, sosfilt, sosfiltfilt, stft
from build_game_audio import encoder, saved_stems, songs_in_game

ROOT = Path(__file__).resolve().parent.parent
RATE = 44100
MOST = 4      # half steps between the two songs' keys
SPEED = .075  # how much faster or slower a voice may get
VOICE = (-3, -.5)  # how loud it is against the music, in dB
IN_TUNE = .5  # how much of what is sung has to fit the chords
PARTS = ('drums', 'bass', 'other', 'vocals')


def decode(path):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(path), '-ac', '2', '-ar', str(RATE), '-f', 'f32le', '-'],
                         stdin=subprocess.DEVNULL, capture_output=True, check=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).T.copy()


def energy(x, hop=.05):
    n = int(hop * RATE); m = x.mean(0); m = m[:len(m) // n * n].reshape(-1, n)
    return (m ** 2).mean(1)


def chroma(x, times):
    """How strong each of the 12 notes is between one beat and the next (beats, 12)."""
    f, t, s = stft(x.mean(0), RATE, nperseg=8192, noverlap=6144, padded=False)
    s = np.abs(s); keep = (f > 55) & (f < 2000); f, s = f[keep], s[keep]
    pitch = 69 + 12 * np.log2(f / 440); near = np.round(pitch)
    weight = np.exp(-((pitch - near) / .25) ** 2) * np.minimum(1, 600 / f)
    notes = np.stack([(s * (weight * (near % 12 == k))[:, None]).sum(0) for k in range(12)])
    out = np.stack([notes[:, (t >= a) & (t < b)].mean(1) if ((t >= a) & (t < b)).any() else np.zeros(12) for a, b in zip(times, times[1:])])
    out = np.log1p(20 * out / (out.max() + 1e-9))
    out = out - out.mean(1, keepdims=True)
    return out


def analyse(path, model_of, beats_of, dev, stems):
    """The song's best sung and best instrumental stretches, each with the sound it needs."""
    x = decode(path); seconds = x.shape[1] / RATE
    if seconds < 60: return []
    beats, bars = map(np.array, beats_of(x.mean(0), RATE)); count = [int(((beats >= p - .05) & (beats < q - .05)).sum()) for p, q in zip(bars, bars[1:])]
    if count and np.mean([k in (3, 6) for k in count]) > .5: return []  # in three: it would stumble over a song in four
    a, b = 0 if seconds < 100 else 12, min(seconds, 190)
    whole = saved_stems(stems, path.stem)
    if whole: stem = {k: v[:, int(a * RATE):int(b * RATE)] for k, v in whole.items()}
    else:
        import torch
        from demucs.apply import apply_model
        part = torch.tensor(x[:, int(a * RATE):int(b * RATE)]); mono = part.mean(0); model = model_of()
        with torch.no_grad():
            out = apply_model(model, ((part - mono.mean()) / (mono.std() + 1e-8))[None].to(dev), split=True, overlap=.1)[0].cpu().numpy() * float(mono.std())
        stem = dict(zip(model.sources, out))
    beats, bars = np.array(beats) - a, np.array(bars) - a
    if len(beats) < 40 or len(bars) < 9: return []
    loud = {k: energy(v) for k, v in stem.items()}; ref = np.quantile(sum(loud.values()), .9) + 1e-12
    level = lambda k, t, u: loud[k][int(t * 20):max(int(t * 20) + 1, int(u * 20))]
    found = []
    for t in bars:
        i = int(np.argmin(np.abs(beats - t)))
        pace = 60 * (len(beats) - 1) / (beats[-1] - beats[0])
        for count in (24,) if 90 < pace < 112 else (16, 32, 64):  # 4 or 8 bars; 6 where those would be too short or too long
            if i + count >= len(beats): continue
            w = beats[i:i + count + 1]; long = w[-1] - w[0]
            if not 10.5 <= long <= 17.5 or w[0] < .3 or w[-1] > b - a - .5: continue
            # an even pulse, or nothing will line up
            grid = np.polyfit(np.arange(count + 1), w, 1); off = np.abs(np.polyval(grid, np.arange(count + 1)) - w).max()
            if off > .06: continue
            start, step = grid[1], grid[0]; end = start + step * count
            voice = level('vocals', start, end) / ref; music = (level('drums', start, end) + level('bass', start, end) + level('other', start, end)) / ref
            sung = float((voice > .012).mean())
            before = level('vocals', max(0, start - .12), start).mean() / ref  # a line should not be cut in half
            drums = float((level('drums', start, end) / ref > .02).mean())
            found.append(dict(start=start, step=step, count=count, sung=sung, voice=float(voice.mean()),
                              sing=sung * min(1, voice.mean() / .06) - .25 * min(1, before / .03),
                              back=min(1, float(music.mean()) / .8) * (.4 + .6 * drums) - .2 * sung))
    picked = []
    for kind in ('sing', 'back'):
        mine = []
        for w in sorted(found, key=lambda w: -w[kind]):
            if kind == 'sing' and (w['sung'] < .55 or w['voice'] < .015): continue
            if all(abs(w['start'] - o['start']) > 7 for o in mine): mine.append(w)
            if len(mine) == 4: break
        for w in mine:
            t0, t1 = w['start'], w['start'] + w['step'] * w['count']; pad = .25
            cut = lambda k: stem[k][:, int((t0 - pad) * RATE):int((t1 + pad) * RATE)].astype(np.float32)
            times = pad + w['step'] * np.arange(w['count'] + 1)
            chords = chroma(cut('bass') + cut('other'), times)
            keep = {'vocals': cut('vocals')} if kind == 'sing' else {k: cut(k) for k in ('drums', 'bass', 'other')}
            picked.append({**w, 'kind': kind, 'pad': pad, 'chords': chords, 'tune': chroma(cut('vocals'), times) if kind == 'sing' else None, 'sound': keep})
    return picked


def fit(back, sing):
    """How well a voice sits on a backing: (score, half steps to move the voice, speed, beats). Six bars also go with the first six of eight."""
    best = (-1, 0, 1, 0)
    for double in (.5, 1, 2):
        speed = sing['step'] / back['step'] * double  # above 1: the voice gets faster
        n, both = back['count'], {back['count'], round(sing['count'] / double)}
        if abs(speed - 1) > SPEED or len(both) > 1 and both != {24, 32}: continue
        n = min(both)
        chords, tune = sing['chords'], sing['tune']
        if double == 2: chords, tune = (c.reshape(-1, 2, 12).mean(1) for c in (chords, tune))
        if double == .5: chords, tune = (np.repeat(c, 2, 0) for c in (chords, tune))
        backing, chords, tune = back['chords'][:n], chords[:n], tune[:n]
        soft = lambda c: (c + np.roll(c, 1, 0) + np.roll(c, -1, 0))
        A, C, T = soft(backing), soft(chords), soft(tune)
        weight = np.linalg.norm(T, axis=1); like = lambda p, q, w: float((w * (p * q).sum(1) / (np.linalg.norm(p, axis=1) * np.linalg.norm(q, axis=1) + 1e-9)).sum() / (w.sum() + 1e-9))
        for half in range(-MOST, MOST + 1):
            score = .55 * like(A, np.roll(C, half, 1), np.ones(len(A))) + .45 * like(A, np.roll(T, half, 1), weight) - .012 * abs(half) - .8 * abs(speed - 1)
            if score > best[0]: best = (score, half, speed, n)
    return best


def stretch(x, speed, half):
    """Faster or slower, higher or lower, each without the other."""
    if abs(speed - 1) < .0005 and not half: return x
    from python_stretch import Signalsmith
    s = Signalsmith.Stretch(); s.preset(2, RATE); s.setTransposeSemitones(half); s.timeFactor = speed
    want = round(x.shape[1] / speed)
    y = s.process(np.pad(x, ((0, 0), (0, RATE))).astype(np.float32))[:, :want]
    return np.pad(y, ((0, 0), (0, want - y.shape[1])))


K = np.concatenate([butter(2, 60, 'high', fs=RATE, output='sos')])
EDGES = [80, 160, 250, 400, 600, 900, 1300, 1900, 2800, 4000, 6000, 9000, 14000]


def bands(x):
    """Loudness per band every 100 ms, roughly as an ear weighs it (time, bands)."""
    f, _, s = stft(x.mean(0), RATE, nperseg=4096, noverlap=0, padded=True); p = np.abs(s) ** 2
    ear = lambda c: 10 ** ((-14 if c < 130 else -6 if c < 250 else -2 if c < 500 else 0 if c < 1200 else 2 if c < 5000 else 0) / 10)
    return np.stack([p[(f >= a) & (f < b)].sum(0) * ear((a * b) ** .5) for a, b in zip(EDGES, EDGES[1:])], 1) + 1e-12


def shares(voice, music):
    """Of what you hear at each moment, how much is the voice (0 to 1). Loud and quiet count as an ear would count them."""
    V, M = bands(voice), bands(music); n = min(len(V), len(M)); V, M = V[:n], M[:n]
    whole = (V + M) ** .3
    return (whole * V / (V + M)).sum(1) / whole.sum(1), V.sum(1)


def levels(x):
    """Loudness second by second, in the way broadcasters measure it (K-weighting, ITU-R BS.1770, at 44.1 kHz)."""
    k = np.tan(np.pi * 1681.974 / RATE); q, v, w = .70718, 1.58486, 1.25872; a0 = 1 + k / q + k * k
    x = lfilter([(v + w * k / q + k * k) / a0, 2 * (k * k - v) / a0, (v - w * k / q + k * k) / a0], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x.mean(0))
    k = np.tan(np.pi * 38.1355 / RATE); q = .50033; a0 = 1 + k / q + k * k
    x = lfilter([1, -2, 1], [1, 2 * (k * k - 1) / a0, (1 - k / q + k * k) / a0], x); n = len(x) // RATE
    return 10 * np.log10((x[:n * RATE].reshape(n, RATE) ** 2).mean(1) + 1e-9)


def names(x):
    """How strong each of the 12 notes is, about every tenth of a second (12, time)."""
    f, _, s = stft(x.mean(0), RATE, nperseg=8192, noverlap=4096); keep = (f > 80) & (f < 2000); f, s = f[keep], np.abs(s[keep])
    pitch = 69 + 12 * np.log2(f / 440); near = np.round(pitch); weight = np.exp(-((pitch - near) / .25) ** 2)
    return np.stack([(s * (weight * (near % 12 == k))[:, None]).sum(0) for k in range(12)])


def in_tune(voice, tonal):
    """How often the note being sung is one of the five strongest under it."""
    v, t = names(voice), names(tonal); loud = np.where(v.sum(0) > np.median(v.sum(0)))[0]; top, sung = t.argsort(0)[-5:], v.argmax(0)
    return float(np.mean([sung[i] in top[:, i] for i in loud]))


def steady(x, beats_of, step):
    """Does the finished mashup have one clear beat, at the speed it was made for?"""
    beats, _ = beats_of(x.mean(0).astype(np.float32), RATE); gaps = np.diff(beats)
    if len(gaps) < 8: return False
    # it may count every beat, every second one or both in turn: only a gap that is no such multiple is a stumble
    return np.mean([min(abs(g / step / t - 1) for t in (.5, 1, 2, 3, 4)) > .06 for g in gaps]) < .08


def mix(back, sing, half, speed, beats):
    """Both songs together, exactly as long as the bars; how often each can be heard; how much is sung; how well the notes fit."""
    down = int(np.clip(round(-half / 3), -1, 1))  # the backing meets the voice part of the way
    n = round(back['step'] * beats * RATE); lead = lambda y, pad: y[:, round(pad * RATE):][:, :n]
    tonal = lead(stretch(back['sound']['bass'] + back['sound']['other'], 1, down), back['pad'])
    music = tonal + lead(back['sound']['drums'], back['pad'])
    voice = lead(stretch(sing['sound']['vocals'], speed, half + down), sing['pad'] / speed)
    voice = np.pad(voice, ((0, 0), (0, max(0, n - voice.shape[1]))))
    voice = sosfilt(butter(2, 110, 'high', fs=RATE, output='sos'), voice, axis=1)
    # quiet words up, shouted ones down
    hop = 441; e = np.sqrt((voice ** 2).mean(0)[:n // hop * hop].reshape(-1, hop).mean(1)); e = np.sqrt(np.convolve(e ** 2, np.ones(30) / 30, 'same'))
    top = np.quantile(e, .8) + 1e-9; on = e > top * .08
    gain = np.where(on, np.clip((top / (e + 1e-9)) ** .6, .5, 3), 1); gain = np.convolve(np.pad(gain, 15, 'edge'), np.ones(31) / 31, 'valid')
    voice = voice * np.interp(np.arange(n), np.arange(len(gain)) * hop, gain)
    music = music / (np.sqrt((music ** 2).mean()) + 1e-9) * .12
    # the music steps back a little where words live, only while there are words
    middle = sosfiltfilt(butter(2, [900, 4200], 'band', fs=RATE, output='sos'), music, axis=1)
    duck = np.convolve(np.pad(on.astype(float), 20, 'edge'), np.ones(41) / 41, 'valid')
    music = music - middle * .3 * np.interp(np.arange(n), np.arange(len(duck)) * hop, duck)
    low, high = .02, 60.
    for _ in range(22):  # as loud as it takes for the voice to be just under half of what you hear while it sings
        g = (low * high) ** .5; share, much = shares(voice * g, music); sung = much > np.quantile(much, .9) * .02
        if share[sung].mean() < .46: low = g
        else: high = g
    a, b = levels(voice * g), levels(music); words = a > a.max() - 15; apart = np.median((a - b)[words])
    g *= 10 ** ((np.clip(apart, *VOICE) - apart) / 20)
    share, much = shares(voice * g, music); sung = much > np.quantile(much, .9) * .02
    return voice * g + music, float(((share > .2) & (share < .8))[sung].mean()), float(sung.mean()), in_tune(voice, tonal)


def save(x, name):
    import soundfile as sf
    x = x.mean(0); x = x * (.14 / (np.sqrt(np.mean(x ** 2)) + 1e-9)); x = np.where(np.abs(x) > .7, np.sign(x) * (.7 + .28 * np.tanh((np.abs(x) - .7) / .28)), x)
    edge = int(.004 * RATE); x[:edge] *= np.linspace(0, 1, edge); x[-edge:] *= np.linspace(1, 0, edge)  # it loops: no click, no gap
    with tempfile.NamedTemporaryFile(suffix='.wav') as t:
        sf.write(t.name, x, RATE)
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', t.name, *encoder(), '-b:a', '48k', '-map_metadata', '-1',
                        '-movflags', '+faststart', str(ROOT / 'public/audio' / f'{name}.m4a')], stdin=subprocess.DEVNULL, check=True)


def load_all(files, work, stems):
    """Every song's stretches, kept in `work` so a second run is quick."""
    import pickle, torch
    from beat_this.inference import Audio2Beats
    dev = 'mps' if torch.backends.mps.is_available() else 'cpu'
    beats_of, loaded, songs = None, [], {}

    def model_of():
        if not loaded:
            from demucs.pretrained import get_model
            loaded.append(get_model('htdemucs').to(dev).eval())
        return loaded[0]

    for i, p in enumerate(files):
        cache = work / f'{p.stem}.pkl'
        if not cache.exists():
            beats_of = beats_of or Audio2Beats(checkpoint_path='final0', device=dev, dbn=False)
            try: got = analyse(p, model_of, beats_of, dev, stems)
            except Exception as e: print('  skipped', p.stem, repr(e)[:120], flush=True); got = []
            cache.write_bytes(pickle.dumps(got))
        songs[p.stem] = pickle.loads(cache.read_bytes())
        if i % 20 == 19: print(f'  ... {i + 1} songs', flush=True)
    return songs


def remember(light):
    global LIGHT
    LIGHT = light


def partners(m):
    """The best stretch of every other song's voice for this song's music: [(score, music, voice, half steps, speed, beats, which stretches)]."""
    out = []
    for v in LIGHT:
        if v == m: continue
        best = max(((*fit(b, s), i, j) for i, b in enumerate(LIGHT[m]) if b['kind'] == 'back' for j, s in enumerate(LIGHT[v]) if s['kind'] == 'sing'), key=lambda o: o[0], default=None)
        if best and best[0] > .2: out.append((best[0], m, v, *best[1:]))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('folder', type=Path); ap.add_argument('--count', type=int, default=60); ap.add_argument('--work', type=Path)
    ap.add_argument('--stems', type=Path, help='parts split before'); ap.add_argument('--again', action='store_true', help='mix again although nothing changed')
    a = ap.parse_args()
    work = a.work or a.folder.with_name(a.folder.name + '-parts'); work.mkdir(exist_ok=True, parents=True)
    music = songs_in_game(); files = sorted(p for p in a.folder.iterdir() if p.stem in music)
    path = ROOT / 'src/settings/game-audio.json'; made = work / 'mashups-made-from.json'; now = [p.stem for p in files]
    have = json.loads(path.read_text())['mashups']
    if not a.again and have and made.exists() and json.loads(made.read_text()) == now and all((ROOT / 'public/audio' / f"{m['file']}.m4a").exists() for m in have):
        print(len(have), 'mashups already made, and no song is new'); return
    (ROOT / 'public/audio').mkdir(parents=True, exist_ok=True)
    songs = load_all(files, work, a.stems)
    light = {k: [{x: y for x, y in w.items() if x != 'sound'} for w in ws] for k, ws in songs.items()}
    with ProcessPoolExecutor(4, initializer=remember, initargs=(light,)) as pool: pairs = sum(pool.map(partners, list(songs), chunksize=4), [])
    pairs.sort(key=lambda p: -p[0]); print(len(pairs), 'pairs fit; best', [round(p[0], 2) for p in pairs[:5]], flush=True)
    from beat_this.inference import Audio2Beats
    beats_of = Audio2Beats(checkpoint_path='final0', device='cpu', dbn=False)
    out, used, met, failed = [], {}, set(), dict(level=0, tune=0, beat=0)
    song = {k: min((o for o in songs if k == o or k.startswith(o + '-')), key=len) for k in songs}  # a remix is the same song: no puzzle in mixing the two
    for score, m, v, half, speed, beats, i, j in pairs:
        b, s = songs[m][i], songs[v][j]
        if len(out) >= a.count: break
        if song[m] == song[v]: continue
        if used.get(m, 0) >= 3 or used.get(v, 0) >= 3 or frozenset((m, v)) in met: continue
        if sum(o['ids'][0] == m for o in out) >= 2 or sum(o['ids'][1] == v for o in out) >= 2: continue
        sound, heard, sung, right = mix(b, s, half, speed, beats)
        wrong = 'level' if heard < .8 or sung < .5 else 'tune' if right < IN_TUNE else None if steady(sound, beats_of, b['step']) else 'beat'
        if wrong: failed[wrong] += 1; continue
        name = hashlib.sha1(f'g3|mash|{m}|{v}'.encode()).hexdigest()[:12]; save(sound, name)
        out.append(dict(ids=[m, v], file=name)); met.add(frozenset((m, v)))
        for k in (m, v): used[k] = used.get(k, 0) + 1
        print(f'{score:.2f}  {half:+d} half steps, speed {speed:.3f}, both heard {heard:.0%}, in tune {right:.0%}  {m}  +  {v}', flush=True)
    data = json.loads(path.read_text()); data['mashups'] = out
    path.write_text(json.dumps(data, indent=1) + '\n'); made.write_text(json.dumps(now))
    print(len(out), 'mashups from', len(used), 'songs; left out:', failed)


if __name__ == '__main__':
    main()
