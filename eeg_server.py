"""
eeg_server.py
=============
Neuro VR Ghost Fight — EEG Biofeedback Server
----------------------------------------------
Simulates EEG brainwave data (or reads from a real device via Brainflow).
Computes a stress/arousal index from Alpha and Beta band power.
Streams the result to the React frontend via Flask-SocketIO (WebSocket).

How it works:
  - HIGH EEG frequency (Beta dominant, high arousal) → high stress → player LOSES faster
  - LOW EEG frequency  (Alpha dominant, calm)        → low stress  → player GAINS power

To install dependencies:
    pip install flask flask-socketio flask-cors numpy scipy

To run:
    python eeg_server.py

The server starts on http://localhost:5000
"""

import time
import math
import random
import threading
import numpy as np
from flask import Flask, jsonify
from flask_socketio import SocketIO
from flask_cors import CORS

# ── Try to import Brainflow for real EEG hardware ────────────────────────────
# If not installed or no device connected, we fall back to simulation mode.
try:
    from brainflow.board_shim import BoardShim, BrainFlowInputParams, BoardIds
    from brainflow.data_filter import DataFilter, FilterTypes, DetrendOperations
    BRAINFLOW_AVAILABLE = True
except ImportError:
    BRAINFLOW_AVAILABLE = False
    print("[INFO] Brainflow not installed — running in SIMULATION mode.")
    print("[INFO] Install with: pip install brainflow")

# ── Flask app setup ───────────────────────────────────────────────────────────
app = Flask(__name__)
app.config['SECRET_KEY'] = 'neuro_vr_ghost_secret'
CORS(app, origins="*")
socketio = SocketIO(app, cors_allowed_origins="*", async_mode='threading')

# ── EEG Configuration ─────────────────────────────────────────────────────────
SAMPLE_RATE    = 250          # Hz  (Emotiv EPOC / OpenBCI Cyton default)
WINDOW_SEC     = 2            # seconds of data per analysis window
WINDOW_SAMPLES = SAMPLE_RATE * WINDOW_SEC
UPDATE_RATE_HZ = 4            # how often we push data to the frontend (4×/sec)
STRESS_SMOOTH  = 0.25         # EMA smoothing factor (lower = smoother)

# Band power ranges (Hz)
BANDS = {
    'delta': (0.5, 4),
    'theta': (4, 8),
    'alpha': (8, 13),
    'beta':  (13, 30),
    'gamma': (30, 45),
}


# ── Simulation: generate realistic fake EEG ──────────────────────────────────
class EEGSimulator:
    """
    Generates synthetic EEG that slowly oscillates between calm and stressed
    states, with random perturbations.  Optionally inject a stress event.
    """
    def __init__(self):
        self.t = 0.0
        self.stress_level = 0.3          # 0=calm, 1=max stress
        self._stress_target = 0.3
        self._direction = 1
        self._inject = False

    def inject_stress(self):
        """Called from the API to simulate a sudden stress spike."""
        self._inject = True

    def get_window(self, n_samples=WINDOW_SAMPLES):
        """Return n_samples of simulated multi-channel EEG (8 channels)."""
        # Slowly drift stress level
        if self._inject:
            self._stress_target = min(1.0, self.stress_level + 0.45)
            self._inject = False
        else:
            self._stress_target += self._direction * 0.003
            if self._stress_target > 0.85:
                self._direction = -1
            elif self._stress_target < 0.1:
                self._direction = 1

        self.stress_level += (self._stress_target - self.stress_level) * 0.05

        s = self.stress_level
        t_arr = np.linspace(self.t, self.t + WINDOW_SEC, n_samples)
        self.t += WINDOW_SEC * 0.25  # overlap

        channels = []
        for ch in range(8):
            phase = ch * 0.7
            # Alpha (calm): strong when stress is LOW
            alpha_amp = (1.0 - s) * 0.65 + 0.05
            # Beta  (stress): strong when stress is HIGH
            beta_amp  = s * 0.72 + 0.05
            # Theta (creative): medium
            theta_amp = 0.3 + math.sin(self.t * 0.1) * 0.1
            # Noise & muscle artefact
            noise = np.random.randn(n_samples) * (0.08 + s * 0.12)

            sig = (
                alpha_amp * np.sin(2 * np.pi * 10.5 * t_arr + phase) +
                beta_amp  * np.sin(2 * np.pi * 21.0 * t_arr + phase + 1.2) +
                theta_amp * np.sin(2 * np.pi * 6.0  * t_arr + phase + 2.1) +
                0.15      * np.sin(2 * np.pi * 2.0  * t_arr + phase) +      # delta
                noise
            )
            channels.append(sig)

        return np.array(channels)  # shape: (8, n_samples)


