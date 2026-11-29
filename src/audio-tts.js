/**
 * Gentle Slovak speech synthesis helper used exclusively to read child-friendly
 * retry hints and confirmation prompts aloud for a 3-year-old child.
 */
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

export function stopSpeaking() {
  if (typeof window === 'undefined' || !('speechSynthesis' in window)) return;
  try {
    window.speechSynthesis.cancel();
  } catch {
    // Ignore unsupported environments
  }
}

export function speakSlovakHint(text) {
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
    utterance.pitch = 1.06;
    utterance.volume = 1;

    const voice = pickSlovakVoice(synth);
    if (voice) {
      utterance.voice = voice;
    }

    synth.speak(utterance);
    return true;
  } catch {
    return false;
  }
}
