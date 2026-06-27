// App.jsx — Neuro VR Fiery Arena (main game component)
import React, { useState, useEffect, useRef, useCallback } from 'react';
import './styles.css';
import EEGPanel from './EEGPanel';
import { useEEG } from './useEEG';
import { CHAR_LIST, getCharacter } from './characters';
import { sfx, startMusic, stopMusic, setMusicIntensity, initAudio } from './audioEngine';

const DIFFS = {
  1:{name:'NOVICE',  color:'#00cc66',time:180,oHP:150,pHP:120,atkRate:1.25,oDmg:5, pDmgM:1.0,oSpd:2.5},
  2:{name:'WARRIOR', color:'#ffaa00',time:120,oHP:220,pHP:100,atkRate:.82, oDmg:9, pDmgM:1.1,oSpd:3.8},
  3:{name:'CHAMPION',color:'#ff4400',time:90, oHP:320,pHP:100,atkRate:.58, oDmg:14,pDmgM:1.3,oSpd:5.0},
  4:{name:'LEGEND',  color:'#cc00ff',time:60, oHP:450,pHP:80, atkRate:.38, oDmg:20,pDmgM:1.6,oSpd:7.0},
};
const DIFF_INFO = {
  1:'Easy — long round, opponent attacks slowly, great for beginners',
  2:'Normal — balanced challenge, 2 minute round',
  3:'Hard — opponent is aggressive, 90 seconds, higher damage',
  4:'LEGEND — max speed, max damage, only 60 seconds!',
};
const EMBERS = ['🔥','✨','💢'];

function fmtTime(s) {
  const m = Math.floor(s/60), sec = Math.floor(s%60);
  return `${String(m).padStart(2,'0')}:${String(sec).padStart(2,'0')}`;
}

