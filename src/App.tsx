import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ArrowUp, Check, Coins, Keyboard, Lock, LogOut, MousePointerClick, Pause, Play, RotateCcw, Settings, SlidersHorizontal, Users, Volume2, VolumeX, X } from 'lucide-react';

type GameState = 'TITLE_MENU' | 'PLAYING' | 'PAUSED' | 'GAME_OVER';
type AxisDir = 'NE' | 'NW';
type ControlMode = 'both' | 'keyboard' | 'pointer';
type DifficultyMode = 'easy' | 'medium' | 'hard';
type CharacterId = 'ember' | 'jade' | 'cobalt' | 'fox' | 'ninja' | 'aurora';

interface DifficultyConfig {
  label: string;
  hint: string;
  baseSpeed: number;
  maxSpeedGain: number;
  rampDivisor: number;
  minLenEarly: number;
  maxLenEarly: number;
  minLenLate: number;
  maxLenLate: number;
  hurdleChance: number;
  hurdleMinIndex: number;
  gemChance: number;
  edgeMargin: number;
}

const DIFFICULTY_ORDER: DifficultyMode[] = ['easy', 'medium', 'hard'];

const DIFFICULTY_CONFIGS: Record<DifficultyMode, DifficultyConfig> = {
  easy: {
    label: 'Easy',
    hint: 'Gentle pace · Longer straights · Fewer hurdles',
    baseSpeed: 3.1,
    maxSpeedGain: 3.4,
    rampDivisor: 170,
    minLenEarly: 3,
    maxLenEarly: 7,
    minLenLate: 3,
    maxLenLate: 6,
    hurdleChance: 0.28,
    hurdleMinIndex: 12,
    gemChance: 0.38,
    edgeMargin: 0.57,
  },
  medium: {
    label: 'Medium',
    hint: 'Balanced speed · Classic turns & hurdles',
    baseSpeed: 3.6,
    maxSpeedGain: 4.9,
    rampDivisor: 135,
    minLenEarly: 3,
    maxLenEarly: 6,
    minLenLate: 2,
    maxLenLate: 5,
    hurdleChance: 0.45,
    hurdleMinIndex: 8,
    gemChance: 0.34,
    edgeMargin: 0.54,
  },
  hard: {
    label: 'Hard',
    hint: 'Fast pace · Sharp turns · More hurdles',
    baseSpeed: 4.4,
    maxSpeedGain: 5.8,
    rampDivisor: 100,
    minLenEarly: 2,
    maxLenEarly: 5,
    minLenLate: 2,
    maxLenLate: 4,
    hurdleChance: 0.65,
    hurdleMinIndex: 5,
    gemChance: 0.3,
    edgeMargin: 0.52,
  },
};

interface CharacterDef {
  id: CharacterId;
  name: string;
  price: number; // 0 = free
  cloakColor: string;
  hoodColor: string;
  bootColor: string;
  eyeColor: string;
  trailColor: string;
  accentColor: string;
}

const CHARACTERS: CharacterDef[] = [
  {
    id: 'ember',
    name: 'Ember Walker',
    price: 0,
    cloakColor: '#F45D48',
    hoodColor: '#FAF7F0',
    bootColor: '#1E293B',
    eyeColor: '#0F172A',
    trailColor: 'rgba(244, 93, 72, 0.36)',
    accentColor: '#FBBF24',
  },
  {
    id: 'jade',
    name: 'Jade Ranger',
    price: 0,
    cloakColor: '#10B981',
    hoodColor: '#FEF3C7',
    bootColor: '#1E293B',
    eyeColor: '#0F172A',
    trailColor: 'rgba(16, 185, 129, 0.36)',
    accentColor: '#A7F3D0',
  },
  {
    id: 'cobalt',
    name: 'Cobalt Knight',
    price: 50,
    cloakColor: '#3B82F6',
    hoodColor: '#E2E8F0',
    bootColor: '#0F172A',
    eyeColor: '#1E293B',
    trailColor: 'rgba(59, 130, 246, 0.38)',
    accentColor: '#FBBF24',
  },
  {
    id: 'fox',
    name: 'Sunflare Fox',
    price: 120,
    cloakColor: '#F59E0B',
    hoodColor: '#FFFBEB',
    bootColor: '#451A03',
    eyeColor: '#1E293B',
    trailColor: 'rgba(245, 158, 11, 0.38)',
    accentColor: '#F97316',
  },
  {
    id: 'ninja',
    name: 'Shadow Ninja',
    price: 220,
    cloakColor: '#1E293B',
    hoodColor: '#334155',
    bootColor: '#090D16',
    eyeColor: '#FBBF24',
    trailColor: 'rgba(239, 68, 68, 0.38)',
    accentColor: '#EF4444',
  },
  {
    id: 'aurora',
    name: 'Aurora Crown',
    price: 350,
    cloakColor: '#8B5CF6',
    hoodColor: '#F5F3FF',
    bootColor: '#2E1065',
    eyeColor: '#1E1B4B',
    trailColor: 'rgba(139, 92, 246, 0.42)',
    accentColor: '#FBBF24',
  },
];

const FREE_CHAR_IDS: CharacterId[] = ['ember', 'jade'];

function getCharacterDef(id: CharacterId): CharacterDef {
  return CHARACTERS.find((c) => c.id === id) ?? CHARACTERS[0];
}

interface Tile {
  key: string;
  u: number;
  v: number;
  index: number;
  isCorner: boolean;
  cornerAxis?: AxisDir;
  sink: number; // 0 = solid, 0..1 = sinking behind player
}

interface Gem {
  id: number;
  u: number;
  v: number;
  phase: number;
  collected: boolean;
  collectAnim: number;
}

interface Hurdle {
  id: number;
  u: number;
  v: number;
  axis: AxisDir;
  cleared: boolean;
  hit: boolean;
}

interface Particle {
  u: number;
  v: number;
  z: number;
  vu: number;
  vv: number;
  vz: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
}

interface FloatingText {
  u: number;
  v: number;
  z: number;
  text: string;
  color: string;
  life: number;
  maxLife: number;
}

interface EngineState {
  mode: GameState;
  difficulty: DifficultyMode;
  player: {
    u: number;
    v: number;
    z: number;
    dir: AxisDir;
    walkPhase: number;
    squash: number;
    jumping: boolean;
    jumpVz: number;
    jumpBuffer: number;
    turnBuffer: number;
    falling: boolean;
    fallTime: number;
    fallVz: number;
    fallRot: number;
    fallSpin: number;
    trail: Array<{ u: number; v: number; z: number }>;
  };
  cam: {
    u: number;
    v: number;
    shake: number;
  };
  tiles: Map<string, Tile>;
  gems: Gem[];
  hurdles: Hurdle[];
  particles: Particle[];
  floaters: FloatingText[];
  gen: {
    headU: number;
    headV: number;
    dir: AxisDir;
    nextIndex: number;
    nextGemId: number;
    nextHurdleId: number;
  };
  stats: {
    score: number;
    gems: number;
    runCoins: number;
    hurdlesCleared: number;
    maxVisitedIndex: number;
    distance: number;
    gemStreak: number;
    lastGemTime: number;
    nextMilestone: number;
    speed: number;
    gameOverTime: number;
    failReason: 'edge' | 'hurdle';
  };
  hitstop: number;
  elapsed: number;
  bgStars: Array<{ x: number; y: number; r: number; speed: number; alpha: number }>;
}

const BEST_SCORE_KEY = 'zigzag_bridge_best_score_v1';
const BEST_GEMS_KEY = 'zigzag_bridge_best_gems_v1';
const MUTE_KEY = 'zigzag_bridge_muted_v1';
const CONTROL_MODE_KEY = 'zigzag_bridge_control_mode_v1';
const COINS_KEY = 'zigzag_bridge_coins_v1';
const UNLOCKED_CHARS_KEY = 'zigzag_bridge_unlocked_chars_v1';
const SELECTED_CHAR_KEY = 'zigzag_bridge_selected_char_v1';
const DIFFICULTY_KEY = 'zigzag_bridge_difficulty_v1';

function loadDifficulty(): DifficultyMode {
  try {
    const raw = localStorage.getItem(DIFFICULTY_KEY);
    if (raw === 'easy' || raw === 'medium' || raw === 'hard') {
      return raw;
    }
  } catch {
    // Ignore storage issues
  }
  return 'medium';
}

function loadControlMode(): ControlMode {
  try {
    const raw = localStorage.getItem(CONTROL_MODE_KEY);
    if (raw === 'both' || raw === 'keyboard' || raw === 'pointer') {
      return raw;
    }
  } catch {
    // Ignore storage issues
  }
  return 'both';
}

function loadUnlockedChars(): CharacterId[] {
  try {
    const raw = localStorage.getItem(UNLOCKED_CHARS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((id): id is CharacterId =>
          CHARACTERS.some((c) => c.id === id)
        );
        return Array.from(new Set([...FREE_CHAR_IDS, ...valid]));
      }
    }
  } catch {
    // Ignore storage issues
  }
  return [...FREE_CHAR_IDS];
}

function loadSelectedChar(unlocked: CharacterId[]): CharacterId {
  try {
    const raw = localStorage.getItem(SELECTED_CHAR_KEY) as CharacterId | null;
    if (raw && unlocked.includes(raw)) {
      return raw;
    }
  } catch {
    // Ignore storage issues
  }
  return 'ember';
}

function loadNumber(key: string, fallback = 0): number {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : fallback;
  } catch {
    return fallback;
  }
}

function saveValue(key: string, value: string | number): void {
  try {
    localStorage.setItem(key, String(value));
  } catch {
    // Ignore storage quota or private-mode restrictions
  }
}

class SoundEngine {
  private ctx: AudioContext | null = null;
  public muted = false;

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (typeof window === 'undefined') return null;
    if (!this.ctx) {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!AudioCtx) return null;
      this.ctx = new AudioCtx();
    }
    if (this.ctx.state === 'suspended') {
      void this.ctx.resume();
    }
    return this.ctx;
  }

  public unlock(): void {
    this.ensureContext();
  }

  public playTurn(dir: AxisDir): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    const baseFreq = dir === 'NE' ? 392.0 : 440.0; // G4 / A4 crisp woody alternate
    osc.frequency.setValueAtTime(baseFreq, now);
    osc.frequency.exponentialRampToValueAtTime(baseFreq * 1.18, now + 0.045);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.14, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.095);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.1);
  }

  public playGem(streak: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const pentatonic = [523.25, 587.33, 659.25, 783.99, 880.0, 1046.5];
    const root = pentatonic[Math.min(streak, pentatonic.length - 1)];

    [root, root * 1.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = i === 0 ? 'sine' : 'triangle';
      const t0 = now + i * 0.045;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(i === 0 ? 0.16 : 0.09, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.24);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.26);
    });
  }

  public playMilestone(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [587.33, 880.0].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      const t0 = now + i * 0.07;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.1, t0 + 0.015);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.36);
    });
  }

  public playStart(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [440, 659.25].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.055;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.11, t0 + 0.01);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.16);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.17);
    });
  }

  public playFall(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(290, now);
    osc.frequency.exponentialRampToValueAtTime(82, now + 0.36);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.17, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.4);
  }

  public playJump(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(250, now);
    osc.frequency.exponentialRampToValueAtTime(560, now + 0.13);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.15, now + 0.012);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.15);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.16);
  }

  public playHurdleClear(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'triangle';
    osc.frequency.setValueAtTime(660, now);
    osc.frequency.exponentialRampToValueAtTime(940, now + 0.08);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.11, now + 0.008);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.1);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.11);
  }

  public playHurdleHit(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(170, now);
    osc.frequency.exponentialRampToValueAtTime(54, now + 0.22);

    gain.gain.setValueAtTime(0.001, now);
    gain.gain.linearRampToValueAtTime(0.18, now + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.24);

    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + 0.25);
  }

  public playUnlock(): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    [523.25, 659.25, 783.99, 1046.5].forEach((freq, i) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t0 = now + i * 0.06;
      osc.frequency.setValueAtTime(freq, t0);
      gain.gain.setValueAtTime(0.001, t0);
      gain.gain.linearRampToValueAtTime(0.14, t0 + 0.012);
      gain.gain.exponentialRampToValueAtTime(0.001, t0 + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t0);
      osc.stop(t0 + 0.24);
    });
  }
}

