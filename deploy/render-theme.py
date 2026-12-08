"""Render the original 24-bar Asgard score to a seamless stereo FLAC (numpy, scipy, ffmpeg)."""
from pathlib import Path
import subprocess

import numpy as np
from scipy.signal import butter, sosfilt

RATE = 24000
BEAT = .5  # quaver, in 6/8
BAR = 6 * BEAT
BARS = 24
FRAMES = int(RATE * BAR * BARS)
mix = np.zeros((FRAMES, 2))
rng = np.random.default_rng(1784)
TAU = 2 * np.pi


def place(sound, start, pan, gain):
    """Fold overhanging releases into the downbeat of the next cycle."""
    start = round(start * RATE) % FRAMES
    stereo = gain * sound[:, None] * np.sqrt([(1 - pan) / 2, (1 + pan) / 2])
    n = min(len(sound), FRAMES - start)
    mix[start:start + n] += stereo[:n]
    mix[:len(sound) - n] += stereo[n:]


def voice(instrument, midi, start, length, gain, pan):
    f = 440 * 2 ** ((midi - 69) / 12)
    tail = 1.25 if instrument == 'lyre' else .24
    t = np.arange(round((length + tail) * RATE)) / RATE
    phase = TAU * f * t
    if instrument == 'lyre':
        # Independently decaying modes, plus the slight detuning of a double course.
        tone = np.zeros_like(t)
        for h, weight in enumerate([1, .52, .12, .26, .08, .10, .065, .025], 1):
            mode = h * phase * (1 + .000025 * h * h)
            tone += weight * (.72 * np.sin(mode) + .28 * np.sin(mode * 1.0016)) * np.exp(-t * (1.9 + .44 * h))
        tone *= (1 - np.exp(-t * 400)) * np.exp(-4 * np.maximum(0, t - length))
    else:
        vibrato = np.sin(TAU * (4.65 + rng.random() * .55) * t) * np.minimum(1, t * 2)
        p = phase + (.115 if instrument == 'bow' else .075) * vibrato + .025 * np.sin(TAU * 1.3 * t)
        breath = sosfilt(butter(2, [700, 2600], fs=RATE, btype='bandpass', output='sos'), rng.normal(size=len(t)))
        if instrument == 'bow':
            tone = sum(w * np.sin(h * p) for h, w in enumerate([.9, .38, .3, .12, .1, .075, .04], 1))
            tone += .08 * np.sin(phase * 1.002) + .024 * breath
        elif instrument == 'pipe':
            tone = np.sin(p) + .17 * np.sin(2 * p) + .09 * np.sin(3 * p) + .045 * breath
        else:  # softly blown horn
            tone = .75 * np.sin(p) + .46 * np.sin(2 * p) + .23 * np.sin(3 * p) + .08 * np.sin(4 * p)
        attack = .12 if instrument == 'pipe' else .27
        env = np.sin(np.minimum(t / attack, 1) * np.pi / 2) ** 2
        env *= np.cos(np.clip((t - length) / tail, 0, 1) * np.pi / 2) ** 2
        tone *= env * (.93 + .07 * np.sin(3.4 * t))
    tone[-90:] *= np.linspace(1, 0, 90)
    place(tone, start, pan, gain)


def drum(start, gain, rim=False):
    t = np.arange(int(RATE * .58)) / RATE
    root = 143 if rim else 69
    head = np.sin(TAU * (root * t + 1.8 * (1 - np.exp(-t * 23))))
    skin = sosfilt(butter(2, 1300, fs=RATE, output='sos'), rng.normal(size=len(t)))
    hit = head * np.exp(-t * (17 if rim else 9)) + .43 * skin * np.exp(-t * 52)
    place(hit * (1 - np.exp(-t * 690)) * np.minimum(1, (.58 - t) * 22), start, -.12, gain)