export default function App() {
  const [screen, setScreen]   = useState('menu'); // menu | select | playing | over
  const [diff, setDiff]       = useState(1);
  const [playerCharId, setPlayerCharId] = useState('ember');
  const [oppCharId, setOppCharId]       = useState('voltrix');
  const [selectStep, setSelectStep]     = useState('player'); // player | opponent
  const [eegEnabled, setEegEnabled] = useState(true);
  const [musicOn, setMusicOn] = useState(true);
  const { eegData, injectStress } = useEEG(eegEnabled);

  const G = useRef({});
  const keysRef = useRef({});
  const canvasRef = useRef(null);
  const animRef = useRef(null);

  const [pHP, setPHP]         = useState(100);
  const [oHP, setOHP]         = useState(200);
  const [calm, setCalm]       = useState(60);
  const [timeLeft, setTime]   = useState(180);
  const [comboText, setCombo] = useState('');
  const [calmStatus, setCalmStatus] = useState('Hold C to charge focus');
  const [emberParticles, setEmberParticles] = useState([]);
  const [flashColor, setFlashColor] = useState('transparent');
  const [overData, setOverData] = useState(null);
  const [focusPercent, setFocusPercent] = useState(40);
  const [finisherReady, setFinisherReady] = useState(false);
  const [finisherText, setFinisherText] = useState('');

  // ── Audio init on first interaction ─────────────────────────────────────────
  useEffect(() => {
    const unlock = () => { initAudio(); window.removeEventListener('click', unlock); window.removeEventListener('keydown', unlock); };
    window.addEventListener('click', unlock);
    window.addEventListener('keydown', unlock);
    return () => { window.removeEventListener('click', unlock); window.removeEventListener('keydown', unlock); };
  }, []);

  // ── Music control ─────────────────────────────────────────────────────────
  useEffect(() => {
    if (screen === 'playing' && musicOn) startMusic();
    else stopMusic();
    return () => stopMusic();
  }, [screen, musicOn]);

  // ── Keyboard ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const down = e => {
      const k = e.key.toLowerCase();
      if (!keysRef.current[k]) {
        // Just-pressed events for sfx
        if (k === 'w' && screen === 'playing') sfx.jump();
        if (k === 's' && screen === 'playing') sfx.block();
      }
      keysRef.current[k] = true;
      e.preventDefault();
    };
    const up   = e => { keysRef.current[e.key.toLowerCase()] = false; };
    window.addEventListener('keydown', down, { passive: false });
    window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, [screen]);

  // ── Ember particles (fiery background) ─────────────────────────────────────
  useEffect(() => {
    const iv = setInterval(() => {
      if (screen !== 'playing') return;
      const id = Date.now() + Math.random();
      const p  = { id, emoji: EMBERS[Math.floor(Math.random()*EMBERS.length)],
                   left: Math.random()*100, dur: 2.5 + Math.random()*2.5,
                   size: 14 + Math.random()*16 };
      setEmberParticles(prev => [...prev.slice(-25), p]);
      setTimeout(() => setEmberParticles(prev => prev.filter(x => x.id !== id)), 5000);
    }, 350);
    return () => clearInterval(iv);
  }, [screen]);

  const flash = useCallback((color = 'rgba(180,40,0,0.42)') => {
    setFlashColor(color);
    setTimeout(() => setFlashColor('transparent'), 95);
  }, []);

  const showCombo = useCallback((n) => {
    if (n < 2) return;
    setCombo(`${n}× COMBO!`);
    sfx.combo();
    setTimeout(() => setCombo(''), 750);
  }, []);

  // ── Start game ────────────────────────────────────────────────────────────
  const startGame = useCallback((d) => {
    const D = DIFFS[d];
    const pChar = getCharacter(playerCharId);
    const oChar = getCharacter(oppCharId);
    G.current = {
      d, D, pChar, oChar,
      pHP: D.pHP, oHP: D.oHP, calm: 60,
      atkTimer: 0, oTimer: 0,
      roundTime: D.time, rtAcc: 0,
      combo: 0, comboMax: 0,
      hitStop: 0, camShake: 0,
      pVX: 0, pVY: 0, oVX: 0, oVY: 0,
      pGnd: true, oGnd: true,
      win: false, startMs: Date.now(), totalDmg: 0,
      pX: -3.5, pY: 0,
      oX:  3.5, oY: 0,
      eegAI: 0.25, eegPMult: 1.0, eegOMult: 0.8, eegDrain: 4,
      focusScore: 0.4,
      finisherUsed: false,
      finisherActive: 0,
    };
    setPHP(D.pHP); setOHP(D.oHP); setCalm(60); setTime(D.time);
    setFinisherReady(false);
    sfx.roundStart();
    setScreen('playing');
  }, [playerCharId, oppCharId]);

  // ── Canvas 2D game renderer ───────────────────────────────────────────────
  useEffect(() => {
    if (screen !== 'playing') {
      if (animRef.current) cancelAnimationFrame(animRef.current);
      return;
    }
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    let T = 0, prev = performance.now();

    const resize = () => { canvas.width = window.innerWidth; canvas.height = window.innerHeight; };
    resize();
    window.addEventListener('resize', resize);

    // Fire particle field (background)
    const fireParticles = Array.from({length:60}, () => ({
      x: Math.random(), y: 0.55 + Math.random()*0.45,
      speed: 0.1 + Math.random()*0.3, size: 2+Math.random()*5,
      phase: Math.random()*Math.PI*2, hue: Math.random()
    }));

    // Lava cracks (static positions)
    const cracks = Array.from({length:10}, () => ({
      x: Math.random(), y: 0.85 + Math.random()*0.13,
      len: 0.05 + Math.random()*0.15, ang: Math.random()*Math.PI*2
    }));

    function worldToScreen(wx, wy, cx, W, H) {
      const scale = Math.min(W, H) / 14;
      return { sx: W/2 + (wx - cx)*scale, sy: H*0.58 - wy*scale*0.9 };
    }

    function drawFighter(ctx, x, y, isPlayer, T, char, focusActive, finisherActive, W, H, cx) {
      const { sx, sy } = worldToScreen(x, y, cx, W, H);
      const scale = Math.min(W,H)/14;
      const col = `#${char.bodyColor.toString(16).padStart(6,'0')}`;
      const glow = char.color;
      const bob = Math.sin(T*3.2)*3;

      ctx.save();
      ctx.shadowColor = glow;
      ctx.shadowBlur = finisherActive ? 40 : 18;
      ctx.globalAlpha = 0.92;

      // Aura — bigger/brighter when focus active
      const auraStrength = finisherActive ? 1.0 : (focusActive ? 0.55 : 0.15);
      ctx.globalAlpha = 0.14 * auraStrength;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx, sy - scale*2, scale*(1.4 + auraStrength*0.6), 0, Math.PI*2);
      ctx.fill();
      ctx.globalAlpha = 0.92;

      // Torso
      ctx.fillStyle = col;
      ctx.fillRect(sx - scale*0.52, sy - scale*3.5 + bob, scale*1.05, scale*1.35);

      // Head
      ctx.fillRect(sx - scale*0.35, sy - scale*4.65 + bob, scale*0.7, scale*0.7);

      // Eyes — glow brighter with focus
      ctx.globalAlpha = 1;
      ctx.shadowBlur = finisherActive ? 30 : 12;
      ctx.fillStyle = glow;
      ctx.beginPath();
      ctx.arc(sx - scale*0.18, sy - scale*4.35 + bob, scale*(0.09 + auraStrength*0.04), 0, Math.PI*2);
      ctx.arc(sx + scale*0.18, sy - scale*4.35 + bob, scale*(0.09 + auraStrength*0.04), 0, Math.PI*2);
      ctx.fill();

      // Arms
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = col;
      ctx.fillRect(sx - scale*0.93, sy - scale*3.6 + bob + Math.sin(T*8)*scale*0.3, scale*0.26, scale*0.78);
      ctx.fillRect(sx + scale*0.67, sy - scale*3.6 + bob + Math.sin(T*8+Math.PI)*scale*0.3, scale*0.26, scale*0.78);

      // Legs
      ctx.fillRect(sx - scale*0.42, sy - scale*2.1 + bob, scale*0.3, scale*0.9);
      ctx.fillRect(sx + scale*0.12, sy - scale*2.1 + bob, scale*0.3, scale*0.9);

      // Energy particles around fighter when focus/finisher active
      if (auraStrength > 0.3) {
        for (let i=0;i<6;i++) {
          const a = T*3 + i*(Math.PI/3);
          const r = scale*(1.0 + auraStrength*0.5);
          const px = sx + Math.cos(a)*r;
          const py = sy - scale*2 + Math.sin(a)*r*0.6;
          ctx.globalAlpha = 0.5 * auraStrength;
          ctx.fillStyle = glow;
          ctx.beginPath();
          ctx.arc(px, py, scale*0.06, 0, Math.PI*2);
          ctx.fill();
        }
      }

      ctx.restore();

      // Shadow
      ctx.save();
      ctx.globalAlpha = 0.3 * Math.max(0, 1 - y/5);
      ctx.fillStyle = '#000';
      ctx.beginPath();
      ctx.ellipse(sx, worldToScreen(x,0,cx,W,H).sy, scale*0.55, scale*0.12, 0, 0, Math.PI*2);
      ctx.fill();
      ctx.restore();
    }

    function drawScene(ctx, W, H, T, fireParticles, cracks) {
      // Sky gradient — fiery dusk
      const sky = ctx.createLinearGradient(0,0,0,H);
      sky.addColorStop(0, '#2a0a00');
      sky.addColorStop(0.4, '#5a1500');
      sky.addColorStop(0.7, '#8a2800');
      sky.addColorStop(1, '#1a0500');
      ctx.fillStyle = sky;
      ctx.fillRect(0,0,W,H);

      // Sun/glow
      ctx.save();
      const sunGrd = ctx.createRadialGradient(W*0.5, H*0.35, 0, W*0.5, H*0.35, H*0.5);
      sunGrd.addColorStop(0, 'rgba(255,180,40,0.5)');
      sunGrd.addColorStop(1, 'rgba(255,80,0,0)');
      ctx.fillStyle = sunGrd;
      ctx.fillRect(0,0,W,H);
      ctx.restore();

      // Distant volcano silhouettes
      ctx.save();
      ctx.fillStyle = 'rgba(20,5,0,0.85)';
      for (let i=0;i<3;i++) {
        const cx2 = W*(0.15 + i*0.35);
        ctx.beginPath();
        ctx.moveTo(cx2 - W*0.18, H*0.56);
        ctx.lineTo(cx2, H*0.32);
        ctx.lineTo(cx2 + W*0.18, H*0.56);
        ctx.closePath();
        ctx.fill();
        // Lava glow at peak
        ctx.save();
        ctx.globalAlpha = 0.5 + Math.sin(T*2+i)*0.2;
        ctx.fillStyle = '#ff6600';
        ctx.shadowColor = '#ff6600';
        ctx.shadowBlur = 20;
        ctx.beginPath();
        ctx.arc(cx2, H*0.33, 6, 0, Math.PI*2);
        ctx.fill();
        ctx.restore();
      }
      ctx.restore();

      // Ground — cracked lava floor
      const grd = ctx.createLinearGradient(0, H*0.55, 0, H);
      grd.addColorStop(0, '#1a0500');
      grd.addColorStop(1, '#0a0200');
      ctx.fillStyle = grd;
      ctx.fillRect(0, H*0.55, W, H);

      // Lava cracks glowing
      cracks.forEach(c => {
        ctx.save();
        const x = c.x*W, y = c.y*H;
        const glow = 0.4 + Math.sin(T*3 + c.x*10)*0.3;
        ctx.strokeStyle = `rgba(255,${100+Math.floor(glow*100)},0,${0.6*glow})`;
        ctx.shadowColor = '#ff6600';
        ctx.shadowBlur = 10;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + Math.cos(c.ang)*c.len*W, y + Math.sin(c.ang)*c.len*H*0.3);
        ctx.stroke();
        ctx.restore();
      });

      // Rising ember particles
      fireParticles.forEach(p => {
        p.y -= p.speed * 0.003;
        if (p.y < 0) { p.y = 1; p.x = Math.random(); }
        const x = p.x*W + Math.sin(T*2+p.phase)*8;
        const y = p.y*H;
        const op = Math.max(0, 1 - p.y) * 0.6;
        ctx.save();
        ctx.globalAlpha = op;
        ctx.shadowColor = '#ff8800';
        ctx.shadowBlur = 8;
        ctx.fillStyle = `hsl(${20+p.hue*30}, 100%, ${50+p.hue*20}%)`;
        ctx.beginPath();
        ctx.arc(x, y, p.size*0.5, 0, Math.PI*2);
        ctx.fill();
        ctx.restore();
      });

      // Heat haze overlay at bottom
      const haze = ctx.createLinearGradient(0, H*0.5, 0, H*0.75);
      haze.addColorStop(0, 'transparent');
      haze.addColorStop(1, 'rgba(255,100,0,0.08)');
      ctx.fillStyle = haze;
      ctx.fillRect(0, H*0.5, W, H);
    }

    function loop() {
      const now = performance.now();
      const dt  = Math.min((now - prev)/1000, 0.05);
      prev = now; T += dt;

      const W = canvas.width, H = canvas.height;
      const g = G.current;
      if (!g.D) { animRef.current = requestAnimationFrame(loop); return; }

      if (g.hitStop > 0) { g.hitStop--; animRef.current = requestAnimationFrame(loop); return; }

      g.rtAcc += dt;
      if (g.rtAcc >= 0.25) {
        g.rtAcc = 0;
        g.roundTime = Math.max(0, g.roundTime - 0.25);
        setTime(g.roundTime);
        if (g.roundTime <= 0) { endGame(false, g); return; }
      }

      // Finisher active countdown
      if (g.finisherActive > 0) {
        g.finisherActive -= dt;
        if (g.finisherActive <= 0) g.finisherActive = 0;
      }

      const k = keysRef.current;
      const hC=k['c'],hF=k['f'],hS=k['s'],hA=k['a'],hD=k['d'],pW=k['w'],hX=k['x'];

      const eegDrain = g.eegDrain || 4;
      if (hC) g.calm = Math.min(100, g.calm + 40*dt);
      else if (hF) g.calm = Math.max(0, g.calm - 58*dt);
      else g.calm = Math.max(0, g.calm - (eegDrain/10)*dt*6);
      setCalm(g.calm);

      // Player move
      if (hA) g.pVX = -5.5; else if (hD) g.pVX = 5.5; else g.pVX *= 0.72;
      if (pW && g.pGnd) { g.pVY = 8.5; g.pGnd = false; }
      g.pVY -= 20*dt;
      g.pY += g.pVY*dt;
      if (g.pY <= 0) { g.pY=0; g.pVY=0; g.pGnd=true; }
      g.pX += g.pVX*dt;
      g.pX = Math.max(-7, Math.min(3, g.pX));

      const pMult = g.eegPMult || 1.0;
      const oMult = g.eegOMult || 0.8;

      // Focus active = EEG-detected calm/focus boost
      const focusActive = (g.focusScore || 0) > 0.6;
      const finisherActive = g.finisherActive > 0;

      // ── FINISHER MOVE ────────────────────────────────────────────────────
      const dist = Math.abs(g.pX - g.oX);
      if (hX && g.finisherReady && !g.finisherUsed && dist < 4.5) {
        g.finisherUsed = true;
        g.finisherActive = 1.2;
        const dmg = g.oHP; // instant KO
        g.oHP = 0;
        g.totalDmg += dmg;
        g.hitStop = 8;
        g.camShake = 1.0;
        flash('rgba(255,200,0,0.5)');
        sfx.finisher();
        setFinisherText(g.pChar.finisherName);
        setTimeout(() => setFinisherText(''), 2000);
      }

      // Attack
      g.atkTimer += dt;
      if (hC && g.calm > 42 && g.atkTimer > 0.38 && dist < 3.1) {
        g.atkTimer = 0;
        let baseDmg = 10 + g.calm*0.2;
        if (focusActive) baseDmg *= 1.4; // EEG focus boost
        const dmg = baseDmg * g.D.pDmgM * pMult;
        g.oHP = Math.max(0, g.oHP - dmg);
        g.totalDmg += dmg;
        g.combo++;
        if (g.combo > g.comboMax) g.comboMax = g.combo;
        showCombo(g.combo);
        g.oVX += g.pX < g.oX ? 3.8 : -3.8;
        g.oVY = 3.2; g.oGnd = false;
        g.hitStop = 2; g.camShake = 0.3;
        flash(focusActive ? 'rgba(255,200,0,0.3)' : 'rgba(255,100,0,0.22)');
        sfx.hit();
      } else if (!hC) g.combo = 0;

      // Opponent AI
      g.oTimer += dt;
      const oSpd = g.D.oSpd * (1 + (1 - g.oHP/g.D.oHP)*0.55) * oMult;
      const oDir = g.pX < g.oX ? -1 : 1;
      if (dist > 2.5) g.oVX += oDir * oSpd * dt * 4.5;
      else g.oVX *= 0.8;
      g.oVX = Math.max(-oSpd, Math.min(oSpd, g.oVX));
      g.oVY -= 20*dt;
      g.oX += g.oVX*dt;
      g.oY += g.oVY*dt;
      if (g.oY <= 0) { g.oY=0; g.oVY=0; g.oGnd=true; }
      g.oX = Math.max(-3, Math.min(7, g.oX));

      const rate = g.D.atkRate * (1 - (1 - g.oHP/g.D.oHP)*0.4);
      if (g.oTimer > rate && dist < 2.7 && !finisherActive) {
        g.oTimer = 0;
        let dmg = g.D.oDmg * (1 + (1 - g.oHP/g.D.oHP)*0.45) * oMult;
        if (hS) dmg *= 0.18;
        g.pHP = Math.max(0, g.pHP - dmg);
        g.pVX += g.pX < g.oX ? -4.5 : 4.5;
        g.pVY = 2.8; g.pGnd = false;
        flash();
        g.hitStop = 1;
        sfx.hit();
      }
      if (g.oGnd && Math.random() < 0.005) { g.oVY=7; g.oGnd=false; }
      if (g.d >= 3 && Math.random() < 0.003*g.d && dist > 5.5 && !finisherActive) {
        g.oX = g.pX + (g.pX < g.oX ? 3.2 : -3.2);
        flash('rgba(255,150,0,0.45)');
      }

      setPHP(g.pHP); setOHP(g.oHP);

      // Focus / EEG status messages
      if (finisherActive) setCalmStatus('🌟 ' + g.pChar.finisherName + '!');
      else if (g.finisherReady && !g.finisherUsed) setCalmStatus('⭐ FINISHER READY — Press X!');
      else if (focusActive) setCalmStatus('🔵 FOCUS MODE ACTIVE — bonus damage!');
      else if (g.calm > 78) setCalmStatus('🔵 Power Max — unleash with C!');
      else if (g.calm > 45) setCalmStatus('Hold C to charge focus energy');
      else if (hF) setCalmStatus('🔴 PANIC — losing focus!');
      else setCalmStatus('⚠ Focus depleted — hold C!');

      // Camera shake from finisher
      const cx = (g.pX + g.oX) / 2;

      drawScene(ctx, W, H, T, fireParticles, cracks);
      drawFighter(ctx, g.pX, g.pY, true,  T, g.pChar, focusActive, finisherActive, W, H, cx);
      drawFighter(ctx, g.oX, g.oY, false, T, g.oChar, false, false, W, H, cx);

      // Finisher flash overlay
      if (finisherActive) {
        ctx.save();
        ctx.globalAlpha = Math.min(0.5, g.finisherActive * 0.5);
        ctx.fillStyle = '#ffcc00';
        ctx.fillRect(0,0,W,H);
        ctx.restore();
      }

      if (g.pHP <= 0) { endGame(false, g); return; }
      if (g.oHP <= 0) { endGame(true,  g); return; }

      animRef.current = requestAnimationFrame(loop);
    }

    animRef.current = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(animRef.current);
      window.removeEventListener('resize', resize);
    };
  // eslint-disable-next-line
  }, [screen]);

  // Push EEG data into game state ref
  useEffect(() => {
    if (G.current && eegData) {
      G.current.eegAI    = eegData.arousal_index   || 0.25;
      G.current.eegPMult = eegData.player_power_mult  || 1.0;
      G.current.eegOMult = eegData.monster_power_mult || 0.8;
      G.current.eegDrain = eegData.calm_drain_rate    || 4;
      G.current.focusScore = eegData.focus_score || 0.4;
      G.current.finisherReady = eegData.finisher_ready || false;
    }
    setFocusPercent(eegData?.focus_percent ?? 40);
    const ready = eegData?.finisher_ready || false;
    setFinisherReady(prev => {
      if (ready && !prev && G.current.D) sfx.powerUp();
      return ready;
    });
  }, [eegData]);

  function endGame(win, g) {
    cancelAnimationFrame(animRef.current);
    const el = Math.round((Date.now() - g.startMs) / 1000);
    if (win) sfx.victory(); else sfx.defeat();
    setOverData({
      win, D: g.D, elapsed: el, totalDmg: Math.round(g.totalDmg),
      comboMax: g.comboMax, finisherUsed: g.finisherUsed,
      pChar: g.pChar, oChar: g.oChar,
    });
    setScreen('over');
  }

  // ── Render ──────────────────────────────────────────────────────────────────
  const pPct = Math.max(0, (pHP / (G.current.D?.pHP || 100)) * 100);
  const oPct = Math.max(0, (oHP / (G.current.D?.oHP || 200)) * 100);
  const pChar = G.current.pChar || getCharacter(playerCharId);
  const oChar = G.current.oChar || getCharacter(oppCharId);

  return (
    <>
      <div className="canvas-wrapper">
        <canvas ref={canvasRef} />
      </div>

      {/* Ember particles */}
      {screen === 'playing' && emberParticles.map(p => (
        <div key={p.id} className="ember-particle"
          style={{ left: `${p.left}vw`, animationDuration: `${p.dur}s`, fontSize: `${p.size}px` }}>
          {p.emoji}
        </div>
      ))}

      <div className="hit-flash" style={{ background: flashColor, opacity: flashColor === 'transparent' ? 0 : 1 }} />

      {/* ── HUD ── */}
      {screen === 'playing' && (
        <div className="hud">
          <div className="bar-wrap player">
            <div className="bar-name" style={{ color: pChar.color, textShadow: `0 0 12px ${pChar.color}88` }}>
              {pChar.portrait} {pChar.name}
            </div>
            <div className="bar-outer">
              <div className="bar-inner player" style={{ width: `${pPct}%`, background: `linear-gradient(90deg, ${pChar.secondaryColor}, ${pChar.color})` }} />
              <span className="bar-val left">{Math.ceil(Math.max(0,pHP))}</span>
            </div>
            <div className="bar-sub">{calmStatus}</div>
          </div>

          <div className={`timer ${timeLeft < 20 ? 'urgent' : ''}`}>{fmtTime(timeLeft)}</div>

          <div className="diff-badge" style={{
            color: G.current.D?.color, border: `1px solid ${G.current.D?.color}44`,
            background: (G.current.D?.color || '#000') + '11'
          }}>
            {G.current.D?.name}
          </div>

          <div className="bar-wrap monster">
            <div className="bar-name" style={{ color: oChar.color, textShadow: `0 0 12px ${oChar.color}88` }}>
              {oChar.name} {oChar.portrait}
            </div>
            <div className="bar-outer">
              <div className="bar-inner monster" style={{ width: `${oPct}%`, background: `linear-gradient(90deg, ${oChar.secondaryColor}, ${oChar.color})`, float: 'right' }} />
              <span className="bar-val right">{Math.ceil(Math.max(0,oHP))}</span>
            </div>
            <div className="bar-sub">{oChar.title}</div>
          </div>

          <div className="soul-wrap">
            <div className="soul-label">⚡ FOCUS ENERGY ⚡</div>
            <div className="soul-outer">
              <div className="soul-inner" style={{ width: `${calm}%` }} />
            </div>
          </div>

          {/* Finisher indicator */}
          {finisherReady && !G.current.finisherUsed && (
            <div className="finisher-banner">
              ⭐ {pChar.finisherName} READY — Press <span className="ctrl-key">X</span> ⭐
            </div>
          )}
          {finisherText && (
            <div className="finisher-text">{finisherText}!</div>
          )}

          <EEGPanel eegData={eegData} />

          {comboText && <div className="combo-text">{comboText}</div>}

          <div className="controls-hint">
            {[['C','Attack'],['F','Panic'],['A D','Move'],['W','Jump'],['S','Block'],['X','Finisher']].map(([k,l])=>(
              <div key={k} className="ctrl-item"><span className="ctrl-key">{k}</span>{l}</div>
            ))}
          </div>
        </div>
      )}

      {/* ── MAIN MENU ── */}
      {screen === 'menu' && (
        <div className="screen-overlay">
          <div className="screen-bg" />
          <div className="screen-content">
            <h1 className="menu-title">NEURO VR<br/>FIERY ARENA</h1>
            <p className="menu-tagline">🔥 &nbsp; EEG BIOFEEDBACK FIGHTING GAME &nbsp; 🔥</p>

            <div className="diff-grid">
              {[1,2,3,4].map(d => (
                <div key={d} data-d={d}
                  className={`diff-btn${diff===d?' selected':''}`}
                  onClick={() => { setDiff(d); sfx.menuSelect(); }}>
                  {DIFFS[d].name}
                  <div className="d-sub">{
                    ['Easy · 3 min','Normal · 2 min','Hard · 90 sec','Legend · 1 min'][d-1]
                  }</div>
                </div>
              ))}
            </div>

            <div className="diff-info">{DIFF_INFO[diff]}</div>

            <div className="toggle-row">
              <div className="eeg-mode-toggle">
                <input type="checkbox" id="eegToggle" checked={eegEnabled}
                  onChange={e => setEegEnabled(e.target.checked)} />
                <label htmlFor="eegToggle">
                  <span className={`eeg-status-dot ${eegData?.connected ? 'connected' : ''}`} />
                  EEG Biofeedback {eegData?.connected ? '(Server ✓)' : '(Simulation)'}
                </label>
              </div>
              <div className="eeg-mode-toggle">
                <input type="checkbox" id="musicToggle" checked={musicOn}
                  onChange={e => setMusicOn(e.target.checked)} />
                <label htmlFor="musicToggle">🎵 Background Music</label>
              </div>
            </div>

            <button className="ghost-btn" onClick={() => { sfx.menuConfirm(); setSelectStep('player'); setScreen('select'); }}>
              ⚔ SELECT FIGHTERS ⚔
            </button>
          </div>
        </div>
      )}

      {/* ── CHARACTER SELECT ── */}
      {screen === 'select' && (
        <div className="screen-overlay">
          <div className="screen-bg" />
          <div className="screen-content">
            <h1 className="menu-title" style={{ fontSize: 'clamp(32px,6vw,64px)' }}>
              {selectStep === 'player' ? 'CHOOSE YOUR FIGHTER' : 'CHOOSE YOUR OPPONENT'}
            </h1>
            <p className="menu-tagline">
              {selectStep === 'player' ? 'Player 1' : 'CPU Opponent'}
            </p>

            <div className="char-grid">
              {CHAR_LIST.map(c => {
                const isSelected = selectStep === 'player' ? playerCharId === c.id : oppCharId === c.id;
                const isDisabled = selectStep === 'opponent' && c.id === playerCharId;
                return (
                  <div key={c.id}
                    className={`char-card ${isSelected ? 'selected' : ''} ${isDisabled ? 'disabled' : ''}`}
                    style={{ borderColor: c.color, boxShadow: isSelected ? `0 0 30px ${c.color}66` : 'none' }}
                    onClick={() => {
                      if (isDisabled) return;
                      sfx.menuSelect();
                      if (selectStep === 'player') setPlayerCharId(c.id);
                      else setOppCharId(c.id);
                    }}>
                    <div className="char-portrait" style={{ color: c.color, textShadow: `0 0 20px ${c.color}` }}>{c.portrait}</div>
                    <div className="char-name" style={{ color: c.color }}>{c.name}</div>
                    <div className="char-title">{c.title}</div>
                    <div className="char-desc">{c.description}</div>
                    <div className="char-stats">
                      <div className="stat-row"><span>POWER</span><div className="stat-bar"><div style={{ width: `${c.stats.power*10}%`, background: c.color }} /></div></div>
                      <div className="stat-row"><span>SPEED</span><div className="stat-bar"><div style={{ width: `${c.stats.speed*10}%`, background: c.color }} /></div></div>
                      <div className="stat-row"><span>DEFENSE</span><div className="stat-bar"><div style={{ width: `${c.stats.defense*10}%`, background: c.color }} /></div></div>
                    </div>
                    <div className="char-finisher">
                      <strong>{c.finisherName}</strong>
                      <div className="char-finisher-desc">{c.finisherDesc}</div>
                    </div>
                  </div>
                );
              })}
            </div>

            <div className="select-actions">
              {selectStep === 'opponent' && (
                <button className="ghost-btn secondary" onClick={() => { sfx.menuSelect(); setSelectStep('player'); }}>
                  ← BACK
                </button>
              )}
              <button className="ghost-btn" onClick={() => {
                sfx.menuConfirm();
                if (selectStep === 'player') {
                  setSelectStep('opponent');
                  if (oppCharId === playerCharId) {
                    const other = CHAR_LIST.find(c => c.id !== playerCharId);
                    setOppCharId(other.id);
                  }
                } else {
                  startGame(diff);
                }
              }}>
                {selectStep === 'player' ? 'NEXT →' : '⚡ FIGHT! ⚡'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── GAME OVER ── */}
      {screen === 'over' && overData && (
        <div className="screen-overlay">
          <div className="screen-bg" />
          <div className="screen-content">
            <h1 className={`over-title ${overData.win ? 'win' : 'lose'}`}>
              {overData.finisherUsed && overData.win ? 'FINISHER VICTORY!' : overData.win ? 'VICTORY!' : 'DEFEATED!'}
            </h1>
            <p className="over-sub">
              {overData.win
                ? `${overData.pChar.name} defeats ${overData.oChar.name}!`
                : `${overData.oChar.name} was too strong this time...`}
            </p>
            <div className="over-stats">
              Difficulty: {overData.D.name}<br/>
              Survived: {fmtTime(overData.elapsed)}<br/>
              Damage dealt: {overData.totalDmg}<br/>
              Best combo: {overData.comboMax}×<br/>
              Finisher used: {overData.finisherUsed ? 'YES 🌟' : 'No'}<br/>
              EEG mode: {eegData?.connected ? 'Live server' : 'Simulation'}
            </div>
            <button className="ghost-btn" style={{ marginTop: 22 }}
              onClick={() => { sfx.menuConfirm(); setScreen('menu'); }}>
              ⚔ RETURN TO MENU ⚔
            </button>
          </div>
        </div>
      )}
    </>
  );
}