function tileKey(u: number, v: number): string {
  return `${u},${v}`;
}

function createInitialEngine(
  mode: GameState,
  difficulty: DifficultyMode = 'medium'
): EngineState {
  const diffConfig = DIFFICULTY_CONFIGS[difficulty];
  const stars = Array.from({ length: 42 }, () => ({
    x: Math.random(),
    y: Math.random() * 0.65,
    r: 0.7 + Math.random() * 1.4,
    speed: 0.004 + Math.random() * 0.012,
    alpha: 0.18 + Math.random() * 0.55,
  }));

  const engine: EngineState = {
    mode,
    difficulty,
    player: {
      u: 0,
      v: 0,
      z: 0,
      dir: 'NE',
      walkPhase: 0,
      squash: 1,
      jumping: false,
      jumpVz: 0,
      jumpBuffer: 0,
      turnBuffer: 0,
      falling: false,
      fallTime: 0,
      fallVz: 0,
      fallRot: 0,
      fallSpin: 0,
      trail: [],
    },
    cam: {
      u: 1.5,
      v: 1.5,
      shake: 0,
    },
    tiles: new Map(),
    gems: [],
    hurdles: [],
    particles: [],
    floaters: [],
    gen: {
      headU: 1,
      headV: 0,
      dir: 'NE',
      nextIndex: 1,
      nextGemId: 1,
      nextHurdleId: 1,
    },
    stats: {
      score: 0,
      gems: 0,
      runCoins: 0,
      hurdlesCleared: 0,
      maxVisitedIndex: 0,
      distance: 0,
      gemStreak: 0,
      lastGemTime: -10,
      nextMilestone: 25,
      speed: diffConfig.baseSpeed,
      gameOverTime: 0,
      failReason: 'edge',
    },
    hitstop: 0,
    elapsed: 0,
    bgStars: stars,
  };

  // Starting 3x3 stone terrace
  for (let u = -1; u <= 1; u++) {
    for (let v = -1; v <= 1; v++) {
      engine.tiles.set(tileKey(u, v), {
        key: tileKey(u, v),
        u,
        v,
        index: 0,
        isCorner: false,
        sink: 0,
      });
    }
  }

  // Initial straight runway from (1, 0) along NE (+u)
  const openingRun = 4;
  for (let i = 1; i <= openingRun; i++) {
    const u = 1 + i;
    const v = 0;
    const isCorner = i === openingRun;
    engine.tiles.set(tileKey(u, v), {
      key: tileKey(u, v),
      u,
      v,
      index: engine.gen.nextIndex++,
      isCorner,
      cornerAxis: isCorner ? 'NW' : undefined,
      sink: 0,
    });
    engine.gen.headU = u;
    engine.gen.headV = v;
  }
  engine.gen.dir = 'NW';

  extendBridgeTo(engine, 36);
  return engine;
}

function extendBridgeTo(engine: EngineState, targetAheadSum: number): void {
  const cfg = DIFFICULTY_CONFIGS[engine.difficulty];
  while (engine.gen.headU + engine.gen.headV < targetAheadSum) {
    const currentSum = engine.gen.headU + engine.gen.headV;
    const minLen = currentSum < 30 ? cfg.minLenEarly : cfg.minLenLate;
    const maxLen = currentSum < 30 ? cfg.maxLenEarly : cfg.maxLenLate;
    const segLen = minLen + Math.floor(Math.random() * (maxLen - minLen + 1));

    const segAxis = engine.gen.dir;
    const nextAxis: AxisDir = segAxis === 'NE' ? 'NW' : 'NE';

    // Spawn hurdles on eligible straight segments (len >= 4, away from corners)
    const canSpawnHurdle = engine.gen.nextIndex > cfg.hurdleMinIndex && segLen >= 4;
    const spawnHurdle = canSpawnHurdle && Math.random() < cfg.hurdleChance;
    const hurdleStep = spawnHurdle
      ? 2 + Math.floor(Math.random() * (segLen - 3))
      : -1;

    // Decide whether to spawn a gem along this segment (avoid colliding with hurdle tile)
    const spawnGem = Math.random() < cfg.gemChance;
    let gemStep = spawnGem
      ? Math.max(1, Math.min(segLen, 1 + Math.floor(Math.random() * segLen)))
      : -1;
    if (gemStep === hurdleStep) {
      gemStep = hurdleStep + 1 <= segLen ? hurdleStep + 1 : -1;
    }

    for (let step = 1; step <= segLen; step++) {
      if (segAxis === 'NE') {
        engine.gen.headU += 1;
      } else {
        engine.gen.headV += 1;
      }

      const u = engine.gen.headU;
      const v = engine.gen.headV;
      const isCorner = step === segLen;
      const k = tileKey(u, v);

      engine.tiles.set(k, {
        key: k,
        u,
        v,
        index: engine.gen.nextIndex++,
        isCorner,
        cornerAxis: isCorner ? nextAxis : undefined,
        sink: 0,
      });

      if (step === hurdleStep) {
        engine.hurdles.push({
          id: engine.gen.nextHurdleId++,
          u,
          v,
          axis: segAxis,
          cleared: false,
          hit: false,
        });
      }

      if (step === gemStep) {
        engine.gems.push({
          id: engine.gen.nextGemId++,
          u,
          v,
          phase: Math.random() * Math.PI * 2,
          collected: false,
          collectAnim: 0,
        });
      }
    }

    engine.gen.dir = nextAxis;
  }
}

function hasHurdleAhead(engine: EngineState, maxDist = 2.8): Hurdle | null {
  const { u, v, dir } = engine.player;
  for (const h of engine.hurdles) {
    if (h.cleared || h.hit || h.axis !== dir) continue;
    if (dir === 'NE') {
      const du = h.u - u;
      if (du > -0.15 && du <= maxDist && Math.abs(h.v - v) < 0.6) {
        return h;
      }
    } else {
      const dv = h.v - v;
      if (dv > -0.15 && dv <= maxDist && Math.abs(h.u - u) < 0.6) {
        return h;
      }
    }
  }
  return null;
}

function hasCornerAhead(engine: EngineState, maxDist = 0.95): boolean {
  const { u, v, dir } = engine.player;
  const altDir: AxisDir = dir === 'NE' ? 'NW' : 'NE';
  const stepCount = 4;
  for (let i = 1; i <= stepCount; i++) {
    const d = (maxDist * i) / stepCount;
    const probeU = u + (dir === 'NE' ? d : 0);
    const probeV = v + (dir === 'NW' ? d : 0);
    const turnU = probeU + (altDir === 'NE' ? 0.65 : 0);
    const turnV = probeV + (altDir === 'NW' ? 0.65 : 0);
    if (isPointOnBridge(engine.tiles, turnU, turnV, 0.54)) {
      return true;
    }
  }
  return false;
}

function isPointOnBridge(
  tiles: Map<string, Tile>,
  u: number,
  v: number,
  margin = 0.54
): Tile | null {
  const ru = Math.round(u);
  const rv = Math.round(v);
  let bestTile: Tile | null = null;
  let bestDist = Infinity;

  for (let du = -1; du <= 1; du++) {
    for (let dv = -1; dv <= 1; dv++) {
      const t = tiles.get(tileKey(ru + du, rv + dv));
      if (t && t.sink < 0.35) {
        if (Math.abs(u - t.u) <= margin && Math.abs(v - t.v) <= margin) {
          const dist = Math.hypot(u - t.u, v - t.v);
          if (dist < bestDist) {
            bestDist = dist;
            bestTile = t;
          }
        }
      }
    }
  }
  return bestTile;
}

function spawnBurst(
  engine: EngineState,
  u: number,
  v: number,
  z: number,
  count: number,
  color: string,
  spread = 1.6,
  upSpeed = 2.4
): void {
  for (let i = 0; i < count; i++) {
    const angle = Math.random() * Math.PI * 2;
    const mag = (0.3 + Math.random() * 0.7) * spread;
    engine.particles.push({
      u,
      v,
      z,
      vu: Math.cos(angle) * mag,
      vv: Math.sin(angle) * mag,
      vz: upSpeed * (0.5 + Math.random() * 0.8),
      life: 0,
      maxLife: 0.32 + Math.random() * 0.25,
      size: 2.2 + Math.random() * 2.5,
      color,
    });
  }
}

function CharacterAvatar({ char }: { char: CharacterDef }) {
  return (
    <svg width="46" height="52" viewBox="0 0 46 52" fill="none" aria-hidden="true">
      {/* Boots */}
      <rect x="14" y="40" width="7" height="7" rx="2.5" fill={char.bootColor} />
      <rect x="25" y="40" width="7" height="7" rx="2.5" fill={char.bootColor} />
      {/* Cloak */}
      <path d="M10 41L15 23H31L36 41H10Z" fill={char.cloakColor} />
      <path d="M23 23H31L36 41H23V23Z" fill="rgba(15,23,42,0.18)" />
      {/* Head / Hood */}
      <circle cx="23" cy="17" r="9.5" fill={char.hoodColor} />
      {/* Accessories */}
      {char.id === 'jade' && (
        <path d="M14 14C17 11.5 29 11.5 32 14" stroke={char.accentColor} strokeWidth="2.5" strokeLinecap="round" />
      )}
      {char.id === 'cobalt' && (
        <path d="M20 7.5L23 2.5L26 7.5Z" fill={char.accentColor} />
      )}
      {char.id === 'fox' && (
        <>
          <path d="M14.5 11.5L13 4.5L20 8.5Z" fill={char.cloakColor} />
          <path d="M31.5 11.5L33 4.5L26 8.5Z" fill={char.cloakColor} />
        </>
      )}
      {char.id === 'ninja' && (
        <>
          <rect x="13.5" y="12.5" width="19" height="3.2" rx="1" fill={char.accentColor} />
          <path d="M14 14L8 17.5" stroke={char.accentColor} strokeWidth="2.4" strokeLinecap="round" />
        </>
      )}
      {char.id === 'aurora' && (
        <path d="M16 9.5L17.5 3.5L21.5 7L23 2.5L24.5 7L28.5 3.5L30 9.5Z" fill={char.accentColor} />
      )}
      {/* Eyes */}
      <circle cx="20.5" cy="17" r="1.5" fill={char.eyeColor} />
      <circle cx="26" cy="17" r="1.5" fill={char.eyeColor} />
    </svg>
  );
}