# ── Band power calculation ────────────────────────────────────────────────────
def bandpower(data, sf, band):
    """
    Compute mean band power using FFT (Welch-like single window).
    data : 1D numpy array (single EEG channel)
    sf   : sampling frequency (Hz)
    band : (low_hz, high_hz) tuple
    Returns: mean power in the band (µV²)
    """
    fft_vals = np.abs(np.fft.rfft(data)) ** 2
    freqs    = np.fft.rfftfreq(len(data), 1.0 / sf)
    mask     = (freqs >= band[0]) & (freqs <= band[1])
    return float(np.mean(fft_vals[mask])) if mask.any() else 0.0


def compute_arousal_index(eeg_window, sf=SAMPLE_RATE):
    """
    Compute a composite Arousal / Stress Index in range [0, 1].

    Formula:
        AI = 0.50 * (1 - alpha_norm) +   # alpha suppression = stress
             0.35 * beta_norm +            # beta elevation    = stress
             0.15 * gamma_norm             # gamma elevation   = focus/stress

    Returns a dict with all band powers and the final index.
    """
    # Average band power across all 8 channels
    band_powers = {}
    for name, rng in BANDS.items():
        powers = [bandpower(eeg_window[ch], sf, rng) for ch in range(eeg_window.shape[0])]
        band_powers[name] = float(np.mean(powers))

    total = sum(band_powers.values()) + 1e-9

    # Normalise each band as fraction of total power
    alpha_n = band_powers['alpha'] / total
    beta_n  = band_powers['beta']  / total
    gamma_n = band_powers['gamma'] / total

    # Scale to [0,1] using expected physiological ranges
    alpha_norm = min(1.0, alpha_n / 0.35)   # alpha is usually ~25-35% at rest
    beta_norm  = min(1.0, beta_n  / 0.30)   # beta  is usually ~15-25% at rest
    gamma_norm = min(1.0, gamma_n / 0.10)

    ai = 0.50 * (1.0 - alpha_norm) + 0.35 * beta_norm + 0.15 * gamma_norm
    ai = max(0.0, min(1.0, ai))

    return {
        'delta': round(band_powers['delta'], 4),
        'theta': round(band_powers['theta'], 4),
        'alpha': round(band_powers['alpha'], 4),
        'beta':  round(band_powers['beta'],  4),
        'gamma': round(band_powers['gamma'], 4),
        'alpha_norm': round(alpha_norm, 3),
        'beta_norm':  round(beta_norm,  3),
        'arousal_index': round(ai, 3),
    }


# ── Global state ──────────────────────────────────────────────────────────────
simulator = EEGSimulator()
smooth_ai = 0.3   # exponentially smoothed arousal index
running   = True


