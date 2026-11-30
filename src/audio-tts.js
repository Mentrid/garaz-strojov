import { getSubcategoryMeta } from './categories.js';

/**
 * Čisté mapovanie všetkých 20 podkategórií strojov na ich charakteristický typ zvuku (soundType)
 * + Web Audio syntéza motorov/trúb pre herné tlačidlo (ui-horn-sound)
 * + slovenské hlasové čítanie rozprávky/popisu a detských pokynov (ui-tts-read).
 */
export const CATEGORY_SOUND_MAP = {
  // 1. Stavba (7)
  Bagre: 'excavator',
  Nakladače: 'loader',
  Buldozéry: 'bulldozer',
  'Žeriavy a plošiny': 'crane',
  'Miešačky a betón': 'mixer',
  'Valce a cestári': 'roller',
  'Špeciálne stroje': 'special',

  // 2. Nákladiaky (5)
  Sklápače: 'dump-truck',
  'Kamióny a valníky': 'highway-truck',
  Cisterny: 'tanker',
  'Odťahovky a prepravníky': 'tow-truck',
  'Vysokozdvižné vozíky': 'forklift',

  // 3. Pole a les (4)
  Traktory: 'tractor',
  'Kombajny a zberače': 'combine',
  'Lesné stroje': 'forestry',
  'Kosačky a záhrada': 'mower',

  // 4. Mesto a zima (4)
  Smetiari: 'garbage-truck',
  'Zametacie a čistiace autá': 'sweeper',
  'Snežné pluhy a sypače': 'snowplow',
  'Ratraky a horské stroje': 'snowcat',
};

export function getSoundTypeForCategory(categoryOrMachine) {
  if (categoryOrMachine && typeof categoryOrMachine === 'object') {
    if (categoryOrMachine.soundType && typeof categoryOrMachine.soundType === 'string') {
      return categoryOrMachine.soundType;
    }
    const cat = categoryOrMachine.category || '';
    if (CATEGORY_SOUND_MAP[cat]) return CATEGORY_SOUND_MAP[cat];
    return getSubcategoryMeta(cat)?.soundType || 'excavator';
  }
  const cleanCat = String(categoryOrMachine || '').trim();
  if (CATEGORY_SOUND_MAP[cleanCat]) return CATEGORY_SOUND_MAP[cleanCat];
  return getSubcategoryMeta(cleanCat)?.soundType || 'excavator';
}

let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === 'undefined') return null;
  const AudioCtx = window.AudioContext || window.webkitAudioContext;
  if (!AudioCtx) return null;
  if (!sharedAudioCtx || sharedAudioCtx.state === 'closed') {
    sharedAudioCtx = new AudioCtx();
  }
  if (sharedAudioCtx.state === 'suspended') {
    sharedAudioCtx.resume().catch(() => {});
  }
  return sharedAudioCtx;
}

function playTone(ctx, { type = 'sawtooth', freq = 180, endFreq = null, start = 0, duration = 0.25, gain = 0.16, filterFreq = 1200 }) {
  const t0 = ctx.currentTime + start;
  const t1 = t0 + duration;

  const osc = ctx.createOscillator();
  const filter = ctx.createBiquadFilter();
  const amp = ctx.createGain();

  osc.type = type;
  osc.frequency.setValueAtTime(freq, t0);
  if (endFreq && endFreq !== freq) {
    osc.frequency.exponentialRampToValueAtTime(Math.max(24, endFreq), t1);
  }

  filter.type = 'lowpass';
  filter.frequency.setValueAtTime(filterFreq, t0);

  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + Math.min(0.03, duration * 0.25));
  amp.gain.setValueAtTime(gain, Math.max(t0 + 0.03, t1 - 0.05));
  amp.gain.exponentialRampToValueAtTime(0.0001, t1);

  osc.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);

  osc.start(t0);
  osc.stop(t1 + 0.01);
}

function playDualHorn(ctx, { f1 = 220, f2 = 277, start = 0, duration = 0.28, gain = 0.14 }) {
  playTone(ctx, { type: 'sawtooth', freq: f1, start, duration, gain, filterFreq: 1400 });
  playTone(ctx, { type: 'triangle', freq: f2, start, duration, gain: gain * 0.9, filterFreq: 1600 });
}