export default function App() {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const [difficulty, setDifficulty] = useState<DifficultyMode>(() => loadDifficulty());
  const difficultyRef = useRef<DifficultyMode>(difficulty);
  difficultyRef.current = difficulty;

  const soundRef = useRef<SoundEngine>(new SoundEngine());
  const engineRef = useRef<EngineState>(createInitialEngine('TITLE_MENU', difficulty));

  const [gameState, setGameState] = useState<GameState>('TITLE_MENU');
  const [score, setScore] = useState<number>(0);
  const [gems, setGems] = useState<number>(0);
  const [runCoins, setRunCoins] = useState<number>(0);
  const [coins, setCoins] = useState<number>(() => loadNumber(COINS_KEY, 0));
  const [unlockedChars, setUnlockedChars] = useState<CharacterId[]>(() => loadUnlockedChars());
  const [selectedCharId, setSelectedCharId] = useState<CharacterId>(() =>
    loadSelectedChar(loadUnlockedChars())
  );
  const [shopOpen, setShopOpen] = useState<boolean>(false);
  const [shopNotice, setShopNotice] = useState<string>('');
  const [speedMult, setSpeedMult] = useState<string>('1.0');
  const [bestScore, setBestScore] = useState<number>(() => loadNumber(BEST_SCORE_KEY, 0));
  const [bestGems, setBestGems] = useState<number>(() => loadNumber(BEST_GEMS_KEY, 0));
  const [isNewBest, setIsNewBest] = useState<boolean>(false);
  const [failReason, setFailReason] = useState<'edge' | 'hurdle'>('edge');
  const [hurdlesCleared, setHurdlesCleared] = useState<number>(0);
  const [muted, setMuted] = useState<boolean>(() => loadNumber(MUTE_KEY, 0) === 1);
  const [controlMode, setControlMode] = useState<ControlMode>(() => loadControlMode());
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);

  const bestScoreRef = useRef<number>(bestScore);
  const bestGemsRef = useRef<number>(bestGems);
  const coinsRef = useRef<number>(coins);
  const selectedCharRef = useRef<CharacterId>(selectedCharId);
  const controlModeRef = useRef<ControlMode>(controlMode);
  const settingsOpenRef = useRef<boolean>(settingsOpen);
  const shopOpenRef = useRef<boolean>(shopOpen);
  const lastPointerTapRef = useRef<{ time: number; deferred: boolean }>({
    time: 0,
    deferred: false,
  });
  bestScoreRef.current = bestScore;
  bestGemsRef.current = bestGems;
  coinsRef.current = coins;
  selectedCharRef.current = selectedCharId;
  controlModeRef.current = controlMode;
  settingsOpenRef.current = settingsOpen;
  shopOpenRef.current = shopOpen;

  useEffect(() => {
    soundRef.current.muted = muted;
    saveValue(MUTE_KEY, muted ? 1 : 0);
  }, [muted]);

  useEffect(() => {
    saveValue(CONTROL_MODE_KEY, controlMode);
  }, [controlMode]);

  useEffect(() => {
    saveValue(DIFFICULTY_KEY, difficulty);
  }, [difficulty]);

  useEffect(() => {
    saveValue(COINS_KEY, coins);
  }, [coins]);

  useEffect(() => {
    saveValue(UNLOCKED_CHARS_KEY, JSON.stringify(unlockedChars));
  }, [unlockedChars]);

  useEffect(() => {
    saveValue(SELECTED_CHAR_KEY, selectedCharId);
  }, [selectedCharId]);

  const handleDifficultyChange = useCallback((next: DifficultyMode) => {
    difficultyRef.current = next;
    setDifficulty(next);
    if (engineRef.current.mode === 'TITLE_MENU') {
      engineRef.current = createInitialEngine('TITLE_MENU', next);
    }
  }, []);

  const awardCoins = useCallback((amount: number) => {
    if (amount <= 0) return;
    coinsRef.current += amount;
    setCoins(coinsRef.current);
  }, []);

  const handleSelectOrBuyCharacter = useCallback(
    (char: CharacterDef) => {
      soundRef.current.unlock();
      if (unlockedChars.includes(char.id)) {
        setSelectedCharId(char.id);
        setShopNotice('');
        soundRef.current.playTurn('NE');
        return;
      }

      if (coinsRef.current >= char.price) {
        const remaining = coinsRef.current - char.price;
        coinsRef.current = remaining;
        setCoins(remaining);
        setUnlockedChars((prev) => (prev.includes(char.id) ? prev : [...prev, char.id]));
        setSelectedCharId(char.id);
        setShopNotice(`${char.name} unlocked`);
        soundRef.current.playUnlock();
      } else {
        const needed = char.price - coinsRef.current;
        setShopNotice(`Need ${needed} more ${needed === 1 ? 'coin' : 'coins'}`);
      }
    },
    [unlockedChars]
  );

  const startNewRun = useCallback(() => {
    soundRef.current.unlock();
    soundRef.current.playStart();
    const fresh = createInitialEngine('PLAYING', difficultyRef.current);
    engineRef.current = fresh;
    lastPointerTapRef.current = { time: 0, deferred: false };
    setScore(0);
    setGems(0);
    setRunCoins(0);
    setHurdlesCleared(0);
    setFailReason('edge');
    setSpeedMult('1.0');
    setIsNewBest(false);
    setSettingsOpen(false);
    setShopOpen(false);
    setGameState('PLAYING');
  }, []);

  const applyTurn = useCallback((targetDir: AxisDir) => {
    const engine = engineRef.current;
    if (engine.mode !== 'PLAYING' || engine.player.falling) return;
    if (engine.player.dir === targetDir) return;

    soundRef.current.unlock();
    engine.player.dir = targetDir;
    engine.player.turnBuffer = 0;
    engine.player.squash = 1.32;
    soundRef.current.playTurn(targetDir);
    spawnBurst(
      engine,
      engine.player.u,
      engine.player.v,
      Math.max(0.04, engine.player.z),
      6,
      'rgba(244, 241, 234, 0.85)',
      1.2,
      1.6
    );
  }, []);

  const toggleDirection = useCallback(() => {
    const engine = engineRef.current;
    if (engine.mode !== 'PLAYING' || engine.player.falling) return;
    applyTurn(engine.player.dir === 'NE' ? 'NW' : 'NE');
  }, [applyTurn]);

  const triggerJump = useCallback(() => {
    const engine = engineRef.current;
    if (engine.mode !== 'PLAYING' || engine.player.falling) return;

    soundRef.current.unlock();
    if (!engine.player.jumping) {
      engine.player.jumping = true;
      engine.player.jumpVz = 7.5;
      engine.player.jumpBuffer = 0;
      engine.player.squash = 0.82;
      soundRef.current.playJump();
      spawnBurst(
        engine,
        engine.player.u,
        engine.player.v,
        0.04,
        7,
        'rgba(250, 247, 240, 0.8)',
        1.3,
        1.8
      );
    } else {
      engine.player.jumpBuffer = 0.14;
    }
  }, []);

  const togglePause = useCallback(() => {
    const engine = engineRef.current;
    if (engine.mode === 'PLAYING' && !engine.player.falling) {
      engine.mode = 'PAUSED';
      setGameState('PAUSED');
    } else if (engine.mode === 'PAUSED') {
      setSettingsOpen(false);
      engine.mode = 'PLAYING';
      setGameState('PLAYING');
    }
  }, []);

  const openSettings = useCallback(() => {
    const engine = engineRef.current;
    if (engine.mode === 'PLAYING' && !engine.player.falling) {
      engine.mode = 'PAUSED';
      setGameState('PAUSED');
    }
    setSettingsOpen(true);
  }, []);

  const toggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      soundRef.current.muted = next;
      if (!next) {
        soundRef.current.unlock();
      }
      return next;
    });
  }, []);

  const exitToTitle = useCallback(() => {
    const current = engineRef.current;
    if (current.stats.score > bestScoreRef.current) {
      bestScoreRef.current = current.stats.score;
      setBestScore(current.stats.score);
      saveValue(BEST_SCORE_KEY, current.stats.score);
    }
    if (current.stats.gems > bestGemsRef.current) {
      bestGemsRef.current = current.stats.gems;
      setBestGems(current.stats.gems);
      saveValue(BEST_GEMS_KEY, current.stats.gems);
    }
    engineRef.current = createInitialEngine('TITLE_MENU', difficultyRef.current);
    setScore(0);
    setGems(0);
    setHurdlesCleared(0);
    setSpeedMult('1.0');
    setIsNewBest(false);
    setGameState('TITLE_MENU');
  }, []);

  // Auto-pause if window loses visibility mid-run
  useEffect(() => {
    const onVisibility = () => {
      const engine = engineRef.current;
      if (document.hidden && engine.mode === 'PLAYING' && !engine.player.falling) {
        engine.mode = 'PAUSED';
        setGameState('PAUSED');
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    return () => document.removeEventListener('visibilitychange', onVisibility);
  }, []);

  // Prevent mobile page scrolling, rubber-band bounce, and pinch/double-tap zoom
  useEffect(() => {
    const preventGesture = (e: Event) => {
      e.preventDefault();
    };
    const preventTouchMove = (e: TouchEvent) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('.modal-scroll')) return;
      e.preventDefault();
    };
    const preventDblClick = (e: MouseEvent) => {
      e.preventDefault();
    };

    document.addEventListener('gesturestart', preventGesture, { passive: false });
    document.addEventListener('gesturechange', preventGesture, { passive: false });
    document.addEventListener('gestureend', preventGesture, { passive: false });
    document.addEventListener('touchmove', preventTouchMove, { passive: false });
    document.addEventListener('dblclick', preventDblClick, { passive: false });

    return () => {
      document.removeEventListener('gesturestart', preventGesture);
      document.removeEventListener('gesturechange', preventGesture);
      document.removeEventListener('gestureend', preventGesture);
      document.removeEventListener('touchmove', preventTouchMove);
      document.removeEventListener('dblclick', preventDblClick);
    };
  }, []);

  // Keyboard support
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const engine = engineRef.current;

      if (settingsOpenRef.current || shopOpenRef.current) {
        if (e.code === 'Escape') {
          e.preventDefault();
          setSettingsOpen(false);
          setShopOpen(false);
        }
        return;
      }

      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (engine.mode === 'PLAYING' || engine.mode === 'PAUSED') {
          e.preventDefault();
          togglePause();
        }
        return;
      }

      if (e.code === 'KeyM') {
        e.preventDefault();
        toggleMute();
        return;
      }

      const mode = controlModeRef.current;
      const keyboardAllowed = mode === 'both' || mode === 'keyboard';

      if (e.code === 'ArrowLeft' || e.code === 'KeyA') {
        e.preventDefault();
        if (engine.mode === 'PLAYING' && keyboardAllowed) {
          applyTurn('NW');
        }
        return;
      }

      if (e.code === 'ArrowRight' || e.code === 'KeyD') {
        e.preventDefault();
        if (engine.mode === 'PLAYING' && keyboardAllowed) {
          applyTurn('NE');
        }
        return;
      }

      if (e.code === 'ArrowUp' || e.code === 'KeyW') {
        e.preventDefault();
        if (engine.mode === 'PLAYING' && keyboardAllowed) {
          triggerJump();
        }
        return;
      }

      if (e.code === 'Space' || e.code === 'Enter') {
        e.preventDefault();
        if (engine.mode === 'TITLE_MENU') {
          startNewRun();
        } else if (engine.mode === 'PLAYING' && keyboardAllowed) {
          toggleDirection();
        } else if (engine.mode === 'PAUSED') {
          togglePause();
        } else if (engine.mode === 'GAME_OVER') {
          if (performance.now() - engine.stats.gameOverTime > 360) {
            startNewRun();
          }
        }
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [applyTurn, startNewRun, toggleDirection, toggleMute, togglePause, triggerJump]);

  // Main 60fps simulation + canvas renderer
  useEffect(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d', { alpha: false });
    if (!ctx) return;

    let width = container.clientWidth;
    let height = container.clientHeight;
    let dpr = Math.min(window.devicePixelRatio || 1, 2);

    const resize = () => {
      width = container.clientWidth;
      height = container.clientHeight;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
    };

    resize();
    const ro = new ResizeObserver(resize);
    ro.observe(container);
    window.addEventListener('orientationchange', resize);
    window.visualViewport?.addEventListener('resize', resize);

    let rafId = 0;
    let lastTime = performance.now();
    let lastSpeedLabel = '1.0';

    const finishRun = (engine: EngineState) => {
      engine.mode = 'GAME_OVER';
      engine.stats.gameOverTime = performance.now();

      const finalScore = engine.stats.score;
      const finalGems = engine.stats.gems;
      let beatBest = false;

      if (finalScore > bestScoreRef.current) {
        beatBest = true;
        bestScoreRef.current = finalScore;
        setBestScore(finalScore);
        saveValue(BEST_SCORE_KEY, finalScore);
      }
      if (finalGems > bestGemsRef.current) {
        bestGemsRef.current = finalGems;
        setBestGems(finalGems);
        saveValue(BEST_GEMS_KEY, finalGems);
      }

      setIsNewBest(beatBest && finalScore > 0);
      setFailReason(engine.stats.failReason);
      setHurdlesCleared(engine.stats.hurdlesCleared);
      setGameState('GAME_OVER');
    };

    const stepSimulation = (engine: EngineState, dt: number) => {
      engine.elapsed += dt;

      if (engine.mode === 'PAUSED') return;

      if (engine.hitstop > 0) {
        engine.hitstop = Math.max(0, engine.hitstop - dt);
        engine.cam.shake = Math.max(0, engine.cam.shake - dt * 18);
        return;
      }

      const isDemo = engine.mode === 'TITLE_MENU';

      // Decay camera shake and player squash
      engine.cam.shake = Math.max(0, engine.cam.shake - dt * 24);
      engine.player.squash += (1 - engine.player.squash) * Math.min(1, dt * 15);

      if (!engine.player.falling && (engine.mode === 'PLAYING' || isDemo)) {
        const diffCfg = DIFFICULTY_CONFIGS[engine.difficulty];
        // Compute current speed ramp from active difficulty
        const speed = isDemo
          ? Math.max(2.9, diffCfg.baseSpeed * 0.92)
          : diffCfg.baseSpeed +
            diffCfg.maxSpeedGain * (1 - Math.exp(-engine.stats.distance / diffCfg.rampDivisor));
        engine.stats.speed = speed;

        if (!isDemo) {
          const multStr = (speed / diffCfg.baseSpeed).toFixed(1);
          if (multStr !== lastSpeedLabel) {
            lastSpeedLabel = multStr;
            setSpeedMult(multStr);
          }
        }

        // Autopilot lookahead in TITLE_MENU demo (turns + hurdle jumps)
        if (isDemo) {
          const lookAhead = 0.28;
          const probeU = engine.player.u + (engine.player.dir === 'NE' ? lookAhead : 0);
          const probeV = engine.player.v + (engine.player.dir === 'NW' ? lookAhead : 0);
          if (!isPointOnBridge(engine.tiles, probeU, probeV)) {
            const altDir: AxisDir = engine.player.dir === 'NE' ? 'NW' : 'NE';
            const altU = engine.player.u + (altDir === 'NE' ? 0.5 : 0);
            const altV = engine.player.v + (altDir === 'NW' ? 0.5 : 0);
            if (isPointOnBridge(engine.tiles, altU, altV)) {
              engine.player.dir = altDir;
              engine.player.squash = 1.24;
              spawnBurst(engine, engine.player.u, engine.player.v, 0.04, 4, 'rgba(244,241,234,0.7)', 1.0, 1.3);
            }
          }
          if (!engine.player.jumping && hasHurdleAhead(engine, 0.72)) {
            engine.player.jumping = true;
            engine.player.jumpVz = 7.5;
            engine.player.squash = 0.85;
          }
        }

        // Jump & buffered corner-turn countdowns
        if (engine.player.jumpBuffer > 0) {
          engine.player.jumpBuffer = Math.max(0, engine.player.jumpBuffer - dt);
        }
        if (engine.player.turnBuffer > 0) {
          engine.player.turnBuffer = Math.max(0, engine.player.turnBuffer - dt);
          if (!isDemo) {
            const altDir: AxisDir = engine.player.dir === 'NE' ? 'NW' : 'NE';
            const turnU = engine.player.u + (altDir === 'NE' ? 0.55 : 0);
            const turnV = engine.player.v + (altDir === 'NW' ? 0.55 : 0);
            if (isPointOnBridge(engine.tiles, turnU, turnV, diffCfg.edgeMargin)) {
              engine.player.dir = altDir;
              engine.player.turnBuffer = 0;
              engine.player.squash = 1.32;
              soundRef.current.playTurn(altDir);
              spawnBurst(
                engine,
                engine.player.u,
                engine.player.v,
                Math.max(0.04, engine.player.z),
                6,
                'rgba(244, 241, 234, 0.85)',
                1.2,
                1.6
              );
            }
          }
        }

        // Advance along active axis
        const step = speed * dt;
        if (engine.player.dir === 'NE') {
          engine.player.u += step;
        } else {
          engine.player.v += step;
        }
        engine.stats.distance += step;
        if (!engine.player.jumping) {
          engine.player.walkPhase += step * 5.2;
        }

        // Vertical jump arc
        if (engine.player.jumping) {
          engine.player.jumpVz -= 37.5 * dt;
          engine.player.z += engine.player.jumpVz * dt;
          if (engine.player.z <= 0) {
            engine.player.z = 0;
            engine.player.jumping = false;
            engine.player.jumpVz = 0;
            engine.player.squash = 1.2;
            if (engine.player.jumpBuffer > 0) {
              engine.player.jumping = true;
              engine.player.jumpVz = 7.5;
              engine.player.jumpBuffer = 0;
              engine.player.squash = 0.82;
              if (!isDemo) soundRef.current.playJump();
            }
          }
        }

        // Trail record
        engine.player.trail.push({
          u: engine.player.u,
          v: engine.player.v,
          z: engine.player.z + 0.14 + (engine.player.jumping ? 0 : Math.abs(Math.sin(engine.player.walkPhase)) * 0.06),
        });
        if (engine.player.trail.length > 14) {
          engine.player.trail.shift();
        }

        // Check hurdle collisions / clears
        for (const hurdle of engine.hurdles) {
          if (hurdle.cleared || hurdle.hit) continue;
          const onHurdle =
            hurdle.axis === 'NE'
              ? Math.abs(engine.player.u - hurdle.u) < 0.22 && Math.abs(engine.player.v - hurdle.v) < 0.54
              : Math.abs(engine.player.v - hurdle.v) < 0.22 && Math.abs(engine.player.u - hurdle.u) < 0.54;

          if (onHurdle) {
            if (engine.player.z >= 0.26) {
              hurdle.cleared = true;
              if (!isDemo) {
                engine.stats.hurdlesCleared += 1;
                engine.stats.score += 3;
                engine.stats.runCoins += 3;
                setScore(engine.stats.score);
                setRunCoins(engine.stats.runCoins);
                setHurdlesCleared(engine.stats.hurdlesCleared);
                awardCoins(3);
                soundRef.current.playHurdleClear();
                engine.floaters.push({
                  u: hurdle.u,
                  v: hurdle.v,
                  z: 0.65,
                  text: '+3',
                  color: '#34D399',
                  life: 0,
                  maxLife: 0.6,
                });
                spawnBurst(engine, hurdle.u, hurdle.v, 0.32, 8, '#34D399', 1.8, 2.2);
              }
            } else if (!isDemo) {
              hurdle.hit = true;
              engine.stats.failReason = 'hurdle';
              engine.player.falling = true;
              engine.player.fallTime = 0;
              engine.player.fallVz = 2.6;
              engine.player.fallSpin = engine.player.dir === 'NE' ? 7.5 : -7.5;
              engine.hitstop = 0.055;
              engine.cam.shake = 13;
              soundRef.current.playHurdleHit();
              spawnBurst(engine, hurdle.u, hurdle.v, 0.26, 16, '#F45D48', 2.8, 3.6);
              break;
            }
          }
        }

        // Check tile footing when grounded
        if (!engine.player.falling && !engine.player.jumping) {
          const standingTile = isPointOnBridge(
            engine.tiles,
            engine.player.u,
            engine.player.v,
            DIFFICULTY_CONFIGS[engine.difficulty].edgeMargin
          );
          if (!standingTile) {
            if (!isDemo) {
              engine.stats.failReason = 'edge';
              engine.player.falling = true;
              engine.player.fallTime = 0;
              engine.player.fallVz = 1.4;
              engine.player.fallSpin = engine.player.dir === 'NE' ? 6.5 : -6.5;
              engine.hitstop = 0.045;
              engine.cam.shake = 10;
              soundRef.current.playFall();
              spawnBurst(engine, engine.player.u, engine.player.v, 0.05, 12, '#F45D48', 2.2, 3.0);
            }
          } else if (!isDemo) {
            // Score +1 per newly reached bridge tile
            if (standingTile.index > engine.stats.maxVisitedIndex) {
              const delta = standingTile.index - engine.stats.maxVisitedIndex;
              engine.stats.maxVisitedIndex = standingTile.index;
              engine.stats.score += delta;
              setScore(engine.stats.score);

              if (engine.stats.score >= engine.stats.nextMilestone) {
                engine.stats.nextMilestone += 25;
                engine.stats.runCoins += 5;
                setRunCoins(engine.stats.runCoins);
                awardCoins(5);
                soundRef.current.playMilestone();
                engine.floaters.push({
                  u: engine.player.u,
                  v: engine.player.v,
                  z: 0.75,
                  text: '+5 Coins',
                  color: '#FBBF24',
                  life: 0,
                  maxLife: 0.85,
                });
              }
            }
          }
        }

        // Check gem pickups
        for (const gem of engine.gems) {
          if (gem.collected) {
            gem.collectAnim = Math.min(1, gem.collectAnim + dt * 4);
            continue;
          }
          const dist = Math.hypot(engine.player.u - gem.u, engine.player.v - gem.v);
          if (dist < 0.65 && engine.player.z < 1.1) {
            gem.collected = true;
            if (!isDemo) {
              const withinStreak = engine.elapsed - engine.stats.lastGemTime < 3.5;
              engine.stats.gemStreak = withinStreak ? engine.stats.gemStreak + 1 : 0;
              engine.stats.lastGemTime = engine.elapsed;

              engine.stats.gems += 1;
              engine.stats.score += 5;
              engine.stats.runCoins += 5;
              setGems(engine.stats.gems);
              setScore(engine.stats.score);
              setRunCoins(engine.stats.runCoins);
              awardCoins(5);

              soundRef.current.playGem(engine.stats.gemStreak);
              engine.floaters.push({
                u: gem.u,
                v: gem.v,
                z: 0.55,
                text: '+5',
                color: '#FBBF24',
                life: 0,
                maxLife: 0.62,
              });
            }
            spawnBurst(engine, gem.u, gem.v, 0.28, 12, '#FBBF24', 2.4, 3.4);
          }
        }

        // Extend bridge ahead & sink passed tiles behind
        const playerSum = engine.player.u + engine.player.v;
        extendBridgeTo(engine, playerSum + 24);

        for (const [key, tile] of engine.tiles) {
          const tileSum = tile.u + tile.v;
          if (tileSum < playerSum - 3.6 && tile.sink === 0) {
            tile.sink = 0.001;
          }
          if (tile.sink > 0) {
            tile.sink += dt * 1.45;
            if (tile.sink >= 1) {
              engine.tiles.delete(key);
            }
          }
        }

        // Prune behind gems & hurdles
        if (engine.gems.length > 40) {
          engine.gems = engine.gems.filter(
            (g) => !g.collected && g.u + g.v > playerSum - 6
          );
        }
        if (engine.hurdles.length > 30) {
          engine.hurdles = engine.hurdles.filter((h) => h.u + h.v > playerSum - 6);
        }
      } else if (engine.player.falling) {
        engine.player.fallTime += dt;
        const drift = engine.stats.speed * (engine.stats.failReason === 'hurdle' ? -0.25 : 0.48) * dt;
        if (engine.player.dir === 'NE') {
          engine.player.u += drift;
        } else {
          engine.player.v += drift;
        }
        engine.player.fallVz -= 26 * dt;
        engine.player.z += engine.player.fallVz * dt;
        engine.player.fallRot += engine.player.fallSpin * dt;

        if (engine.mode === 'PLAYING' && engine.player.fallTime >= 0.54) {
          finishRun(engine);
        }
      }

      // Smooth camera tracking with slight forward lead
      const lead = isDemo ? 2.1 : 1.65;
      const targetCamU = engine.player.u + lead;
      const targetCamV = engine.player.v + lead;
      const camLerp = Math.min(1, dt * 7.5);
      engine.cam.u += (targetCamU - engine.cam.u) * camLerp;
      engine.cam.v += (targetCamV - engine.cam.v) * camLerp;

      // Update particles
      for (let i = engine.particles.length - 1; i >= 0; i--) {
        const p = engine.particles[i];
        p.life += dt;
        if (p.life >= p.maxLife) {
          engine.particles.splice(i, 1);
          continue;
        }
        p.u += p.vu * dt;
        p.v += p.vv * dt;
        p.vz -= 9.5 * dt;
        p.z += p.vz * dt;
      }

      // Update floating texts
      for (let i = engine.floaters.length - 1; i >= 0; i--) {
        const f = engine.floaters[i];
        f.life += dt;
        f.z += dt * 1.35;
        if (f.life >= f.maxLife) {
          engine.floaters.splice(i, 1);
        }
      }
    };

    const renderScene = (engine: EngineState) => {
      ctx.save();
      ctx.scale(dpr, dpr);

      // Isometric scale responsive to portrait mobile, tablet, & desktop viewports
      const isPortrait = height > width;
      const rawScale = isPortrait
        ? Math.min(width * 0.072, height * 0.048)
        : Math.min(width * 0.052, height * 0.068);
      const halfW = Math.max(22, Math.min(44, rawScale));
      const halfH = halfW * 0.52;
      const tileDepth = halfW * 0.62;
      const zScale = halfW * 1.15;

      const shakeX =
        engine.cam.shake > 0.1 ? (Math.random() - 0.5) * engine.cam.shake * 1.6 : 0;
      const shakeY =
        engine.cam.shake > 0.1 ? (Math.random() - 0.5) * engine.cam.shake * 1.6 : 0;

      const originX = width * 0.5 + shakeX;
      const originY =
        (engine.mode === 'TITLE_MENU'
          ? isPortrait
            ? height * 0.56
            : height * 0.64
          : isPortrait
          ? height * 0.62
          : height * 0.58) + shakeY;

      const project = (u: number, v: number, z = 0): [number, number] => {
        const du = u - engine.cam.u;
        const dv = v - engine.cam.v;
        const sx = originX + (du - dv) * halfW;
        const sy = originY - (du + dv) * halfH - z * zScale;
        return [sx, sy];
      };

      // Subtle biome shift over score (Twilight Slate -> Deep Cobalt -> Dawn Indigo -> Midnight Teal)
      const phase = Math.min(1, engine.stats.distance / 280);
      const skyGrad = ctx.createLinearGradient(0, 0, 0, height);
      if (phase < 0.5) {
        skyGrad.addColorStop(0, '#09101D');
        skyGrad.addColorStop(0.55, '#122038');
        skyGrad.addColorStop(1, '#1A2D4A');
      } else {
        skyGrad.addColorStop(0, '#0B1324');
        skyGrad.addColorStop(0.55, '#162542');
        skyGrad.addColorStop(1, '#233657');
      }
      ctx.fillStyle = skyGrad;
      ctx.fillRect(0, 0, width, height);

      // Subtle atmospheric stars
      for (const s of engine.bgStars) {
        const sx = ((s.x * width - engine.cam.u * s.speed * 18) % width + width) % width;
        const sy = s.y * height;
        const twinkle = 0.65 + 0.35 * Math.sin(engine.elapsed * 1.8 + s.x * 12);
        ctx.fillStyle = `rgba(226, 232, 240, ${s.alpha * twinkle})`;
        ctx.beginPath();
        ctx.arc(sx, sy, s.r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Distant layered mountain ridges (clean flat silhouettes for depth)
      const drawRidge = (baseY: number, amp: number, freq: number, shift: number, color: string) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, height);
        const stepPx = Math.max(24, width / 16);
        for (let x = 0; x <= width + stepPx; x += stepPx) {
          const wx = x * freq + shift;
          const y =
            baseY +
            Math.sin(wx) * amp +
            Math.cos(wx * 0.47) * (amp * 0.55);
          ctx.lineTo(x, y);
        }
        ctx.lineTo(width, height);
        ctx.closePath();
        ctx.fill();
      };

      const ridgeParallax = (engine.cam.u - engine.cam.v) * 0.04;
      drawRidge(height * 0.72, 26, 0.0045, ridgeParallax * 0.6, 'rgba(13, 23, 40, 0.75)');
      drawRidge(height * 0.82, 20, 0.007, ridgeParallax * 1.1 + 2.1, 'rgba(9, 17, 30, 0.88)');

      // Sort visible tiles back-to-front (largest u+v first)
      const sortedTiles = Array.from(engine.tiles.values()).sort(
        (a, b) => b.u + b.v - (a.u + a.v)
      );

      const playerSum = engine.player.u + engine.player.v;
      const drawPlayerBehindTiles = engine.player.falling && engine.player.z < -0.25;
      let playerDrawn = false;

      const drawCharacter = () => {
        const p = engine.player;
        const hop = p.falling || p.jumping ? 0 : Math.abs(Math.sin(p.walkPhase)) * 0.085;
        const [px, py] = project(p.u, p.v, p.z + hop);

        // Contact shadow on bridge when above/near surface
        if (!p.falling) {
          const [shX, shY] = project(p.u, p.v, 0.005);
          const shadowScale = Math.max(0.35, 1 - (p.z + hop) * 0.72);
          const shadowR = halfW * 0.28 * shadowScale;
          ctx.fillStyle = `rgba(8, 13, 24, ${0.34 * shadowScale})`;
          ctx.beginPath();
          ctx.ellipse(shX, shY, shadowR, shadowR * 0.52, 0, 0, Math.PI * 2);
          ctx.fill();
        }

        const charDef = getCharacterDef(selectedCharRef.current);

        // Motion trail ribbon behind walker
        if (p.trail.length > 2 && !p.falling) {
          ctx.strokeStyle = charDef.trailColor;
          ctx.lineWidth = Math.max(2.5, halfW * 0.11);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.beginPath();
          for (let i = 0; i < p.trail.length; i++) {
            const pt = p.trail[i];
            const [tx, ty] = project(pt.u, pt.v, pt.z);
            if (i === 0) ctx.moveTo(tx, ty);
            else ctx.lineTo(tx, ty);
          }
          ctx.stroke();
        }

        ctx.save();
        ctx.translate(px, py);
        if (p.falling) {
          ctx.rotate(p.fallRot);
        }

        // Squash & stretch on turn
        const sxScale = p.squash;
        const syScale = 1 / Math.sqrt(p.squash);
        ctx.scale(sxScale, syScale);

        const bodyW = halfW * 0.42;
        const bodyH = halfW * 0.68;
        const stride = p.falling ? 0.35 : Math.sin(p.walkPhase);

        // Little boots/legs
        ctx.fillStyle = charDef.bootColor;
        const leftLegY = stride * bodyH * 0.14;
        const rightLegY = -stride * bodyH * 0.14;
        ctx.beginPath();
        ctx.roundRect(-bodyW * 0.42, -bodyH * 0.22 + leftLegY, bodyW * 0.32, bodyH * 0.24, 3);
        ctx.roundRect(bodyW * 0.1, -bodyH * 0.22 + rightLegY, bodyW * 0.32, bodyH * 0.24, 3);
        ctx.fill();

        // Cloak / Coat body
        ctx.fillStyle = charDef.cloakColor;
        ctx.beginPath();
        ctx.moveTo(-bodyW * 0.56, -bodyH * 0.16);
        ctx.lineTo(-bodyW * 0.34, -bodyH * 0.72);
        ctx.lineTo(bodyW * 0.34, -bodyH * 0.72);
        ctx.lineTo(bodyW * 0.56, -bodyH * 0.16);
        ctx.closePath();
        ctx.fill();

        // Subtle shaded cloak side
        ctx.fillStyle = 'rgba(15, 23, 42, 0.18)';
        ctx.beginPath();
        ctx.moveTo(0, -bodyH * 0.72);
        ctx.lineTo(bodyW * 0.34, -bodyH * 0.72);
        ctx.lineTo(bodyW * 0.56, -bodyH * 0.16);
        ctx.lineTo(0, -bodyH * 0.16);
        ctx.closePath();
        ctx.fill();

        // Traveler head / hood
        const headR = bodyW * 0.42;
        const headY = -bodyH * 0.86;
        ctx.fillStyle = charDef.hoodColor;
        ctx.beginPath();
        ctx.arc(0, headY, headR, 0, Math.PI * 2);
        ctx.fill();

        // Distinct character accessories
        if (charDef.id === 'jade') {
          ctx.strokeStyle = charDef.accentColor;
          ctx.lineWidth = Math.max(1.5, headR * 0.25);
          ctx.beginPath();
          ctx.arc(0, headY, headR * 0.92, Math.PI * 1.15, Math.PI * 1.85);
          ctx.stroke();
        } else if (charDef.id === 'cobalt') {
          ctx.fillStyle = charDef.accentColor;
          ctx.beginPath();
          ctx.moveTo(-headR * 0.25, headY - headR * 0.9);
          ctx.lineTo(0, headY - headR * 1.65);
          ctx.lineTo(headR * 0.25, headY - headR * 0.9);
          ctx.closePath();
          ctx.fill();
        } else if (charDef.id === 'fox') {
          ctx.fillStyle = charDef.cloakColor;
          ctx.beginPath();
          ctx.moveTo(-headR * 0.8, headY - headR * 0.45);
          ctx.lineTo(-headR * 0.95, headY - headR * 1.45);
          ctx.lineTo(-headR * 0.2, headY - headR * 0.85);
          ctx.closePath();
          ctx.fill();
          ctx.beginPath();
          ctx.moveTo(headR * 0.8, headY - headR * 0.45);
          ctx.lineTo(headR * 0.95, headY - headR * 1.45);
          ctx.lineTo(headR * 0.2, headY - headR * 0.85);
          ctx.closePath();
          ctx.fill();
        } else if (charDef.id === 'ninja') {
          ctx.fillStyle = charDef.accentColor;
          ctx.fillRect(-headR * 0.98, headY - headR * 0.45, headR * 1.96, headR * 0.34);
          const tailX = p.dir === 'NE' ? -headR * 1.45 : headR * 1.45;
          ctx.strokeStyle = charDef.accentColor;
          ctx.lineWidth = Math.max(1.5, headR * 0.26);
          ctx.lineCap = 'round';
          ctx.beginPath();
          ctx.moveTo(p.dir === 'NE' ? -headR * 0.9 : headR * 0.9, headY - headR * 0.28);
          ctx.lineTo(tailX, headY + headR * 0.18);
          ctx.stroke();
        } else if (charDef.id === 'aurora') {
          ctx.fillStyle = charDef.accentColor;
          ctx.beginPath();
          ctx.moveTo(-headR * 0.7, headY - headR * 0.78);
          ctx.lineTo(-headR * 0.55, headY - headR * 1.5);
          ctx.lineTo(-headR * 0.18, headY - headR * 1.05);
          ctx.lineTo(0, headY - headR * 1.62);
          ctx.lineTo(headR * 0.18, headY - headR * 1.05);
          ctx.lineTo(headR * 0.55, headY - headR * 1.5);
          ctx.lineTo(headR * 0.7, headY - headR * 0.78);
          ctx.closePath();
          ctx.fill();
        }

        // Directional eyes / visor facing NE (+x) or NW (-x)
        const faceOffset = p.dir === 'NE' ? headR * 0.36 : -headR * 0.36;
        ctx.fillStyle = charDef.eyeColor;
        ctx.beginPath();
        ctx.arc(faceOffset - headR * 0.14, headY - 1, Math.max(1.5, headR * 0.14), 0, Math.PI * 2);
        ctx.arc(faceOffset + headR * 0.18, headY - 1, Math.max(1.5, headR * 0.14), 0, Math.PI * 2);
        ctx.fill();

        ctx.restore();
      };

      const drawTile = (tile: Tile) => {
        const sinkDrop = tile.sink > 0 ? tile.sink * tile.sink * 1.8 : 0;
        const alpha = tile.sink > 0 ? Math.max(0, 1 - tile.sink) : 1;
        if (alpha <= 0.02) return;

        const [nx, ny] = project(tile.u + 0.5, tile.v + 0.5, -sinkDrop);
        const [ex, ey] = project(tile.u + 0.5, tile.v - 0.5, -sinkDrop);
        const [sx, sy] = project(tile.u - 0.5, tile.v - 0.5, -sinkDrop);
        const [wx, wy] = project(tile.u - 0.5, tile.v + 0.5, -sinkDrop);

        // Skip off-screen tiles
        if (
          sy < -tileDepth - 40 ||
          ny > height + 40 ||
          ex < -40 ||
          wx > width + 40
        ) {
          return;
        }

        ctx.save();
        if (alpha < 1) ctx.globalAlpha = alpha;

        // Left face (West -> South)
        ctx.fillStyle = '#7E8BA1';
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(sx, sy);
        ctx.lineTo(sx, sy + tileDepth);
        ctx.lineTo(wx, wy + tileDepth);
        ctx.closePath();
        ctx.fill();

        // Right face (South -> East)
        ctx.fillStyle = '#4B5970';
        ctx.beginPath();
        ctx.moveTo(sx, sy);
        ctx.lineTo(ex, ey);
        ctx.lineTo(ex, ey + tileDepth);
        ctx.lineTo(sx, sy + tileDepth);
        ctx.closePath();
        ctx.fill();

        // Top face (warm limestone / travertine)
        const isStarter = tile.index === 0;
        ctx.fillStyle = isStarter
          ? '#DFD9CC'
          : tile.isCorner
          ? '#F5EFE2'
          : '#EAE4D7';
        ctx.beginPath();
        ctx.moveTo(nx, ny);
        ctx.lineTo(ex, ey);
        ctx.lineTo(sx, sy);
        ctx.lineTo(wx, wy);
        ctx.closePath();
        ctx.fill();

        // Subtle stone tile outline & top highlight bevel
        ctx.strokeStyle = 'rgba(255, 255, 255, 0.38)';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(wx, wy);
        ctx.lineTo(nx, ny);
        ctx.lineTo(ex, ey);
        ctx.stroke();

        ctx.strokeStyle = 'rgba(15, 23, 42, 0.14)';
        ctx.beginPath();
        ctx.moveTo(ex, ey);
        ctx.lineTo(sx, sy);
        ctx.lineTo(wx, wy);
        ctx.stroke();

        // Subtle turn chevron mark on sharp 90-degree corner tiles for instant clarity
        if (tile.isCorner && tile.cornerAxis) {
          const [cx, cy] = project(tile.u, tile.v, -sinkDrop + 0.002);
          ctx.strokeStyle = 'rgba(244, 93, 72, 0.42)';
          ctx.lineWidth = Math.max(1.5, halfW * 0.065);
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          const dirX = tile.cornerAxis === 'NE' ? 1 : -1;
          const r = halfW * 0.22;
          ctx.beginPath();
          ctx.moveTo(cx - dirX * r * 0.5, cy + r * 0.45);
          ctx.lineTo(cx + dirX * r * 0.45, cy - r * 0.24);
          ctx.stroke();
        }

        ctx.restore();
      };

      for (const tile of sortedTiles) {
        if (drawPlayerBehindTiles && !playerDrawn && tile.u + tile.v < playerSum - 0.1) {
          drawCharacter();
          playerDrawn = true;
        }
        drawTile(tile);
      }

      if (drawPlayerBehindTiles && !playerDrawn) {
        drawCharacter();
        playerDrawn = true;
      }

      // Draw collectible gems sorted back-to-front
      const activeGems = engine.gems
        .filter((g) => !g.collected)
        .sort((a, b) => b.u + b.v - (a.u + a.v));

      const drawGem = (gem: Gem) => {
        const bob = 0.26 + Math.sin(engine.elapsed * 3.8 + gem.phase) * 0.07;
        const [gx, gy] = project(gem.u, gem.v, bob);
        if (gy < -40 || gy > height + 40) return;

        // Shadow on bridge
        const [shX, shY] = project(gem.u, gem.v, 0.005);
        ctx.fillStyle = 'rgba(15, 23, 42, 0.22)';
        ctx.beginPath();
        ctx.ellipse(shX, shY, halfW * 0.18, halfW * 0.09, 0, 0, Math.PI * 2);
        ctx.fill();

        const spin = Math.cos(engine.elapsed * 2.8 + gem.phase);
        const w = Math.max(3, halfW * 0.24 * Math.abs(spin) + halfW * 0.08);
        const h = halfW * 0.34;

        // Soft warm amber glow
        ctx.fillStyle = 'rgba(251, 191, 36, 0.22)';
        ctx.beginPath();
        ctx.arc(gx, gy, halfW * 0.34, 0, Math.PI * 2);
        ctx.fill();

        // Left facet
        ctx.fillStyle = '#F59E0B';
        ctx.beginPath();
        ctx.moveTo(gx, gy - h);
        ctx.lineTo(gx - w, gy);
        ctx.lineTo(gx, gy + h);
        ctx.closePath();
        ctx.fill();

        // Right bright facet
        ctx.fillStyle = '#FDE68A';
        ctx.beginPath();
        ctx.moveTo(gx, gy - h);
        ctx.lineTo(gx + w, gy);
        ctx.lineTo(gx, gy + h);
        ctx.closePath();
        ctx.fill();

        // Crisp rim
        ctx.strokeStyle = '#FFFBEB';
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(gx, gy - h);
        ctx.lineTo(gx + w, gy);
        ctx.lineTo(gx, gy + h);
        ctx.lineTo(gx - w, gy);
        ctx.closePath();
        ctx.stroke();
      };

      const drawHurdle = (hurdle: Hurdle) => {
        const [cx, cy] = project(hurdle.u, hurdle.v, 0);
        if (cy < -60 || cy > height + 60) return;

        const span = 0.42;
        const u1 = hurdle.axis === 'NE' ? hurdle.u : hurdle.u - span;
        const v1 = hurdle.axis === 'NE' ? hurdle.v + span : hurdle.v;
        const u2 = hurdle.axis === 'NE' ? hurdle.u : hurdle.u + span;
        const v2 = hurdle.axis === 'NE' ? hurdle.v - span : hurdle.v;

        const [p1x, p1y] = project(u1, v1, 0);
        const [p2x, p2y] = project(u2, v2, 0);
        const [t1x, t1y] = project(u1, v1, 0.36);
        const [t2x, t2y] = project(u2, v2, 0.36);
        const [b1x, b1y] = project(u1, v1, 0.2);
        const [b2x, b2y] = project(u2, v2, 0.2);

        ctx.save();
        if (hurdle.cleared) {
          ctx.globalAlpha = 0.42;
        }

        // Deck shadow
        ctx.strokeStyle = 'rgba(8, 13, 24, 0.28)';
        ctx.lineWidth = Math.max(4, halfW * 0.14);
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(p2x, p2y);
        ctx.stroke();

        // Support posts
        ctx.strokeStyle = '#334155';
        ctx.lineWidth = Math.max(3, halfW * 0.11);
        ctx.beginPath();
        ctx.moveTo(p1x, p1y);
        ctx.lineTo(t1x, t1y);
        ctx.moveTo(p2x, p2y);
        ctx.lineTo(t2x, t2y);
        ctx.stroke();

        // Hurdle coral crossbar
        ctx.fillStyle = hurdle.cleared ? '#10B981' : '#F45D48';
        ctx.beginPath();
        ctx.moveTo(t1x, t1y);
        ctx.lineTo(t2x, t2y);
        ctx.lineTo(b2x, b2y);
        ctx.lineTo(b1x, b1y);
        ctx.closePath();
        ctx.fill();

        // Center amber warning stripe on active hurdles
        if (!hurdle.cleared) {
          const [m1tx, m1ty] = project((u1 + u2) * 0.5 - (u2 - u1) * 0.18, (v1 + v2) * 0.5 - (v2 - v1) * 0.18, 0.36);
          const [m2tx, m2ty] = project((u1 + u2) * 0.5 + (u2 - u1) * 0.18, (v1 + v2) * 0.5 + (v2 - v1) * 0.18, 0.36);
          const [m1bx, m1by] = project((u1 + u2) * 0.5 - (u2 - u1) * 0.18, (v1 + v2) * 0.5 - (v2 - v1) * 0.18, 0.2);
          const [m2bx, m2by] = project((u1 + u2) * 0.5 + (u2 - u1) * 0.18, (v1 + v2) * 0.5 + (v2 - v1) * 0.18, 0.2);
          ctx.fillStyle = '#FBBF24';
          ctx.beginPath();
          ctx.moveTo(m1tx, m1ty);
          ctx.lineTo(m2tx, m2ty);
          ctx.lineTo(m2bx, m2by);
          ctx.lineTo(m1bx, m1by);
          ctx.closePath();
          ctx.fill();
        }

        // Top highlight edge
        ctx.strokeStyle = '#FFFBEB';
        ctx.lineWidth = 1.25;
        ctx.beginPath();
        ctx.moveTo(t1x, t1y);
        ctx.lineTo(t2x, t2y);
        ctx.stroke();

        ctx.restore();
      };

      // Draw surface objects (gems, hurdles, walker) sorted back-to-front
      type SurfaceEntity =
        | { kind: 'gem'; depth: number; gem: Gem }
        | { kind: 'hurdle'; depth: number; hurdle: Hurdle }
        | { kind: 'player'; depth: number };

      const surfaceEntities: SurfaceEntity[] = [];
      for (const gem of activeGems) {
        surfaceEntities.push({ kind: 'gem', depth: gem.u + gem.v, gem });
      }
      for (const hurdle of engine.hurdles) {
        const tile = engine.tiles.get(tileKey(hurdle.u, hurdle.v));
        if (tile && tile.sink < 0.7) {
          surfaceEntities.push({ kind: 'hurdle', depth: hurdle.u + hurdle.v, hurdle });
        }
      }
      if (!drawPlayerBehindTiles) {
        surfaceEntities.push({
          kind: 'player',
          depth: playerSum - (engine.player.jumping ? 0.55 : 0),
        });
      }

      surfaceEntities.sort((a, b) => b.depth - a.depth);
      for (const entity of surfaceEntities) {
        if (entity.kind === 'gem') drawGem(entity.gem);
        else if (entity.kind === 'hurdle') drawHurdle(entity.hurdle);
        else drawCharacter();
      }

      // Particles
      for (const p of engine.particles) {
        const t = p.life / p.maxLife;
        const [px, py] = project(p.u, p.v, p.z);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t);
        ctx.fillStyle = p.color;
        ctx.beginPath();
        ctx.arc(px, py, p.size * (1 - t * 0.4), 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }

      // Floating +5 / milestone callouts
      for (const f of engine.floaters) {
        const t = f.life / f.maxLife;
        const [fx, fy] = project(f.u, f.v, f.z);
        ctx.save();
        ctx.globalAlpha = Math.max(0, 1 - t * t);
        ctx.font = `700 ${Math.round(halfW * 0.44)}px "JetBrains Mono", monospace`;
        ctx.textAlign = 'center';
        ctx.fillStyle = 'rgba(9, 16, 29, 0.55)';
        ctx.fillText(f.text, fx + 1, fy + 1.5);
        ctx.fillStyle = f.color;
        ctx.fillText(f.text, fx, fy);
        ctx.restore();
      }

      ctx.restore();
    };

    const loop = (now: number) => {
      const rawDt = (now - lastTime) / 1000;
      lastTime = now;
      const dt = Math.min(Math.max(rawDt, 0), 0.05);

      const engine = engineRef.current;
      stepSimulation(engine, dt);
      renderScene(engine);

      rafId = requestAnimationFrame(loop);
    };

    rafId = requestAnimationFrame(loop);
    return () => {
      cancelAnimationFrame(rafId);
      ro.disconnect();
      window.removeEventListener('orientationchange', resize);
      window.visualViewport?.removeEventListener('resize', resize);
    };
  }, []);

  const handlePlayfieldPointerDown = useCallback(
    (e: React.PointerEvent<HTMLDivElement>) => {
      if (e.button !== 0 && e.pointerType === 'mouse') return;
      if (settingsOpenRef.current || shopOpenRef.current) return;
      const mode = controlModeRef.current;
      if (mode === 'keyboard') return;

      const engine = engineRef.current;
      if (engine.mode !== 'PLAYING' || engine.player.falling) return;

      const now = performance.now();
      const prev = lastPointerTapRef.current;
      const isDoubleTap = now - prev.time <= 320;

      if (isDoubleTap) {
        lastPointerTapRef.current = { time: 0, deferred: false };
        engine.player.turnBuffer = 0;
        triggerJump();
        return;
      }

      const hurdleAhead = hasHurdleAhead(engine, 2.8);
      const altDir: AxisDir = engine.player.dir === 'NE' ? 'NW' : 'NE';
      const testU = engine.player.u + (altDir === 'NE' ? 0.55 : 0);
      const testV = engine.player.v + (altDir === 'NW' ? 0.55 : 0);
      const canTurnNow =
        isPointOnBridge(
          engine.tiles,
          testU,
          testV,
          DIFFICULTY_CONFIGS[engine.difficulty].edgeMargin
        ) !== null;

      if (canTurnNow && !hurdleAhead) {
        lastPointerTapRef.current = { time: now, deferred: false };
        toggleDirection();
      } else if (!hurdleAhead && hasCornerAhead(engine, 0.95)) {
        // Buffer slightly-early single taps right before a corner for smooth mobile play
        lastPointerTapRef.current = { time: now, deferred: false };
        engine.player.turnBuffer = 0.22;
      } else if (hurdleAhead || !canTurnNow) {
        // Hold off turning on straightaway/hurdle approach so a double-tap jumps cleanly
        lastPointerTapRef.current = { time: now, deferred: true };
      } else {
        lastPointerTapRef.current = { time: now, deferred: false };
        toggleDirection();
      }
    },
    [toggleDirection, triggerJump]
  );

  return (
    <div
      ref={containerRef}
      onPointerDown={handlePlayfieldPointerDown}
      onContextMenu={(e) => e.preventDefault()}
      className="relative h-dvh w-screen overflow-hidden select-none touch-none bg-[#09101D]"
    >
      {/* Isolated 60fps Game Canvas */}
      <canvas ref={canvasRef} className="block h-full w-full" />

      {/* Low-Occlusion Perimeter HUD (pointer-events-none wrapper, no backdrop-filter) */}
      {gameState !== 'TITLE_MENU' && (
        <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-2 px-3.5 pt-[max(0.85rem,env(safe-area-inset-top))] sm:px-6 sm:pt-5">
          {/* Top-Left Score & Unboxed Metadata */}
          <div className="min-w-0 flex-1 flex-col gap-0.5 drop-shadow-[0_2px_6px_rgba(9,16,29,0.75)]">
            <div
              className="font-mono text-3xl font-bold leading-none tracking-tight text-[#FAF7F0] tabular-nums sm:text-5xl"
              aria-label={`Score ${score}`}
            >
              {score}
            </div>
            <div className="mt-1 flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] font-medium text-[#CBD5E1] tabular-nums sm:gap-2 sm:text-sm">
              <span className="inline-flex items-center gap-1 text-[#FBBF24]">
                <svg
                  width="12"
                  height="12"
                  viewBox="0 0 16 16"
                  fill="none"
                  aria-hidden="true"
                >
                  <path d="M8 1L14 8L8 15L2 8L8 1Z" fill="currentColor" />
                </svg>
                <span>{gems}</span>
              </span>
              <span aria-hidden="true" className="text-[#64748B]">
                ·
              </span>
              <span>Best {Math.max(bestScore, score)}</span>
              <span aria-hidden="true" className="text-[#64748B]">
                ·
              </span>
              <span>{speedMult}x</span>
              <span aria-hidden="true" className="text-[#64748B]">
                ·
              </span>
              <span>{DIFFICULTY_CONFIGS[difficulty].label}</span>
            </div>
          </div>

          {/* Top-Right Controls (>= 44px touch targets) */}
          <div
            className="pointer-events-auto flex shrink-0 items-center gap-1.5 sm:gap-2"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={toggleMute}
              aria-label={muted ? 'Unmute audio' : 'Mute audio'}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#121E33]/85 text-[#E2E8F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
            >
              {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <button
              type="button"
              onClick={openSettings}
              aria-label="Settings"
              title="Settings"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#121E33]/85 text-[#E2E8F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
            >
              <Settings className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={togglePause}
              aria-label={gameState === 'PAUSED' ? 'Resume game' : 'Pause game'}
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#121E33]/85 text-[#E2E8F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
            >
              {gameState === 'PAUSED' ? (
                <Play className="h-5 w-5" />
              ) : (
                <Pause className="h-5 w-5" />
              )}
            </button>
            <button
              type="button"
              onClick={exitToTitle}
              aria-label="Exit game"
              title="Exit Game"
              className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#121E33]/85 text-[#E2E8F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
            >
              <LogOut className="h-5 w-5" />
            </button>
          </div>
        </div>
      )}

      {/* Mobile Portrait Thumb-Zone Jump Button (active during gameplay when touch/pointer enabled) */}
      {gameState === 'PLAYING' && controlMode !== 'keyboard' && (
        <div
          className="pointer-events-auto absolute bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-10 sm:right-6"
          onPointerDown={(e) => {
            e.preventDefault();
            e.stopPropagation();
            triggerJump();
          }}
        >
          <button
            type="button"
            tabIndex={-1}
            aria-label="Jump hurdle"
            className="flex h-14 min-w-[84px] items-center justify-center gap-1.5 whitespace-nowrap rounded-2xl border border-[#2A3B5B] bg-[#121E33]/90 px-4 text-sm font-bold text-[#FAF7F0] shadow-[0_8px_20px_rgba(9,16,29,0.55)] transition-transform duration-100 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
          >
            <ArrowUp className="h-4 w-4 text-[#FBBF24]" />
            <span>Jump</span>
          </button>
        </div>
      )}

      {/* Title Screen Overlay over Live Atmospheric World */}
      {gameState === 'TITLE_MENU' && (
        <div
          className="pointer-events-none absolute inset-0 z-20 flex flex-col items-center justify-between px-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] pt-[max(1rem,env(safe-area-inset-top))] sm:px-6 sm:pb-8 sm:pt-7"
        >
          {/* Quiet top-right audio, coin wallet, & settings toggles */}
          <div
            className="pointer-events-auto flex w-full max-w-4xl items-center justify-between"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2 text-sm font-semibold text-[#FBBF24] tabular-nums drop-shadow-[0_2px_6px_rgba(9,16,29,0.75)]">
              <Coins className="h-4 w-4" />
              <span>{coins} Coins</span>
            </div>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={toggleMute}
                aria-label={muted ? 'Unmute audio' : 'Mute audio'}
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#121E33]/85 text-[#E2E8F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
              >
                {muted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
              </button>
              <button
                type="button"
                onClick={openSettings}
                aria-label="Settings"
                title="Settings"
                className="flex h-11 w-11 items-center justify-center rounded-xl bg-[#121E33]/85 text-[#E2E8F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48]"
              >
                <Settings className="h-5 w-5" />
              </button>
            </div>
          </div>

          {/* Title Lockup in Calm Upper Sky Space */}
          <div className="flex max-w-md flex-col items-center text-center">
            <svg
              width="56"
              height="44"
              viewBox="0 0 56 44"
              fill="none"
              aria-hidden="true"
              className="mb-3 drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]"
            >
              <path d="M28 4L44 13L28 22L12 13L28 4Z" fill="#EAE4D7" />
              <path d="M12 13L28 22V32L12 23V13Z" fill="#7E8BA1" />
              <path d="M44 13L28 22V32L44 23V13Z" fill="#4B5970" />
              <path d="M28 7L33 12L28 17L23 12L28 7Z" fill="#FBBF24" />
              <circle cx="28" cy="2.5" r="2.2" fill="#F45D48" />
            </svg>

            <h1
              className="text-balance text-4xl font-extrabold tracking-tight text-[#FAF7F0] drop-shadow-[0_3px_14px_rgba(9,16,29,0.85)] sm:text-5xl"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              ZigZag Bridge Walker
            </h1>

            <p className="mt-2.5 text-sm font-medium text-[#CBD5E1] tabular-nums drop-shadow-[0_2px_6px_rgba(9,16,29,0.8)]">
              {getCharacterDef(selectedCharId).name}
              {bestScore > 0 && (
                <>
                  <span aria-hidden="true" className="mx-2 text-[#64748B]">
                    ·
                  </span>
                  Best {bestScore}
                  <span aria-hidden="true" className="mx-2 text-[#64748B]">
                    ·
                  </span>
                  {bestGems} Gems
                </>
              )}
            </p>
          </div>

          {/* Difficulty Selector + Primary Start CTA + Characters Button + Control Hint Line */}
          <div
            className="pointer-events-auto flex flex-col items-center gap-3"
            onPointerDown={(e) => e.stopPropagation()}
          >
            <div
              className="flex items-center gap-1.5 rounded-xl border border-[#243451] bg-[#101A2D]/90 p-1"
              role="radiogroup"
              aria-label="Difficulty Mode"
            >
              {DIFFICULTY_ORDER.map((modeKey) => {
                const active = difficulty === modeKey;
                return (
                  <button
                    key={modeKey}
                    type="button"
                    role="radio"
                    aria-checked={active}
                    onClick={() => handleDifficultyChange(modeKey)}
                    className={`min-h-[44px] whitespace-nowrap rounded-lg px-4 py-2 text-sm font-bold transition-colors ${
                      active
                        ? 'bg-[#F45D48] text-[#FAF7F0] shadow-sm'
                        : 'text-[#CBD5E1] hover:bg-[#1A2842] hover:text-[#FAF7F0]'
                    }`}
                  >
                    {DIFFICULTY_CONFIGS[modeKey].label}
                  </button>
                );
              })}
            </div>

            <div className="flex w-full max-w-sm items-center justify-center gap-2.5 sm:max-w-none sm:gap-3">
              <button
                type="button"
                onClick={startNewRun}
                className="min-h-[48px] flex-1 whitespace-nowrap rounded-xl bg-[#F45D48] px-5 py-3 text-base font-bold tracking-wide text-[#FAF7F0] shadow-[0_8px_24px_rgba(244,93,72,0.35)] transition-transform duration-150 hover:bg-[#F6705D] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F0] sm:flex-initial sm:px-8 sm:py-3.5"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Start Walking
              </button>
              <button
                type="button"
                onClick={() => {
                  setShopNotice('');
                  setShopOpen(true);
                }}
                className="flex min-h-[48px] flex-1 items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#2A3B5B] bg-[#121E33]/90 px-4 py-3 text-sm font-bold text-[#FAF7F0] transition-transform duration-150 hover:bg-[#1B2B47] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#F45D48] sm:flex-initial sm:px-5 sm:py-3.5"
              >
                <Users className="h-4 w-4 text-[#FBBF24]" />
                <span>Characters</span>
              </button>
            </div>
            <p className="max-w-xs text-center text-xs font-medium tracking-wide text-[#94A3B8] sm:max-w-none sm:text-sm">
              {controlMode === 'keyboard'
                ? 'Left / Right Arrows = Turn · Up Arrow = Jump Hurdles'
                : controlMode === 'pointer'
                ? 'Tap = Turn · Double-Tap or Jump = Clear Hurdles'
                : 'Tap or Arrows = Turn · Double-Tap or Jump = Clear Hurdles'}
            </p>
          </div>
        </div>
      )}

      {/* Pause Modal */}
      {gameState === 'PAUSED' && !settingsOpen && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#070C17]/75 px-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-xs rounded-2xl border border-[#243451] bg-[#101A2D] p-6 text-center shadow-2xl">
            <h2
              className="text-2xl font-bold text-[#FAF7F0]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Paused
            </h2>
            <p className="mt-2 text-sm text-[#94A3B8] tabular-nums">
              Score {score}
              <span aria-hidden="true" className="mx-2 text-[#475569]">
                ·
              </span>
              {gems} Gems
            </p>
            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={togglePause}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#F45D48] px-5 py-2.5 text-sm font-bold text-[#FAF7F0] transition-transform duration-150 hover:bg-[#F6705D] active:scale-95"
              >
                <Play className="h-4 w-4" />
                <span>Resume</span>
              </button>
              <button
                type="button"
                onClick={startNewRun}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1A2842] px-5 py-2.5 text-sm font-semibold text-[#E2E8F0] transition-transform duration-150 hover:bg-[#233554] active:scale-95"
              >
                <RotateCcw className="h-4 w-4" />
                <span>Restart</span>
              </button>
              <button
                type="button"
                onClick={openSettings}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1A2842] px-5 py-2.5 text-sm font-semibold text-[#E2E8F0] transition-transform duration-150 hover:bg-[#233554] active:scale-95"
              >
                <Settings className="h-4 w-4" />
                <span>Settings</span>
              </button>
              <button
                type="button"
                onClick={exitToTitle}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#243451] bg-transparent px-5 py-2.5 text-sm font-semibold text-[#CBD5E1] transition-transform duration-150 hover:bg-[#1A2842] active:scale-95"
              >
                <LogOut className="h-4 w-4" />
                <span>Exit Game</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Game Over Modal */}
      {gameState === 'GAME_OVER' && (
        <div
          className="absolute inset-0 z-30 flex items-center justify-center bg-[#070C17]/75 px-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="w-full max-w-xs rounded-2xl border border-[#243451] bg-[#101A2D] p-6 text-center shadow-2xl">
            <h2
              className="text-2xl font-bold text-[#FAF7F0]"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {failReason === 'hurdle' ? 'Hit a Hurdle' : 'Off the Edge'}
            </h2>
            <p className="mt-1 text-xs font-medium text-[#94A3B8] tabular-nums">
              {DIFFICULTY_CONFIGS[difficulty].label} · +{runCoins} Coins earned · Total {coins} Coins
              {hurdlesCleared > 0 && ` · ${hurdlesCleared} ${hurdlesCleared === 1 ? 'hurdle' : 'hurdles'}`}
            </p>

            <div className="mt-5 grid grid-cols-3 gap-3 border-y border-[#1E2C47] py-4">
              <div>
                <div className="text-xs font-medium text-[#94A3B8]">Score</div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#FAF7F0] tabular-nums">
                  {score}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#94A3B8]">
                  {isNewBest ? 'New Best' : 'Best'}
                </div>
                <div
                  className={`mt-0.5 font-mono text-2xl font-bold tabular-nums ${
                    isNewBest ? 'text-[#FBBF24]' : 'text-[#E2E8F0]'
                  }`}
                >
                  {bestScore}
                </div>
              </div>
              <div>
                <div className="text-xs font-medium text-[#94A3B8]">Gems</div>
                <div className="mt-0.5 font-mono text-2xl font-bold text-[#FBBF24] tabular-nums">
                  {gems}
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-col gap-2.5">
              <button
                type="button"
                onClick={startNewRun}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#F45D48] px-6 py-3 text-base font-bold text-[#FAF7F0] shadow-[0_8px_20px_rgba(244,93,72,0.3)] transition-transform duration-150 hover:bg-[#F6705D] active:scale-95 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#FAF7F0]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                <RotateCcw className="h-4 w-4" />
                <span>Play Again</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setShopNotice('');
                  setShopOpen(true);
                }}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl bg-[#1A2842] px-5 py-2.5 text-sm font-semibold text-[#FAF7F0] transition-transform duration-150 hover:bg-[#233554] active:scale-95"
              >
                <Users className="h-4 w-4 text-[#FBBF24]" />
                <span>Characters</span>
              </button>
              <button
                type="button"
                onClick={exitToTitle}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 whitespace-nowrap rounded-xl border border-[#243451] bg-transparent px-5 py-2.5 text-sm font-semibold text-[#CBD5E1] transition-transform duration-150 hover:bg-[#1A2842] active:scale-95"
              >
                <LogOut className="h-4 w-4" />
                <span>Exit Game</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Settings Modal */}
      {settingsOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#070C17]/80 px-4"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="modal-scroll max-h-[90dvh] w-full max-w-sm overflow-y-auto rounded-2xl border border-[#243451] bg-[#101A2D] p-6 shadow-2xl">
            <div className="flex items-center justify-between">
              <h2
                className="text-xl font-bold text-[#FAF7F0]"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Settings
              </h2>
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                aria-label="Close settings"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#1A2842] hover:text-[#FAF7F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-5">
              <div className="text-xs font-semibold tracking-wide text-[#94A3B8]">
                Difficulty Mode
              </div>
              <div className="mt-2 grid grid-cols-3 gap-2">
                {DIFFICULTY_ORDER.map((modeKey) => {
                  const active = difficulty === modeKey;
                  return (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => handleDifficultyChange(modeKey)}
                      className={`min-h-[44px] whitespace-nowrap rounded-xl px-3 py-2 text-sm font-bold transition-colors ${
                        active
                          ? 'bg-[#F45D48] text-[#FAF7F0]'
                          : 'bg-[#16223A] text-[#CBD5E1] hover:bg-[#1E2E4E]'
                      }`}
                    >
                      {DIFFICULTY_CONFIGS[modeKey].label}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 text-xs text-[#94A3B8]">
                {DIFFICULTY_CONFIGS[difficulty].hint}
                {gameState === 'PAUSED' && ' · Applies on next run'}
              </div>
            </div>

            <div className="mt-5">
              <div className="text-xs font-semibold tracking-wide text-[#94A3B8]">
                Control Input
              </div>
              <div className="mt-2.5 flex flex-col gap-2">
                <button
                  type="button"
                  onClick={() => setControlMode('both')}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-2.5 text-left transition-colors ${
                    controlMode === 'both'
                      ? 'bg-[#F45D48] text-[#FAF7F0]'
                      : 'bg-[#16223A] text-[#CBD5E1] hover:bg-[#1E2E4E]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <SlidersHorizontal className="h-4 w-4 shrink-0" />
                    <span className="text-sm font-semibold">Both (Keyboard + Mouse/Tap)</span>
                  </span>
                  <span className="text-xs opacity-80">
                    {controlMode === 'both' ? 'Active' : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setControlMode('keyboard')}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-2.5 text-left transition-colors ${
                    controlMode === 'keyboard'
                      ? 'bg-[#F45D48] text-[#FAF7F0]'
                      : 'bg-[#16223A] text-[#CBD5E1] hover:bg-[#1E2E4E]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <Keyboard className="h-4 w-4 shrink-0" />
                    <span className="text-sm font-semibold">Keyboard Only</span>
                  </span>
                  <span className="text-xs opacity-80">
                    {controlMode === 'keyboard' ? 'Active' : ''}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setControlMode('pointer')}
                  className={`flex min-h-[48px] w-full items-center justify-between rounded-xl px-4 py-2.5 text-left transition-colors ${
                    controlMode === 'pointer'
                      ? 'bg-[#F45D48] text-[#FAF7F0]'
                      : 'bg-[#16223A] text-[#CBD5E1] hover:bg-[#1E2E4E]'
                  }`}
                >
                  <span className="flex items-center gap-3">
                    <MousePointerClick className="h-4 w-4 shrink-0" />
                    <span className="text-sm font-semibold">Mouse / Touch Only</span>
                  </span>
                  <span className="text-xs opacity-80">
                    {controlMode === 'pointer' ? 'Active' : ''}
                  </span>
                </button>
              </div>

              <div className="mt-3 rounded-xl bg-[#0B1322] px-3.5 py-2.5 text-xs text-[#94A3B8]">
                {controlMode === 'keyboard' && (
                  <span>Left / Right Arrows = Turn · Up Arrow = Jump Hurdles</span>
                )}
                {controlMode === 'pointer' && (
                  <span>Click / Tap = Turn · Double-Click / Double-Tap = Jump Hurdles</span>
                )}
                {controlMode === 'both' && (
                  <span>Left/Right or Tap = Turn · Up Arrow or Double-Click = Jump</span>
                )}
              </div>
            </div>

            <div className="mt-5 flex items-center justify-between border-t border-[#1E2C47] pt-4">
              <span className="text-sm font-semibold text-[#E2E8F0]">Sound Effects</span>
              <button
                type="button"
                onClick={toggleMute}
                className={`flex min-h-[40px] items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                  muted
                    ? 'bg-[#16223A] text-[#94A3B8] hover:bg-[#1E2E4E]'
                    : 'bg-[#1E3A5F] text-[#FAF7F0] hover:bg-[#274B7A]'
                }`}
              >
                {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                <span>{muted ? 'Muted' : 'On'}</span>
              </button>
            </div>

            <button
              type="button"
              onClick={() => setSettingsOpen(false)}
              className="mt-5 flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-xl bg-[#1A2842] px-5 py-2.5 text-sm font-bold text-[#FAF7F0] transition-transform duration-150 hover:bg-[#233554] active:scale-95"
            >
              Done
            </button>
          </div>
        </div>
      )}
      {/* Character Selection & Coin Shop Modal */}
      {shopOpen && (
        <div
          className="absolute inset-0 z-40 flex items-center justify-center bg-[#070C17]/82 px-4 py-6"
          onPointerDown={(e) => e.stopPropagation()}
        >
          <div className="flex max-h-[88dvh] w-full max-w-md flex-col rounded-2xl border border-[#243451] bg-[#101A2D] p-5 shadow-2xl sm:p-6">
            <div className="flex items-center justify-between">
              <div>
                <h2
                  className="text-xl font-bold text-[#FAF7F0]"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  Choose Character
                </h2>
                <div className="mt-0.5 flex items-center gap-1.5 text-xs font-semibold text-[#FBBF24] tabular-nums">
                  <Coins className="h-3.5 w-3.5" />
                  <span>{coins} Coins available</span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShopOpen(false)}
                aria-label="Close character selection"
                className="flex h-10 w-10 items-center justify-center rounded-lg text-[#94A3B8] transition-colors hover:bg-[#1A2842] hover:text-[#FAF7F0]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {shopNotice && (
              <p className="mt-3 text-xs font-medium text-[#FBBF24]">{shopNotice}</p>
            )}

            <div className="modal-scroll mt-4 grid grid-cols-2 gap-3 overflow-y-auto pr-1">
              {CHARACTERS.map((char) => {
                const unlocked = unlockedChars.includes(char.id);
                const selected = selectedCharId === char.id;
                const canAfford = coins >= char.price;

                return (
                  <div
                    key={char.id}
                    className={`flex flex-col items-center justify-between rounded-xl border p-3.5 text-center transition-colors ${
                      selected
                        ? 'border-[#F45D48] bg-[#192844]'
                        : 'border-[#1E2E4E] bg-[#142038]'
                    }`}
                  >
                    <CharacterAvatar char={char} />

                    <div className="mt-2">
                      <div className="text-sm font-bold text-[#FAF7F0]">{char.name}</div>
                      <div className="mt-0.5 text-xs font-medium tabular-nums text-[#94A3B8]">
                        {char.price === 0
                          ? 'Free'
                          : unlocked
                          ? 'Unlocked'
                          : `${char.price} Coins`}
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleSelectOrBuyCharacter(char)}
                      className={`mt-3 flex min-h-[38px] w-full items-center justify-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-transform duration-150 active:scale-95 ${
                        selected
                          ? 'bg-[#F45D48] text-[#FAF7F0]'
                          : unlocked
                          ? 'bg-[#223557] text-[#FAF7F0] hover:bg-[#2B436E]'
                          : canAfford
                          ? 'bg-[#F59E0B] text-[#09101D] hover:bg-[#FBBF24]'
                          : 'bg-[#1A263D] text-[#64748B] hover:bg-[#1E2D47]'
                      }`}
                    >
                      {selected ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          <span>Selected</span>
                        </>
                      ) : unlocked ? (
                        <span>Select</span>
                      ) : (
                        <>
                          <Lock className="h-3 w-3" />
                          <span>Buy · {char.price} Coins</span>
                        </>
                      )}
                    </button>
                  </div>
                );
              })}
            </div>

            <button
              type="button"
              onClick={() => setShopOpen(false)}
              className="mt-4 flex min-h-[44px] w-full items-center justify-center whitespace-nowrap rounded-xl bg-[#1A2842] px-5 py-2.5 text-sm font-bold text-[#FAF7F0] transition-transform duration-150 hover:bg-[#233554] active:scale-95"
            >
              Done
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