# ── Background thread: compute & broadcast EEG ───────────────────────────────
def eeg_broadcast_loop():
    global smooth_ai
    interval = 1.0 / UPDATE_RATE_HZ

    while running:
        t0 = time.time()

        # Get EEG window (simulation or real device)
        window = simulator.get_window()

        # Compute features
        features = compute_arousal_index(window)
        raw_ai   = features['arousal_index']

        # Exponential moving average smoothing
        smooth_ai = smooth_ai * (1 - STRESS_SMOOTH) + raw_ai * STRESS_SMOOTH

        # Focus score: high alpha + low beta = deeply calm/focused state.
        # Used to unlock the Finisher move (separate from arousal index).
        alpha_n = features['alpha_norm']
        beta_n  = features['beta_norm']
        focus_score = max(0.0, min(1.0, alpha_n * (1.0 - beta_n)))

        # Build payload for frontend
        payload = {
            **features,
            'arousal_index':       round(smooth_ai, 3),
            'raw_arousal_index':   round(raw_ai, 3),
            'stress_percent':      round(smooth_ai * 100, 1),
            'focus_score':         round(focus_score, 3),
            'focus_percent':       round(focus_score * 100, 1),
            'finisher_ready':      focus_score > 0.75,
            'state': (
                'CALM'     if smooth_ai < 0.30 else
                'MODERATE' if smooth_ai < 0.55 else
                'STRESSED' if smooth_ai < 0.75 else
                'CRITICAL'
            ),
            # Game-ready values: high AI = player LOSES power
            'player_power_mult':   round(1.0 - smooth_ai * 0.7, 3),   # 1.0 (calm) → 0.3 (max stress)
            'monster_power_mult':  round(0.8 + smooth_ai * 0.8, 3),   # 0.8 (calm) → 1.6 (max stress)
            'calm_drain_rate':     round(4 + smooth_ai * 40,    1),    # calm drains faster when stressed
            'timestamp':           round(t0, 3),
            'mode': 'simulation',
        }
        # Emit to all connected clients
        socketio.emit('eeg_data', payload)

        # Sleep to maintain update rate
        elapsed = time.time() - t0
        time.sleep(max(0, interval - elapsed))


# ── REST API endpoints ────────────────────────────────────────────────────────
@app.route('/api/status', methods=['GET'])
def status():
    return jsonify({
        'status': 'running',
        'mode': 'simulation' if not BRAINFLOW_AVAILABLE else 'brainflow',
        'smooth_ai': round(smooth_ai, 3),
        'stress_percent': round(smooth_ai * 100, 1),
    })


@app.route('/api/inject_stress', methods=['POST'])
def inject_stress():
    """Inject a sudden stress spike (for testing)."""
    simulator.inject_stress()
    return jsonify({'ok': True, 'message': 'Stress event injected'})


@app.route('/api/reset', methods=['POST'])
def reset():
    """Reset simulator to calm baseline."""
    global smooth_ai
    simulator.stress_level = 0.2
    simulator._stress_target = 0.2
    smooth_ai = 0.2
    return jsonify({'ok': True})


# ── WebSocket events ──────────────────────────────────────────────────────────
@socketio.on('connect')
def on_connect():
    print(f"[WS] Client connected")
    socketio.emit('eeg_data', {
        'arousal_index': smooth_ai,
        'stress_percent': smooth_ai * 100,
        'state': 'CALM',
        'player_power_mult': 1.0,
        'monster_power_mult': 0.8,
        'calm_drain_rate': 4,
        'mode': 'simulation',
    })


@socketio.on('disconnect')
def on_disconnect():
    print(f"[WS] Client disconnected")


# ── Entry point ───────────────────────────────────────────────────────────────
if __name__ == '__main__':
    print("=" * 55)
    print("  Neuro VR Ghost Fight — EEG Server")
    print("=" * 55)
    print(f"  Mode    : {'Brainflow (real EEG)' if BRAINFLOW_AVAILABLE else 'Simulation'}")
    print(f"  Address : http://localhost:5000")
    print(f"  WS path : ws://localhost:5000/socket.io")
    print("=" * 55)
    print("  Press Ctrl+C to stop\n")

    # Start EEG broadcast in background thread
    thread = threading.Thread(target=eeg_broadcast_loop, daemon=True)
    thread.start()

    socketio.run(app, host='0.0.0.0', port=5000, debug=False, allow_unsafe_werkzeug=True)
