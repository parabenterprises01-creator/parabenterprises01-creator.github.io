"""Generate Shayanam's sample audio as seamless 60-second loops.

Every sound is synthesised from scratch (no third-party recordings), so the
app owns all rights to it. Tonal sounds use frequencies with a whole number
of cycles per loop, so they repeat without a click; noise-based sounds are
cross-faded at the seam.

Usage:  python3 tools/gen_audio.py  -> writes audio/*.mp4 (AAC in MP4)
"""
import os
import subprocess
import sys
import tempfile

import numpy as np
from scipy import signal
from scipy.io import wavfile

SR = 32000            # sample rate (Hz) - plenty for calm ambient sound
DUR = 60              # loop length (s)
N = SR * DUR
T = np.arange(N) / SR
OUT = os.path.join(os.path.dirname(__file__), '..', 'audio')
rng = np.random.default_rng(20260309)  # fixed seed: same files every build


def q(freq):
    """Round a frequency so it completes a whole number of cycles per loop."""
    return round(freq * DUR) / DUR


def sine(freq, phase=0.0):
    return np.sin(2 * np.pi * q(freq) * T + phase)


def lfo(cycles_per_loop, depth, base=1.0, phase=0.0):
    """Slow amplitude movement that also loops perfectly."""
    return base + depth * np.sin(2 * np.pi * cycles_per_loop * T / DUR + phase)


def loop_noise(make, fade=SR * 3):
    """Build a noise signal slightly longer than the loop and cross-fade the seam."""
    x = make(N + fade)
    head, tail = x[:fade], x[N:N + fade]
    w = np.linspace(0, 1, fade)
    out = x[:N].copy()
    out[:fade] = head * np.sqrt(w) + tail * np.sqrt(1 - w)
    return out


def brown(n):
    x = np.cumsum(rng.standard_normal(n))
    b, a = signal.butter(1, 20 / (SR / 2), 'highpass')
    return signal.lfilter(b, a, x)


def pink(n):
    # Voss-McCartney approximation via filtering white noise
    b = [0.049922035, -0.095993537, 0.050612699, -0.004408786]
    a = [1, -2.494956002, 2.017265875, -0.522189400]
    return signal.lfilter(b, a, rng.standard_normal(n))


def bandpass(x, lo, hi, order=2):
    sos = signal.butter(order, [lo / (SR / 2), hi / (SR / 2)], 'bandpass', output='sos')
    return signal.sosfiltfilt(sos, x)


def lowpass(x, hi, order=2):
    sos = signal.butter(order, hi / (SR / 2), 'lowpass', output='sos')
    return signal.sosfiltfilt(sos, x)


def circular_lowpass(x, hi, order=2):
    """Filter a loop as if it were circular, so filtering doesn't break the seam."""
    pad = SR * 2
    y = lowpass(np.concatenate([x[-pad:], x, x[:pad]]), hi, order)
    return y[pad:-pad]


def normalise(x, rms_db):
    x = x - np.mean(x)
    rms = np.sqrt(np.mean(x ** 2))
    x = x * (10 ** (rms_db / 20) / rms)
    peak = np.max(np.abs(x))
    if peak > 0.89:                      # soft ceiling around -1 dBFS
        x = np.tanh(x / 0.89) * 0.89
    return x


# ---------------------------------------------------------------- tones
def om_drone(sa):
    """Om-like drone on 'Sa' with Pa and octave, gently breathing."""
    parts = [(1, 1.0), (2, 0.55), (3, 0.30), (4, 0.18), (5, 0.10), (6, 0.06)]
    x = np.zeros(N)
    for k, amp in parts:
        # two slightly detuned voices per partial -> slow, warm beating
        x += amp * (sine(sa * k) + sine(sa * k + 1 / 20, phase=k))
    x += 0.35 * (sine(sa * 1.5) + sine(sa * 1.5 + 1 / 30, phase=1.3))   # Pa (fifth)
    x += 0.25 * sine(sa / 2)                                           # low octave
    # vowel-like resonance "m" (closed mouth) around 250-400 Hz
    sos = signal.butter(2, [180 / (SR / 2), 900 / (SR / 2)], 'bandpass', output='sos')
    pad = SR * 2
    y = signal.sosfiltfilt(sos, np.concatenate([x[-pad:], x, x[:pad]]))[pad:-pad]
    y = 0.6 * y + 0.4 * x
    return y * lfo(6, 0.18, 0.82)                                       # breath every 10 s