# D dorian. The returning three-note call is answered in a higher register in the middle strain.
chords = [(50,57,62,65),(48,55,60,64),(43,50,59,62),(50,57,62,65),
          (46,53,58,62),(48,55,60,64),(43,50,59,62),(45,52,57,64),
          (53,60,65,69),(48,55,64,67),(43,50,59,62),(50,57,62,65),
          (53,60,65,69),(55,62,67,71),(48,55,64,67),(45,52,57,64),
          (50,57,62,65),(48,55,60,64),(43,50,59,62),(50,57,62,65),
          (46,53,58,62),(43,50,59,62),(45,52,57,64),(50,57,62,65)]
# (quaver, pitch, held quavers); rests leave space for map effects.
melody = [
 [(0,62,1.8),(2,65,.8),(3,69,2.5)],[(0,67,2),(2.75,64,1),(4,62,1.5)],
 [(0,59,2.5),(3,62,1),(4.5,64,1)],[(0,65,2),(2,64,.8),(3,62,2.2)],
 [(1,65,1.5),(3,69,2)],[(0,67,2.7),(3,64,1.5)],[(0,62,1.8),(2,59,.8),(3,57,2)],[(1,60,1),(2.5,62,.8),(4,64,1.5)],
 [(0,69,2.5),(3,72,2)],[(0,71,1.6),(2,69,.8),(3,67,2.4)],[(0,67,1.7),(2,71,.8),(3,74,2)],
 [(0,72,1.5),(1.75,69,1),(3,65,2)],[(0,69,1.6),(2,72,.8),(3,77,1.8)],[(0,74,2),(2.5,71,1),(4,67,1.5)],
 [(0,64,2),(3,67,1.5)],[(0,65,1),(1.5,64,1.5),(3.5,57,1.5)],
 [(0,62,2),(2,65,.8),(3,69,2.4)],[(0,67,2.5),(3,64,2)],[(0,59,2),(2.5,62,1),(4,67,1.4)],
 [(0,65,2),(2,64,.8),(3,62,2)],[(0,58,2),(3,65,1.8)],[(0,67,2.2),(3,62,1.7)],
 [(0,64,2.4),(3,61,1.8)],[(0,62,3.3),(4.5,57,1)]]
for bar, (chord, phrase) in enumerate(zip(chords, melody)):
    at = bar * BAR
    voice('bow', chord[0] - 12, at + .018, BAR - .09, .18, -.15)
    for beat, step in ([(0, 0), (1.5, 1), (3, 2), (5, 1)] if bar % 2 == 0 else [(0, 0), (2, 2), (3, 1), (4.5, 3)]):
        voice('lyre', chord[step], at + BEAT * beat + rng.uniform(0, .021), .88, rng.uniform(.16, .22), -.37)
    if 6 <= bar < 20:
        drum(at + .026, .22)
        drum(at + 3 * BEAT + .018, .09, True)
    if 8 <= bar < 16:
        voice('horn', chord[1] - 12, at + 1.5, 1.15, .12, .30)
        voice('bow', chord[3] - 12, at + .11, 2.55, .12, -.45)
    for beat, note, held in phrase:
        voice('pipe' if bar < 16 else 'bow', note + (12 if bar < 8 else 0),
              at + BEAT * beat + .055, held * BEAT, .207 if bar < 16 else .17, .21)
    if bar in [3, 7, 15, 19, 23]:
        for beat, step in [(4.2, 2), (5.2, 3)]:
            voice('lyre', chord[step] + 12, at + BEAT * beat, .6, .10, .48)

# Circular early reflections keep the acoustic space intact through the loop boundary.
dry = mix.copy()
for time, level in [(.041,.13),(.079,.10),(.131,.085),(.203,.075),(.323,.055),(.477,.035),(.68,.021)]:
    mix += level * np.roll(dry[:, ::-1], round(time * RATE), axis=0)
mix = np.tanh(mix * 1.4)
pcm = (mix * (25000 / np.max(np.abs(mix)))).astype('<i2')
out = Path(__file__).resolve().parents[1] / 'public/audio/fjord-watch.flac'
out.parent.mkdir(exist_ok=True)
subprocess.run(['ffmpeg','-v','error','-y','-f','s16le','-ar',str(RATE),'-ac','2','-i','pipe:0',
                '-metadata','title=Дозор над фьордом','-compression_level','8',str(out)],input=pcm.tobytes(),check=True)
