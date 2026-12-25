/**
 * Sarvam AI Speech Services — per MERN_Voice_Assistant_Guide.pdf Section 8.8
 *   - STT: Saaras v4 (with safe fallback to saarika:v2.5)
 *   - TTS: Bulbul v3 (returns base64 WAV audio)
 */
const SARVAM_BASE = 'https://api.sarvam.ai';

function authHeaders(extra = {}) {
  const apiKey = String(process.env.SARVAM_API_KEY || '').trim();
  if (!apiKey) {
    const err = new Error('SARVAM_API_KEY is not configured in agent-backend/.env.');
    err.status = 503;
    throw err;
  }
  return {
    'api-subscription-key': apiKey,
    ...extra
  };
}

async function callSarvam(path, options) {
  const res = await fetch(`${SARVAM_BASE}${path}`, {
    ...options,
    signal: AbortSignal.timeout(30_000)
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const msg = data?.error?.message || data?.message || `Sarvam error ${res.status}`;
    const err = new Error(msg);
    err.status = res.status;
    throw err;
  }
  return data;
}

export async function speechToText(audioBuffer, mimeType = 'audio/webm', language = 'gu-IN') {
  // Sarvam rejects ";codecs=opus" suffixes — always pass the base MIME type
  const cleanMime = String(mimeType || 'audio/webm').split(';')[0].trim().toLowerCase() || 'audio/webm';
  const ext = cleanMime.includes('mp4') ? 'mp4' : cleanMime.includes('wav') ? 'wav' : cleanMime.includes('ogg') ? 'ogg' : 'webm';
  const langCode = ['gu-IN', 'en-IN', 'hi-IN'].includes(language) ? language : 'en-IN';

  const makeForm = (model) => {
    const form = new FormData();
    form.set('file', new Blob([audioBuffer], { type: cleanMime }), `voice.${ext}`);
    form.set('model', model);
    if (model === 'saaras:v4') form.set('mode', 'transcribe');
    form.set('language_code', langCode);
    return form;
  };

  try {
    const out = await callSarvam('/speech-to-text', {
      method: 'POST',
      headers: authHeaders(),
      body: makeForm('saaras:v4')
    });
    return { transcript: String(out.transcript || '').trim(), language: out.language_code || langCode, model: 'saaras:v4' };
  } catch {
    // Fallback to saarika:v2.5 if saaras:v4 isn't enabled on the key
    const out = await callSarvam('/speech-to-text', {
      method: 'POST',
      headers: authHeaders(),
      body: makeForm('saarika:v2.5')
    });
    return { transcript: String(out.transcript || '').trim(), language: out.language_code || langCode, model: 'saarika:v2.5' };
  }
}

export async function textToSpeech(text, language = 'en-IN') {
  const cleanText = String(text || '').trim().slice(0, 2500);
  if (!cleanText) {
    const err = new Error('Text is required for TTS.');
    err.status = 400;
    throw err;
  }
  const langCode = ['gu-IN', 'en-IN', 'hi-IN'].includes(language) ? language : 'en-IN';
  const out = await callSarvam('/text-to-speech', {
    method: 'POST',
    headers: authHeaders({ 'Content-Type': 'application/json' }),
    body: JSON.stringify({
      text: cleanText,
      target_language_code: langCode,
      model: 'bulbul:v3'
    })
  });
  return {
    audio: out?.audios?.[0] || '',
    language: langCode,
    model: 'bulbul:v3'
  };
}
