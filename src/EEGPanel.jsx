// EEGPanel.jsx
// ─────────────────────────────────────────────────────────────────────────────
// HUD panel that displays live EEG band power, arousal index, and connection
// status.  Shown in the bottom-right corner during gameplay.
// ─────────────────────────────────────────────────────────────────────────────

import React from 'react';

// Colour per brainwave band
const BAND_COLORS = {
  delta: '#6677cc',
  theta: '#4499cc',
  alpha: '#00cc88',
  beta:  '#ff8800',
  gamma: '#ff2200',
};

// Colour for stress level
function stressColor(pct) {
  if (pct < 30) return '#00ff88';
  if (pct < 55) return '#ffaa00';
  if (pct < 75) return '#ff4400';
  return '#cc00ff';
}

// Normalise a band value to 0-100% for the mini bar (max expected ~150)
function normBand(val) {
  return Math.min(100, (val / 150) * 100);
}

export default function EEGPanel({ eegData }) {
  if (!eegData) return null;

  const {
    delta = 0, theta = 0, alpha = 0, beta = 0, gamma = 0,
    stress_percent = 0,
    state = 'CALM',
    connected = false,
    mode = 'simulation',
  } = eegData;

  const bands = [
    { name: 'Delta', key: 'delta', val: delta },
    { name: 'Theta', key: 'theta', val: theta },
    { name: 'Alpha', key: 'alpha', val: alpha },
    { name: 'Beta',  key: 'beta',  val: beta  },
    { name: 'Gamma', key: 'gamma', val: gamma },
  ];

  const stateColor = {
    CALM:     '#00ff88',
    MODERATE: '#ffaa00',
    STRESSED: '#ff4400',
    CRITICAL: '#cc00ff',
  }[state] || '#ffffff';

  return (
    <div className="eeg-panel">
      <h4>⚡ EEG LIVE</h4>

      {/* Band power bars */}
      {bands.map(({ name, key, val }) => (
        <div key={key} className="eeg-row">
          <span className="eeg-band-name">{name}</span>
          <div className="eeg-bar-mini">
            <div
              className="eeg-bar-fill"
              style={{
                width: `${normBand(val)}%`,
                background: BAND_COLORS[key],
              }}
            />
          </div>
          <span className="eeg-val">{val.toFixed(1)}</span>
        </div>
      ))}

      {/* Arousal / stress meter */}
      <div className="eeg-stress-bar" style={{ marginTop: 8 }}>
        <div
          className="eeg-stress-fill"
          style={{
            width: `${stress_percent}%`,
            background: stressColor(stress_percent),
          }}
        />
      </div>

      {/* State label */}
      <div className="eeg-state" style={{ color: stateColor }}>
        {state} &mdash; {stress_percent.toFixed(0)}%
      </div>

      {/* Connection status */}
      <div className={`eeg-conn ${connected ? 'connected' : ''}`}>
        <span
          className={`eeg-status-dot ${connected ? 'connected' : ''}`}
          style={{ display: 'inline-block' }}
        />
        {connected
          ? `Python server (${mode})`
          : 'Client simulation (no server)'}
      </div>
    </div>
  );
}
