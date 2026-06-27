// useEEG.js
// ─────────────────────────────────────────────────────────────────────────────
// Custom React hook that connects to the Python Flask-SocketIO EEG server
// and exposes live biofeedback data to the game components.
//
// When the server is not reachable (no Python backend running), the hook
// falls back to a client-side simulation so the game always works.
// ─────────────────────────────────────────────────────────────────────────────

import { useState, useEffect, useRef, useCallback } from 'react';
import { io } from 'socket.io-client';

const SERVER_URL      = 'http://localhost:5000';
const RECONNECT_DELAY = 3000;   // ms before retrying connection
const SIM_INTERVAL_MS = 250;    // simulation update rate (4 Hz)
const EMA_ALPHA       = 0.25;   // smoothing factor for simulated AI

// ── Default EEG state (returned before first data arrives) ────────────────────
const DEFAULT_STATE = {
  delta:              0,
  theta:              0,
  alpha:              0,
  beta:               0,
  gamma:              0,
  alpha_norm:         0.6,
  beta_norm:          0.2,
  arousal_index:      0.25,
  raw_arousal_index:  0.25,
  stress_percent:     25,
  focus_score:        0.4,
  focus_percent:      40,
  finisher_ready:     false,
  state:              'CALM',
  player_power_mult:  1.0,
  monster_power_mult: 0.8,
  calm_drain_rate:    4,
  mode:               'simulation',
  connected:          false,
};

// ── Client-side EEG simulation (used when Python server is offline) ───────────
function createSimulator() {
  let t = 0;
  let stressTarget = 0.25;
  let stressCurrent = 0.25;
  let direction = 1;

  return {
    tick() {
      t += SIM_INTERVAL_MS / 1000;

      // Slowly drift stress up and down
      stressTarget += direction * 0.004;
      if (stressTarget > 0.85) direction = -1;
      if (stressTarget < 0.08) direction  = 1;

      stressCurrent = stressCurrent * (1 - EMA_ALPHA) + stressTarget * EMA_ALPHA;
      const s = stressCurrent;

      // Simulate band power ratios
      const alpha = (1 - s) * 0.32 + 0.04 + Math.sin(t * 0.8) * 0.03;
      const beta  = s       * 0.28 + 0.05 + Math.sin(t * 1.3 + 1) * 0.025;
      const theta = 0.18    + Math.sin(t * 0.4) * 0.04;
      const delta = 0.15    + Math.random() * 0.02;
      const gamma = s * 0.08 + 0.02;

      const total = alpha + beta + theta + delta + gamma + 1e-9;
      const alphaN = Math.min(1, alpha / total / 0.35);
      const betaN  = Math.min(1, beta  / total / 0.28);
      const gammaN = Math.min(1, gamma / total / 0.1);

      const ai = Math.max(0, Math.min(1,
        0.50 * (1 - alphaN) + 0.35 * betaN + 0.15 * gammaN
      ));

      const focusScore = Math.max(0, Math.min(1, alphaN * (1 - betaN)));

      return {
        delta: parseFloat((delta * 100).toFixed(2)),
        theta: parseFloat((theta * 100).toFixed(2)),
        alpha: parseFloat((alpha * 100).toFixed(2)),
        beta:  parseFloat((beta  * 100).toFixed(2)),
        gamma: parseFloat((gamma * 100).toFixed(2)),
        alpha_norm:         parseFloat(alphaN.toFixed(3)),
        beta_norm:          parseFloat(betaN.toFixed(3)),
        arousal_index:      parseFloat(ai.toFixed(3)),
        raw_arousal_index:  parseFloat(ai.toFixed(3)),
        stress_percent:     parseFloat((ai * 100).toFixed(1)),
        focus_score:        parseFloat(focusScore.toFixed(3)),
        focus_percent:      parseFloat((focusScore * 100).toFixed(1)),
        finisher_ready:     focusScore > 0.75,
        state: ai < 0.30 ? 'CALM' : ai < 0.55 ? 'MODERATE' : ai < 0.75 ? 'STRESSED' : 'CRITICAL',
        player_power_mult:  parseFloat((1.0 - ai * 0.7).toFixed(3)),
        monster_power_mult: parseFloat((0.8 + ai * 0.8).toFixed(3)),
        calm_drain_rate:    parseFloat((4 + ai * 40).toFixed(1)),
        mode: 'simulation',
        connected: false,
      };
    },

    injectStress() {
      stressTarget = Math.min(1, stressCurrent + 0.45);
    },
  };
}

// ── The hook ──────────────────────────────────────────────────────────────────
export function useEEG(enabled = true) {
  const [eegData, setEegData]       = useState(DEFAULT_STATE);
  const [connected, setConnected]   = useState(false);

  const socketRef    = useRef(null);
  const simRef       = useRef(null);
  const simTimerRef  = useRef(null);
  const enabledRef   = useRef(enabled);
  enabledRef.current = enabled;

  // ── Start client-side simulation ────────────────────────────────────────────
  const startSimulation = useCallback(() => {
    if (simTimerRef.current) return;
    if (!simRef.current) simRef.current = createSimulator();

    simTimerRef.current = setInterval(() => {
      if (!enabledRef.current) return;
      setEegData(prev => ({ ...simRef.current.tick(), connected: false }));
    }, SIM_INTERVAL_MS);
  }, []);

  const stopSimulation = useCallback(() => {
    if (simTimerRef.current) {
      clearInterval(simTimerRef.current);
      simTimerRef.current = null;
    }
  }, []);

  // ── Connect to Python server ─────────────────────────────────────────────────
  useEffect(() => {
    if (!enabled) {
      startSimulation();
      return;
    }

    let reconnectTimer = null;

    const connect = () => {
      const socket = io(SERVER_URL, {
        transports: ['websocket', 'polling'],
        timeout: 4000,
        reconnection: false,
      });
      socketRef.current = socket;

      socket.on('connect', () => {
        setConnected(true);
        stopSimulation();   // stop local sim — real data takes over
        console.log('[EEG] Connected to Python server');
      });

      socket.on('eeg_data', (data) => {
        if (!enabledRef.current) return;
        setEegData({ ...data, connected: true });
      });

      socket.on('disconnect', () => {
        setConnected(false);
        console.warn('[EEG] Server disconnected — falling back to simulation');
        startSimulation();
        reconnectTimer = setTimeout(connect, RECONNECT_DELAY);
      });

      socket.on('connect_error', () => {
        socket.close();
        setConnected(false);
        if (!simTimerRef.current) startSimulation();
        reconnectTimer = setTimeout(connect, RECONNECT_DELAY);
      });
    };

    connect();

    return () => {
      if (reconnectTimer) clearTimeout(reconnectTimer);
      if (socketRef.current) socketRef.current.close();
      stopSimulation();
    };
  }, [enabled, startSimulation, stopSimulation]);

  // ── Expose inject function so UI can trigger stress spikes ─────────────────
  const injectStress = useCallback(async () => {
    if (connected) {
      try {
        await fetch(`${SERVER_URL}/api/inject_stress`, { method: 'POST' });
      } catch { /* ignore */ }
    } else {
      simRef.current?.injectStress();
    }
  }, [connected]);

  return { eegData: { ...eegData, connected }, injectStress };
}