def bells():
    """Soft temple-bell strikes with long, inharmonic decays (loop-wrapped)."""
    x = np.zeros(N)
    partials = [(1.0, 1.0, 9.0), (2.0, 0.5, 6.0), (2.76, 0.35, 4.0), (5.4, 0.18, 2.2), (8.93, 0.08, 1.2)]
    strikes = [0.5, 7.5, 15.0, 22.0, 30.5, 37.5, 45.0, 52.5]
    bases = [q(432 / 2), q(432 * 3 / 8), q(432 / 2), q(432 * 2 / 5), q(432 / 2), q(432 * 3 / 8), q(432 * 9 / 32), q(432 / 2)]
    for t0, base in zip(strikes, bases):
        i0 = int(t0 * SR)
        L = SR * 30                                                      # long tail, wraps round the loop
        tt = np.arange(L) / SR
        s = np.zeros(L)
        for ratio, amp, decay in partials:
            s += amp * np.sin(2 * np.pi * base * ratio * tt) * np.exp(-tt / decay)
        s *= np.minimum(1, tt / 0.004)                                   # tiny attack
        s *= np.minimum(1, (L - np.arange(L)) / (SR * 6))                # gentle fade, no cut-off click
        idx = (i0 + np.arange(L)) % N                                    # wrap tail
        np.add.at(x, idx, s * (0.8 + 0.2 * rng.random()))
    return x


# ---------------------------------------------------------------- nature
def rain():
    base = loop_noise(lambda n: bandpass(pink(n), 400, 9000))
    drops = np.zeros(N)
    for _ in range(2600):                                                # light drops
        i = rng.integers(0, N)
        L = int(SR * 0.012)
        d = rng.standard_normal(L) * np.exp(-np.arange(L) / (SR * 0.002))
        idx = (i + np.arange(L)) % N
        drops[idx] += d * rng.uniform(0.1, 0.5)
    drops = bandpass(drops, 1500, 7000)
    return base * lfo(3, 0.08) + 0.35 * drops


def ocean():
    body = loop_noise(lambda n: lowpass(brown(n), 900))
    hiss = loop_noise(lambda n: bandpass(rng.standard_normal(n), 800, 5000))
    # 6 waves per minute, each swelling and receding
    phase = 2 * np.pi * 6 * T / DUR
    swell = (0.5 - 0.5 * np.cos(phase)) ** 2
    return body * (0.35 + 0.65 * swell) / np.std(body) + 0.25 * hiss * swell ** 3 / np.std(hiss)


def crickets():
    x = 0.4 * loop_noise(lambda n: lowpass(pink(n), 600)) / 30
    for carrier, rate, chirp_every, gain in [(4300, 32, 0.9, 1.0), (4700, 28, 1.3, 0.7), (3900, 36, 1.7, 0.5)]:
        pulses = (np.sin(2 * np.pi * q(rate) * T) > 0.3).astype(float)
        period = chirp_every
        gate = ((T % period) < 0.35).astype(float)
        env = lowpass(pulses * gate, 400)
        x += gain * env * sine(carrier) * 0.15
    return x


def wind():
    x = loop_noise(lambda n: pink(n))
    # slowly sweep the brightness so the wind "breathes"
    lo = circular_lowpass(x, 350)
    hi = circular_lowpass(x, 1400)
    m = lfo(4, 0.5, 0.5)
    return (lo * (1 - m) + hi * m) * lfo(5, 0.25, 0.75, phase=1.0)


def deep():
    return loop_noise(lambda n: lowpass(brown(n), 500))


TRACKS = {
    'om-432':   (lambda: om_drone(432 * 2 ** (-21 / 12)), -20),   # Sa = C3 in A=432 tuning
    'om-528':   (lambda: om_drone(528 / 4), -20),                 # 528 Hz family, low octave
    'bells':    (bells, -24),
    'rain':     (rain, -22),
    'ocean':    (ocean, -22),
    'crickets': (crickets, -26),
    'wind':     (wind, -24),
    'deep':     (deep, -22),
}


def main(names):
    os.makedirs(OUT, exist_ok=True)
    for name in names or TRACKS:
        make, rms = TRACKS[name]
        x = normalise(make(), rms)
        # check the loop seam is smooth: jump between last and first sample
        seam = abs(x[-1] - x[0])
        with tempfile.NamedTemporaryFile(suffix='.wav') as tmp:
            wavfile.write(tmp.name, SR, (x * 32767).astype(np.int16))
            out = os.path.join(OUT, f'{name}.mp4')
            subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp.name, '-c:a', 'aac', '-b:a', '64k',
                            '-movflags', '+faststart', '-f', 'mp4', out], check=True)
        print(f'{name:9s} rms {rms} dB  seam-jump {seam:.4f}  {os.path.getsize(out) // 1024} KB')


if __name__ == '__main__':
    main(sys.argv[1:])
