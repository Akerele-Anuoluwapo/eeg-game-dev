# Neuro VR Fiery Arena 🔥⚔🔥

EEG-driven biofeedback fighting game — choose your fighter, battle in a fiery
volcanic arena, and unlock a powerful Finisher move when your EEG shows deep
calm/focus.

- **High EEG stress (Beta dominant)** → you hit weaker, opponent hits harder
- **Low EEG stress (Alpha dominant)** → Focus Mode: bonus damage on attacks
- **Deep focus (high Alpha, low Beta) sustained** → unlocks your character's
  unique **Finisher** — press `X` for an instant win!

---

## 📁 Project Structure

```
neuro_vr_ghost/
├── eeg_server.py        ← Python Flask backend (EEG + WebSocket)
├── requirements.txt     ← Python dependencies
├── package.json         ← Node/React dependencies
├── vite.config.js       ← Vite bundler config
├── index.html           ← HTML entry point
└── src/
    ├── index.jsx        ← React entry point
    ├── App.jsx          ← Main game component (React + Canvas 2D)
    ├── EEGPanel.jsx     ← Live EEG HUD panel component
    ├── useEEG.js        ← Custom React hook (WebSocket + fallback simulation)
    ├── audioEngine.js   ← Web Audio synth — music & SFX (no external files)
    ├── characters.js    ← Character roster definitions
    └── styles.css       ← All CSS (fiery theme, HUD, screens, char-select)
```

---

## 🐍 Step 1 — Start the Python EEG Server

```bash
# Create & activate a virtual environment (Python 3.12 recommended)
python3.12 -m venv venv
source venv/bin/activate

# Install dependencies
pip install -r requirements.txt

# Start the EEG server
python eeg_server.py
```

The server runs at **http://localhost:5000**
- Simulates EEG brainwaves by default (no hardware needed)
- Streams stress + focus data via WebSocket to the React game
- POST `/api/inject_stress` to trigger a stress spike
- GET  `/api/status` to check current stress level

To use **real EEG hardware** (Emotiv, OpenBCI):
```bash
pip install brainflow
```

---

## ⚛️ Step 2 — Start the React Game

Open a **second terminal tab** (Cmd+T), then:

```bash
# Install Node dependencies (first time only)
npm install

# Start development server
npm run dev
```

Open **http://localhost:3000** in your browser.

> **No Python server?** The game works anyway — it falls back to a
> client-side EEG simulation automatically.

---

## 🎮 Controls

| Key | Action |
|-----|--------|
| `C` (hold) | Charge focus energy + attack |
| `F` | Panic (drains focus energy) |
| `A` / `D` | Move left / right |
| `W` | Jump |
| `S` | Block (reduces damage by 82%) |
| `X` | **FINISHER** — instant win when ready! |

---

## 🥊 Characters

| Character | Title | Power | Speed | Defense | Finisher |
|-----------|-------|-------|-------|---------|----------|
| 🔥 Ember Kai | The Flame Fist | 8 | 6 | 6 | INFERNO COLLAPSE |
| ⚡ Voltrix | The Storm Sovereign | 7 | 9 | 5 | THUNDER ASCENSION |

Pick your fighter and an opponent on the character select screen.

---

## 🧠 How EEG Affects the Game

| EEG State | Arousal Index | Player Effect | Opponent Effect |
|-----------|--------------|---------------|----------------|
| CALM      | 0 – 30%      | Full attack power, Focus Mode likely active | Slower |
| MODERATE  | 30 – 55%     | Slightly reduced power | Normal |
| STRESSED  | 55 – 75%     | Weakened attacks | More aggressive |
| CRITICAL  | 75 – 100%    | Very weak | Enraged, fast |

**Focus Mode** (focus score > 60%): your attacks deal **+40% damage** and your
character glows brighter.

**Finisher Ready** (focus score > 75% sustained): a banner appears —
press `X` within range of your opponent for an instant win with a dramatic
finishing move and sound effect!

---

## 🎵 Music & Sound

All music and sound effects are **generated live with the Web Audio API** —
no external audio files needed. This includes:
- Looping fiery battle theme (bass + percussion + atmospheric drone)
- Hit/block/jump/combo sound effects
- Power-up sound when Finisher becomes ready
- Dramatic finisher sound + victory/defeat fanfares

Toggle music on/off from the main menu.

---

## ⚙️ Difficulty Levels

| Level | Name | Round Time | Opponent HP |
|-------|------|------------|------------|
| 1 | NOVICE   | 3 minutes  | 150 |
| 2 | WARRIOR  | 2 minutes  | 220 |
| 3 | CHAMPION | 90 seconds | 320 |
| 4 | LEGEND   | 60 seconds | 450 |

---

## 🔧 Build for Production

```bash
npm run build
# Output goes to dist/ folder — open dist/index.html
```