function playNoiseBurst(ctx, { start = 0, duration = 0.22, gain = 0.08, bandFreq = 900 }) {
  const sampleCount = Math.max(1, Math.floor(ctx.sampleRate * duration));
  const buffer = ctx.createBuffer(1, sampleCount, ctx.sampleRate);
  const data = buffer.getChannelData(0);
  for (let i = 0; i < sampleCount; i++) {
    data[i] = Math.random() * 2 - 1;
  }

  const t0 = ctx.currentTime + start;
  const t1 = t0 + duration;

  const src = ctx.createBufferSource();
  src.buffer = buffer;

  const filter = ctx.createBiquadFilter();
  filter.type = 'bandpass';
  filter.frequency.setValueAtTime(bandFreq, t0);
  filter.Q.setValueAtTime(1.4, t0);

  const amp = ctx.createGain();
  amp.gain.setValueAtTime(0.0001, t0);
  amp.gain.exponentialRampToValueAtTime(gain, t0 + 0.025);
  amp.gain.exponentialRampToValueAtTime(0.0001, t1);

  src.connect(filter);
  filter.connect(amp);
  amp.connect(ctx.destination);

  src.start(t0);
  src.stop(t1 + 0.01);
}

/**
 * Prehrá hravý syntetizovaný zvuk motora a klaksónu prispôsobený pre konkrétny soundType stroja.
 */
export function playMachineSound(categoryOrMachine) {
  const ctx = getAudioContext();
  if (!ctx) return false;

  stopSpeaking();
  const soundType = getSoundTypeForCategory(categoryOrMachine);

  try {
    switch (soundType) {
      case 'excavator':
        // Bager: hlboký diesel + hydraulické zasyčanie ramena + dvojité zatrúbenie
        playTone(ctx, { type: 'sawtooth', freq: 62, endFreq: 86, start: 0, duration: 0.45, gain: 0.16, filterFreq: 380 });
        playNoiseBurst(ctx, { start: 0.18, duration: 0.22, gain: 0.08, bandFreq: 1600 });
        playDualHorn(ctx, { f1: 246, f2: 311, start: 0.44, duration: 0.18, gain: 0.13 });
        playDualHorn(ctx, { f1: 246, f2: 311, start: 0.67, duration: 0.26, gain: 0.14 });
        break;

      case 'loader':
        // Nakladač: svižné vytočenie motora + zdvih lyžice + klaksón
        playTone(ctx, { type: 'sawtooth', freq: 72, endFreq: 118, start: 0, duration: 0.38, gain: 0.15, filterFreq: 480 });
        playTone(ctx, { type: 'sine', freq: 290, endFreq: 460, start: 0.16, duration: 0.24, gain: 0.09, filterFreq: 1500 });
        playDualHorn(ctx, { f1: 277, f2: 349, start: 0.45, duration: 0.25, gain: 0.14 });
        break;

      case 'bulldozer':
        // Buldozér: ťažké pásové dunenie + mohutný nízky klaksón
        for (let i = 0; i < 4; i++) {
          playTone(ctx, { type: 'sawtooth', freq: 52 + (i % 2) * 8, start: i * 0.11, duration: 0.1, gain: 0.16, filterFreq: 320 });
        }
        playDualHorn(ctx, { f1: 165, f2: 208, start: 0.46, duration: 0.42, gain: 0.16 });
        break;

      case 'crane':
        // Žeriav: výstražné píp-píp + navijak + vzduchová trúba
        playTone(ctx, { type: 'square', freq: 880, start: 0, duration: 0.12, gain: 0.09, filterFreq: 2000 });
        playTone(ctx, { type: 'square', freq: 880, start: 0.18, duration: 0.12, gain: 0.09, filterFreq: 2000 });
        playTone(ctx, { type: 'triangle', freq: 340, endFreq: 520, start: 0.34, duration: 0.3, gain: 0.1, filterFreq: 1400 });
        playDualHorn(ctx, { f1: 220, f2: 277, start: 0.66, duration: 0.28, gain: 0.14 });
        break;

      case 'mixer':
        // Domiešavač: točenie bubna + veselá dvojitá trúba
        playTone(ctx, { type: 'sawtooth', freq: 68, endFreq: 78, start: 0, duration: 0.52, gain: 0.14, filterFreq: 360 });
        playNoiseBurst(ctx, { start: 0.05, duration: 0.42, gain: 0.06, bandFreq: 520 });
        playDualHorn(ctx, { f1: 262, f2: 330, start: 0.46, duration: 0.17, gain: 0.14 });
        playDualHorn(ctx, { f1: 294, f2: 370, start: 0.67, duration: 0.25, gain: 0.14 });
        break;

      case 'roller':
        // Valec: vibračné hutnenie + cestárska trúba
        for (let i = 0; i < 6; i++) {
          playTone(ctx, { type: 'triangle', freq: 74, start: i * 0.075, duration: 0.065, gain: 0.16, filterFreq: 340 });
        }
        playDualHorn(ctx, { f1: 233, f2: 294, start: 0.48, duration: 0.32, gain: 0.14 });
        break;

      case 'special':
        // Špeciálne stroje: dvojtónová majáková fanfára + pracovný agregát
        playTone(ctx, { type: 'sawtooth', freq: 82, endFreq: 110, start: 0, duration: 0.3, gain: 0.13, filterFreq: 520 });
        playDualHorn(ctx, { f1: 330, f2: 415, start: 0.26, duration: 0.2, gain: 0.13 });
        playDualHorn(ctx, { f1: 262, f2: 330, start: 0.48, duration: 0.26, gain: 0.13 });
        break;

      case 'dump-truck':
        // Sklápač: cúvací píp + odfúknutie vzduchových bŕzd + silný klaksón Tatry
        playTone(ctx, { type: 'square', freq: 960, start: 0, duration: 0.13, gain: 0.08, filterFreq: 2100 });
        playNoiseBurst(ctx, { start: 0.17, duration: 0.18, gain: 0.09, bandFreq: 2200 });
        playDualHorn(ctx, { f1: 185, f2: 233, start: 0.38, duration: 0.42, gain: 0.16 });
        break;

      case 'highway-truck':
        // Kamión: ikonická hlboká diaľničná vzduchová trúba TÚÚ-TÚÚÚÚ!
        playDualHorn(ctx, { f1: 155, f2: 196, start: 0, duration: 0.24, gain: 0.16 });
        playDualHorn(ctx, { f1: 155, f2: 196, start: 0.3, duration: 0.52, gain: 0.17 });
        break;

      case 'tanker':
        // Cisterna: hlboký motor + prečerpávanie + kamiónová trúba
        playTone(ctx, { type: 'sawtooth', freq: 64, endFreq: 80, start: 0, duration: 0.36, gain: 0.14, filterFreq: 400 });
        playNoiseBurst(ctx, { start: 0.12, duration: 0.24, gain: 0.06, bandFreq: 800 });
        playDualHorn(ctx, { f1: 175, f2: 220, start: 0.38, duration: 0.4, gain: 0.15 });
        break;

      case 'tow-truck':
        // Odťahovka: navijak + majákové pípnutie + klaksón
        playTone(ctx, { type: 'sawtooth', freq: 240, endFreq: 420, start: 0, duration: 0.28, gain: 0.1, filterFreq: 1300 });
        playDualHorn(ctx, { f1: 294, f2: 370, start: 0.3, duration: 0.18, gain: 0.13 });
        playDualHorn(ctx, { f1: 247, f2: 311, start: 0.51, duration: 0.26, gain: 0.14 });
        break;

      case 'forklift':
        // Vysokozdvižný vozík: elektrický zdvih + skladové píp-píp
        playTone(ctx, { type: 'sine', freq: 380, endFreq: 680, start: 0, duration: 0.36, gain: 0.11, filterFreq: 1800 });
        playTone(ctx, { type: 'triangle', freq: 523, start: 0.4, duration: 0.12, gain: 0.13, filterFreq: 1800 });
        playTone(ctx, { type: 'triangle', freq: 523, start: 0.56, duration: 0.16, gain: 0.13, filterFreq: 1800 });
        break;

      case 'tractor':
        // Traktor: rytmické bafkanie puf-puf-puf-puf + traktorová trúba
        for (let i = 0; i < 4; i++) {
          playTone(ctx, { type: 'sawtooth', freq: 58 + (i % 2) * 10, start: i * 0.11, duration: 0.085, gain: 0.16, filterFreq: 420 });
          playNoiseBurst(ctx, { start: i * 0.11, duration: 0.06, gain: 0.05, bandFreq: 650 });
        }
        playDualHorn(ctx, { f1: 233, f2: 294, start: 0.48, duration: 0.3, gain: 0.14 });
        break;

      case 'combine':
        // Kombajn: žacia lišta + hlboká poľná trúba
        playTone(ctx, { type: 'sawtooth', freq: 76, endFreq: 92, start: 0, duration: 0.48, gain: 0.14, filterFreq: 520 });
        playNoiseBurst(ctx, { start: 0.05, duration: 0.4, gain: 0.06, bandFreq: 1100 });
        playDualHorn(ctx, { f1: 196, f2: 247, start: 0.48, duration: 0.36, gain: 0.15 });
        break;

      case 'forestry':
        // Lesný stroj: silný motor v lese + hydraulická ruka + trúba
        playTone(ctx, { type: 'sawtooth', freq: 66, endFreq: 98, start: 0, duration: 0.38, gain: 0.15, filterFreq: 460 });
        playNoiseBurst(ctx, { start: 0.22, duration: 0.18, gain: 0.07, bandFreq: 1500 });
        playDualHorn(ctx, { f1: 220, f2: 277, start: 0.42, duration: 0.32, gain: 0.14 });
        break;

      case 'mower':
        // Kosačka: veselé bzučanie kosačky + hravé pípnutie
        playTone(ctx, { type: 'sawtooth', freq: 115, endFreq: 148, start: 0, duration: 0.44, gain: 0.12, filterFreq: 750 });
        playTone(ctx, { type: 'triangle', freq: 440, start: 0.46, duration: 0.14, gain: 0.12, filterFreq: 1800 });
        playTone(ctx, { type: 'triangle', freq: 554, start: 0.62, duration: 0.18, gain: 0.12, filterFreq: 1800 });
        break;

      case 'garbage-truck':
        // Smetiari: cúvacie píp-píp + hydraulické lisovanie + mestský klaksón
        playTone(ctx, { type: 'square', freq: 930, start: 0, duration: 0.11, gain: 0.08, filterFreq: 2000 });
        playTone(ctx, { type: 'square', freq: 930, start: 0.16, duration: 0.11, gain: 0.08, filterFreq: 2000 });
        playNoiseBurst(ctx, { start: 0.3, duration: 0.2, gain: 0.08, bandFreq: 1300 });
        playDualHorn(ctx, { f1: 247, f2: 311, start: 0.52, duration: 0.28, gain: 0.14 });
        break;

      case 'sweeper':
        // Zametacie auto: šušťanie kief a vody + veselé mestské zatrúbenie
        playNoiseBurst(ctx, { start: 0, duration: 0.38, gain: 0.08, bandFreq: 1850 });
        playDualHorn(ctx, { f1: 311, f2: 392, start: 0.36, duration: 0.16, gain: 0.13 });
        playDualHorn(ctx, { f1: 349, f2: 440, start: 0.55, duration: 0.22, gain: 0.13 });
        break;

      case 'snowplow':
        // Snežný pluh: hrnutie snehu radlicou + hlboká zimná trúba
        playNoiseBurst(ctx, { start: 0, duration: 0.34, gain: 0.08, bandFreq: 950 });
        playTone(ctx, { type: 'sawtooth', freq: 64, endFreq: 88, start: 0, duration: 0.36, gain: 0.14, filterFreq: 420 });
        playDualHorn(ctx, { f1: 185, f2: 233, start: 0.38, duration: 0.4, gain: 0.16 });
        break;

      case 'snowcat':
      default:
        // Ratrak: svišťanie pásov na svahu + horská trúba
        playTone(ctx, { type: 'sawtooth', freq: 78, endFreq: 124, start: 0, duration: 0.4, gain: 0.13, filterFreq: 640 });
        playTone(ctx, { type: 'sine', freq: 420, endFreq: 620, start: 0.08, duration: 0.32, gain: 0.07, filterFreq: 1600 });
        playDualHorn(ctx, { f1: 262, f2: 330, start: 0.44, duration: 0.32, gain: 0.14 });
        break;
    }
    return true;
  } catch {
    return false;
  }
}

function pickSlovakVoice(synth) {
  try {
    const voices = synth.getVoices?.() || [];
    if (!voices.length) return null;
    return (
      voices.find((v) => /^sk(-SK)?$/i.test(v.lang)) ||
      voices.find((v) => (v.lang || '').toLowerCase().startsWith('sk')) ||
      voices.find((v) => (v.lang || '').toLowerCase().startsWith('cs')) ||
      null
    );
  } catch {
    return null;
  }
}

export function isSpeaking() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return false;
  try {
    return Boolean(window.speechSynthesis.speaking);
  } catch {
    return false;
  }
}

export function stopSpeaking() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore unsupported environments
  }
}

export function speakSlovakHint(text, { onEnd } = {}) {
  const clean = String(text || '').trim();
  if (!clean || typeof window === 'undefined' || !('speechSynthesis' in window)) {
    return false;
  }

  try {
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(clean);
    utterance.lang = 'sk-SK';
    utterance.rate = 0.94;
    utterance.pitch = 1.05;
    utterance.volume = 1;

    const voice = pickSlovakVoice(synth);
    if (voice) {
      utterance.voice = voice;
    }

    if (typeof onEnd === 'function') {
      utterance.onend = () => onEnd();
      utterance.onerror = () => onEnd();
    }

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}

/**
 * Prečíta dieťaťu milé rozprávanie o vybranom stroji z jeho karty.
 */
export function speakMachineStory(machine, { onEnd } = {}) {
  if (!machine) return false;
  const name = (machine.exactName || machine.name || 'Pracovný stroj').trim();
  const cat = (machine.category || '').trim();
  const shortDesc = (machine.shortDescription || machine.subtitle || '').trim();
  const detailedDesc = (machine.detailedDescription || machine.funFact || '').trim();

  const parts = [`Toto je ${name}.`];
  if (cat) {
    parts.push(`Patrí medzi ${cat.toLowerCase()}.`);
  }
  if (shortDesc) {
    parts.push(shortDesc);
  }
  if (detailedDesc && detailedDesc !== shortDesc) {
    parts.push(detailedDesc);
  }

  return speakSlovakHint(parts.join(' '), { onEnd });
}
