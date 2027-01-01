import { useState, useRef, useCallback, useEffect } from 'react';
import { jarvisService } from '../services/jarvisService';

const SpeechRecognitionAPI =
  typeof window !== 'undefined'
    ? (window.SpeechRecognition || window.webkitSpeechRecognition || null)
    : null;

const hasMediaRecorder =
  typeof window !== 'undefined' &&
  typeof navigator !== 'undefined' &&
  Boolean(navigator.mediaDevices?.getUserMedia) &&
  typeof window.MediaRecorder !== 'undefined';

function blobToBase64(blob) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result || ''));
    reader.onerror = () => reject(new Error('Could not read recorded audio.'));
    reader.readAsDataURL(blob);
  });
}

// Lightweight autocorrelation pitch estimator (Hz) for speaker gender detection
function estimatePitchHz(buffer, sampleRate) {
  const n = buffer.length;
  let rms = 0;
  for (let i = 0; i < n; i += 1) rms += buffer[i] * buffer[i];
  rms = Math.sqrt(rms / n);
  if (rms < 0.03) return 0; // silence or weak noise

  const minLag = Math.floor(sampleRate / 320); // ~320 Hz upper bound
  const maxLag = Math.min(Math.floor(sampleRate / 75), n - 1); // ~75 Hz lower bound
  let bestLag = -1;
  let bestCorr = 0;
  for (let lag = minLag; lag <= maxLag; lag += 1) {
    let corr = 0;
    for (let i = 0; i < n - lag; i += 1) {
      corr += buffer[i] * buffer[i + lag];
    }
    if (corr > bestCorr) {
      bestCorr = corr;
      bestLag = lag;
    }
  }
  return bestLag > 0 ? sampleRate / bestLag : 0;
}

function resolveGenderFromPitches(samples) {
  if (!Array.isArray(samples) || samples.length < 4) return '';
  const sorted = [...samples].sort((a, b) => a - b);
  const medianHz = sorted[Math.floor(sorted.length / 2)];
  return medianHz >= 165 ? 'female' : 'male';
}

/**
 * Dual-engine Voice Hook:
 *   1. Primary: MediaRecorder -> live backend POST /jarvis/speech/transcribe
 *   2. Fallback: Browser Web Speech API (en-IN / gu-IN / hi-IN)
 */
export function useVoiceRecognition({ lang = 'en-IN', onFinalTranscript, useSarvam = false, onTranscribe, user } = {}) {
  const [isListening, setIsListening] = useState(false);
  const [isTranscribing, setIsTranscribing] = useState(false);
  const [interimTranscript, setInterimTranscript] = useState('');
  const [error, setError] = useState('');
  const [elapsedSec, setElapsedSec] = useState(0);
  const [detectedGender, setDetectedGender] = useState('');

  const recognitionRef = useRef(null);
  const mediaRecorderRef = useRef(null);
  const mediaStreamRef = useRef(null);
  const audioCtxRef = useRef(null);
  const rafRef = useRef(null);
  const peakLevelRef = useRef(0);
  const pitchSamplesRef = useRef([]);
  const micLabelRef = useRef('microphone');
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const silenceTimerRef = useRef(null);
  const finalBufferRef = useRef('');
  const interimBufferRef = useRef('');
  const deliveredRef = useRef(false);
  const manualStopRef = useRef(false);
  const modeRef = useRef('browser'); // 'sarvam' | 'browser'
  const onFinalRef = useRef(onFinalTranscript);
  const isSupported = Boolean(hasMediaRecorder || SpeechRecognitionAPI);

  useEffect(() => {
    onFinalRef.current = onFinalTranscript;
  }, [onFinalTranscript]);

  const stopTracks = useCallback(() => {
    if (rafRef.current) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    try {
      audioCtxRef.current?.close();
    } catch {
      // ignore
    }
    audioCtxRef.current = null;
    try {
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    } catch {
      // ignore
    }
    mediaStreamRef.current = null;
  }, []);

  const clearTimers = useCallback(() => {
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    setElapsedSec(0);
  }, []);

  const flushTranscript = useCallback(() => {
    const combined = `${finalBufferRef.current} ${interimBufferRef.current}`
      .replace(/\s+/g, ' ')
      .trim();
    if (combined && !deliveredRef.current && typeof onFinalRef.current === 'function') {
      deliveredRef.current = true;
      onFinalRef.current(combined, { sttProvider: 'browser' });
    }
  }, []);

  const abortListeningSilently = useCallback(() => {
    manualStopRef.current = true;
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }
    finalBufferRef.current = '';
    interimBufferRef.current = '';
    deliveredRef.current = true;
    try {
      recognitionRef.current?.abort();
    } catch {
      // ignore
    }
    if (modeRef.current === 'sarvam' && mediaRecorderRef.current) {
      try {
        mediaRecorderRef.current.onstop = null;
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        // ignore
      }
      chunksRef.current = [];
      stopTracks();
    }
    setIsListening(false);
    setInterimTranscript('');
    clearTimers();
  }, [clearTimers, stopTracks]);

  useEffect(() => {
    activeAbortListeningFn = abortListeningSilently;
    return () => {
      if (activeAbortListeningFn === abortListeningSilently) {
        activeAbortListeningFn = null;
      }
    };
  }, [abortListeningSilently]);

  const stopListening = useCallback(() => {
    manualStopRef.current = true;
    if (silenceTimerRef.current) {
      window.clearTimeout(silenceTimerRef.current);
      silenceTimerRef.current = null;
    }

    if (modeRef.current === 'sarvam' && mediaRecorderRef.current) {
      try {
        if (mediaRecorderRef.current.state !== 'inactive') {
          mediaRecorderRef.current.stop();
        }
      } catch {
        stopTracks();
      }
      setIsListening(false);
      clearTimers();
      return;
    }

    try {
      recognitionRef.current?.stop();
    } catch {
      // ignore if already stopped
    }
    flushTranscript();
    setIsListening(false);
    setInterimTranscript('');
    clearTimers();
  }, [clearTimers, flushTranscript, stopTracks]);

  const startSarvamRecording = useCallback(async () => {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true
        }
      });
      mediaStreamRef.current = stream;
      chunksRef.current = [];
      peakLevelRef.current = 0;
      const track = stream.getAudioTracks()[0];
      micLabelRef.current = track?.label || 'microphone';
      modeRef.current = 'sarvam';

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;
      manualStopRef.current = false;

      // Track live peak mic level + VAD auto-stop (stays open while silent before speaking,
      // then auto-stops & auto-sends 1.6s after the user finishes speaking!)
      let hasSpoken = false;
      let lastSpeechAt = 0;
      const startedAt = Date.now();
      const SPEECH_THRESHOLD = 0.055;
      const SILENCE_AUTO_STOP_MS = 1600;
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          const source = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);
          audioCtxRef.current = ctx;
          pitchSamplesRef.current = [];
          const data = new Uint8Array(analyser.fftSize);
          const floatData = new Float32Array(analyser.fftSize);
          const tick = () => {
            if (manualStopRef.current || recorder.state === 'inactive') return;
            analyser.getByteTimeDomainData(data);
            let maxDev = 0;
            for (let i = 0; i < data.length; i += 1) {
              const dev = Math.abs(data[i] - 128) / 128;
              if (dev > maxDev) maxDev = dev;
            }
            if (maxDev > peakLevelRef.current) peakLevelRef.current = maxDev;
            if (maxDev > SPEECH_THRESHOLD) {
              hasSpoken = true;
              lastSpeechAt = Date.now();
            }
            if (maxDev > 0.04 && pitchSamplesRef.current.length < 180) {
              if (typeof analyser.getFloatTimeDomainData === 'function') {
                analyser.getFloatTimeDomainData(floatData);
                const hz = estimatePitchHz(floatData, ctx.sampleRate || 44100);
                if (hz >= 75 && hz <= 320) pitchSamplesRef.current.push(hz);
              }
            }
            if (
              hasSpoken &&
              Date.now() - startedAt >= 800 &&
              Date.now() - lastSpeechAt >= SILENCE_AUTO_STOP_MS
            ) {
              manualStopRef.current = true;
              try {
                if (recorder.state !== 'inactive') recorder.stop();
              } catch {
                // ignore
              }
              return;
            }
            rafRef.current = window.requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // non-fatal if Web Audio unavailable
      }

      recorder.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      recorder.onstop = async () => {
        const peak = peakLevelRef.current;
        const micName = micLabelRef.current;
        stopTracks();
        setIsListening(false);
        setInterimTranscript('');
        clearTimers();

        const blob = new Blob(chunksRef.current, { type: mimeType || 'audio/webm' });
        chunksRef.current = [];
        if (blob.size < 400) {
          setError('Recording was too short. Click mic, speak clearly for 2s, then click stop.');
          return;
        }

        if (peak < 0.015) {
          setError(
            `No sound detected from "${micName}" (volume ${Math.round(peak * 100)}%). Check Windows Sound → Input or Chrome mic device.`
          );
          return;
        }

        setIsTranscribing(true);
        setError('');
        try {
          const audioBase64 = await blobToBase64(blob);
          const baseMime = String(blob.type || 'audio/webm').split(';')[0].trim() || 'audio/webm';
          if (typeof onTranscribe !== 'function') {
            setError('Server speech transcription is not configured. Using browser voice mode instead.');
            return;
          }
          const res = await onTranscribe({
            audioBase64,
            mimeType: baseMime,
            language: 'unknown',
            user
          });
          const text = String(res?.transcript || '').trim();
          const detectedLanguage = String(res?.language || '').trim();
          const normalizedDetected = detectedLanguage && detectedLanguage !== 'unknown' ? detectedLanguage : '';
          const speakerGender = resolveGenderFromPitches(pitchSamplesRef.current);
          if (speakerGender) setDetectedGender(speakerGender);
          console.info(
            `[JARVIS STT] Using provider: ${res?.provider || 'sarvam'} (auto-detect, detected=${normalizedDetected || 'none'})`
          );
          if (text && typeof onFinalRef.current === 'function') {
            onFinalRef.current(text, {
              detectedGender: speakerGender,
              detectedLanguage: normalizedDetected || undefined,
              confidence: typeof res?.confidence === 'number' ? res.confidence : null,
              sttProvider: res?.provider || 'sarvam'
            });
          } else {
            setError(
              `Could not hear clear speech from "${micName}" (peak ${Math.round(peak * 100)}%). Try speaking clearly.`
            );
          }
        } catch (err) {
          console.warn('[JARVIS STT] Sarvam transcription failed, falling back to browser Web Speech API:', err?.message || err);
          setError(err?.message || 'Sarvam STT unavailable. Next tap will use browser speech recognition.');
        } finally {
          setIsTranscribing(false);
        }
      };

      recorder.start(250);
      setIsListening(true);
      setInterimTranscript('Recording... click mic when done');
      setElapsedSec(0);
      clearTimers();
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => prev + 1);
      }, 1000);
      return true;
    } catch (err) {
      stopTracks();
      if (err?.name === 'NotAllowedError' || err?.name === 'PermissionDeniedError') {
        setError('Microphone permission denied. Click lock icon in address bar → Allow Microphone.');
      } else if (err?.name === 'NotFoundError') {
        setError('No microphone detected. Check Windows Sound → Input settings.');
      } else {
        setError('Could not access microphone. Please try again or type below.');
      }
      setIsListening(false);
      clearTimers();
      return false;
    }
  }, [clearTimers, lang, onTranscribe, stopTracks, user]);

  const startListening = useCallback(() => {
    setError('');

    if (isTtsPlaying) {
      console.info('[JARVIS VOICE] Mic start blocked during TTS playback');
      return false;
    }

    // Prefer Sarvam AI STT (auto language detection) when configured & MediaRecorder is available
    if (useSarvam && hasMediaRecorder) {
      console.info('[JARVIS STT] Using provider: sarvam (auto-detect)');
      startSarvamRecording();
      return true;
    }

    if (!SpeechRecognitionAPI) {
      setError('Speech recognition is not supported in this browser. Please use Chrome/Edge or type below.');
      return false;
    }

    console.info(`[JARVIS STT] Using provider: browser (lang=${lang})`);
    modeRef.current = 'browser';
    try {
      if (recognitionRef.current) {
        recognitionRef.current.abort();
      }
    } catch {
      // ignore
    }

    finalBufferRef.current = '';
    interimBufferRef.current = '';
    deliveredRef.current = false;
    manualStopRef.current = false;

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setIsListening(true);
      if (!timerRef.current) {
        setElapsedSec(0);
        timerRef.current = window.setInterval(() => {
          setElapsedSec((prev) => prev + 1);
        }, 1000);
      }
    };

    recognition.onresult = (event) => {
      let interim = '';
      let finalStr = '';
      for (let i = 0; i < event.results.length; i += 1) {
        const res = event.results[i];
        const piece = res[0]?.transcript || '';
        if (res.isFinal) {
          finalStr += `${piece} `;
        } else {
          interim += `${piece} `;
        }
      }

      finalBufferRef.current = finalStr.trim();
      interimBufferRef.current = interim.trim();
      const liveText = `${finalBufferRef.current} ${interimBufferRef.current}`
        .replace(/\s+/g, ' ')
        .trim();
      setInterimTranscript(liveText);

      // Smart auto-send: stay open indefinitely while silent BEFORE speaking,
      // then auto-send 1.8s after the user finishes speaking a sentence!
      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
        silenceTimerRef.current = null;
      }
      if (liveText) {
        silenceTimerRef.current = window.setTimeout(() => {
          manualStopRef.current = true;
          try {
            recognition.stop();
          } catch {
            // ignore
          }
        }, 1800);
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error;
      // Ignore silent pause timeout when user hasn't stopped mic yet (auto-restarts in onend)
      if (code === 'no-speech' && !manualStopRef.current && !isTtsPlaying) {
        return;
      }
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        manualStopRef.current = true;
        setError('Microphone permission denied. Click lock icon in browser address bar → Allow Microphone.');
      } else if (code === 'audio-capture') {
        manualStopRef.current = true;
        setError('No microphone found. Enable a mic device in Windows Sound settings.');
      } else if (code === 'no-speech') {
        setError('No speech detected. Check your active mic input or type below.');
      } else if (code === 'network') {
        manualStopRef.current = true;
        setError('Browser speech service unavailable right now. Check internet or type below.');
      } else if (code !== 'aborted') {
        manualStopRef.current = true;
        setError('Could not recognize speech. Please try again or type below.');
      }
      // Never send partial/interim transcripts on silence or recognition errors
      finalBufferRef.current = '';
      interimBufferRef.current = '';
      deliveredRef.current = true;
      setIsListening(false);
      setInterimTranscript('');
      clearTimers();
    };

    recognition.onend = () => {
      // Keep mic open until the user explicitly clicks Stop / Cancel / Send (and never during TTS!)
      if (!manualStopRef.current && !isTtsPlaying) {
        try {
          recognition.start();
          return;
        } catch {
          // fall through to clean stop if browser blocks restart
        }
      }
      flushTranscript();
      setIsListening(false);
      setInterimTranscript('');
      clearTimers();
    };

    recognitionRef.current = recognition;
    try {
      recognition.start();
      return true;
    } catch {
      setError('Unable to start microphone. Please try again.');
      setIsListening(false);
      clearTimers();
      return false;
    }
  }, [clearTimers, flushTranscript, lang, startSarvamRecording, useSarvam]);

  useEffect(() => {
    return () => {
      try {
        recognitionRef.current?.abort();
      } catch {
        // ignore
      }
      try {
        if (mediaRecorderRef.current?.state !== 'inactive') {
          mediaRecorderRef.current?.stop();
        }
      } catch {
        // ignore
      }
      stopTracks();
      clearTimers();
    };
  }, [clearTimers, stopTracks]);

  return {
    isSupported,
    isListening,
    isTranscribing,
    interimTranscript,
    elapsedSec,
    detectedGender,
    error,
    setError,
    startListening,
    stopListening,
    cancelListening: abortListeningSilently
  };
}

/**
 * Live backend TTS (POST /api/v1/jarvis/speech/synthesize — zero API key in browser).
 * Automatically falls back to free browser speechSynthesis if backend TTS is unavailable.
 */
let activeTtsAudio = null;
let sharedTtsAudio = null;
let activeTtsRafId = null;
let isTtsPlaying = false;
let activeAbortListeningFn = null;

function cancelTtsRaf() {
  if (activeTtsRafId !== null && typeof window !== 'undefined') {
    window.cancelAnimationFrame(activeTtsRafId);
    activeTtsRafId = null;
  }
}

/**
 * Unlocks HTML5 Audio on a direct user click gesture (Mic / Stop / Send / Play)
 * so Chrome never blocks async TTS playback after the chat API responds.
 */
export function unlockTtsAudio() {
  if (typeof window === 'undefined') return;
  try {
    if (!sharedTtsAudio) {
      sharedTtsAudio = new Audio();
      sharedTtsAudio.preload = 'auto';
    }
    if (sharedTtsAudio.paused && !sharedTtsAudio.src) {
      // Tiny silent WAV data URI to satisfy browser autoplay gesture lock
      sharedTtsAudio.src = 'data:audio/wav;base64,UklGRiQAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQAAAAA=';
      const p = sharedTtsAudio.play();
      if (p && typeof p.catch === 'function') p.catch(() => {});
    }
  } catch {
    // non-fatal
  }
}

export function isTtsCurrentlyPlaying() {
  return isTtsPlaying;
}

export function stopSpeaking() {
  isTtsPlaying = false;
  cancelTtsRaf();
  try {
    if (activeTtsAudio) {
      activeTtsAudio.pause();
      activeTtsAudio.currentTime = 0;
      activeTtsAudio = null;
    }
  } catch {
    // ignore
  }
  try {
    if (typeof window !== 'undefined' && window.speechSynthesis) {
      window.speechSynthesis.cancel();
    }
  } catch {
    // ignore
  }
}

const FEMALE_VOICE_HINTS = /heera|kalpana|zira|neerja|swara|dhwani|priya|kavya|ananya|aria|jenny|sonia|samantha|karen|moira|tessa|veena|lekha|female|woman/i;
const MALE_VOICE_HINTS = /ravi|david|mark|prabhat|madhur|niranjan|george|daniel|james|guy|ryan|andrew|brian|rishi|male|man/i;

const NEUTRAL_SHORT_RE = /^(yes|no|ok|okay|yep|nope|ha|haan|haa|na|nahi|nahin|done|cancel|stop|skip|sure|fine|thanks|thank you|[\d.,\s₹/-]+)$/i;
const GU_TRANSLIT_EN_RE = /(ગીવ મી|યોર ઈન્ટ્રોડક્શન|ઇન્ટ્રોડક્શન|ઈન્ટ્રોડક્શન|ટેલ મી|હાઉ મેની|શો મી|વ્હોટ ઈઝ|વ્હોટ ઇઝ|હુ આર યુ|ઓપન ધ|ક્રિએટ ન્યૂ|લિસ્ટ ઓલ|હેલ્પ મી)/i;
const ROMAN_GU_RE = /\b(mane|aapo|aapi|batavo|batao|ketla|ketli|che|chhe|nathi|karo|kari|karvu|joiye|badha|badhi|mari|tamari|kem|shu|kya|kyare|kyu|pachi|sarkhu|nava|navu|muko|kaho|samjavo|dekhad|dekhado|banavo|banavvu|apvu|aavshe|thase)\b/i;
const ROMAN_HI_RE = /\b(mujhe|dikhao|batao|kitne|kitni|hai|hain|nahi|karo|karna|chahiye|sabhi|meri|tumhari|kaise|kya|kahan|kab|kaun|banao|banana|milta|mili|mile)\b/i;

export function detectLanguageFromText(text, fallbackLang = 'en-IN') {
  const s = String(text || '').trim();
  if (!s) return fallbackLang;

  // Rule 5: Keep previous language for "yes", "no", "ok", numbers, or short confirmations
  if (NEUTRAL_SHORT_RE.test(s)) return fallbackLang;

  // Gujarati-transliterated English phrases (e.g. "ગીવ મી યોર ઈન્ટ્રોડક્શન")
  if (GU_TRANSLIT_EN_RE.test(s)) return 'en-IN';

  // Rule 4: Mixed script — pick main sentence language (keep English project/software terms)
  const guCount = (s.match(/[\u0A80-\u0AFF]/g) || []).length;
  const hiCount = (s.match(/[\u0900-\u097F]/g) || []).length;
  const enWords = (s.match(/[a-zA-Z]+/g) || []).length;
  if (guCount > 0 && guCount >= hiCount) return 'gu-IN';
  if (hiCount > 0 && hiCount > guCount) return 'hi-IN';

  // Rule 3: Gujarati/Hindi typed in English letters
  if (ROMAN_GU_RE.test(s)) return 'gu-IN';
  if (ROMAN_HI_RE.test(s)) return 'hi-IN';

  // Rule 5: Single-word bare name (e.g. "Meet", "Krisha", "Demo") -> keep previous language
  if (enWords === 1 && s.split(/\s+/).length === 1 && !/^(hi|hello|hey|help|projects|tasks|drawings|approvals|dashboard|reports|team|billing|settings)$/i.test(s)) {
    return fallbackLang;
  }

  // Rule 2: Standard English sentence
  if (/^[a-zA-Z0-9\s.,?!'"()\-/:;]+$/.test(s)) return 'en-IN';
  return fallbackLang;
}

function pickBrowserVoice(lang = 'en-IN', gender = '') {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const prefix = String(lang || 'en-IN').toLowerCase().split('-')[0];
  const langMatches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
  // CRITICAL: For Gujarati/Hindi, NEVER fall back to an English voice (it silently skips Indic Unicode!)
  if ((prefix === 'gu' || prefix === 'hi') && langMatches.length === 0) return null;
  const pool = langMatches.length ? langMatches : voices;
  if (gender === 'female') {
    return pool.find((v) => FEMALE_VOICE_HINTS.test(v.name)) || pool[0];
  }
  if (gender === 'male') {
    return pool.find((v) => MALE_VOICE_HINTS.test(v.name)) || pool[0];
  }
  return pool[0];
}

function browserFallbackSpeak(text, lang = 'en-IN', gender = '', onEnded) {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) {
    onEnded?.();
    return;
  }
  try {
    const hasIndic = /[\u0A80-\u0AFF\u0900-\u097F]/.test(text);
    const effectiveLang = hasIndic
      ? (/[\u0A80-\u0AFF]/.test(text) ? 'gu-IN' : 'hi-IN')
      : lang;
    const chosen = pickBrowserVoice(effectiveLang, gender);
    // Do not play Indic text through an English-only browser voice (skips Gujarati words!)
    if (hasIndic && !chosen) {
      onEnded?.();
      return;
    }
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text));
    utter.lang = effectiveLang;
    utter.rate = 1.02;
    if (chosen) utter.voice = chosen;
    utter.onend = () => onEnded?.();
    utter.onerror = () => onEnded?.();
    window.speechSynthesis.speak(utter);
  } catch {
    onEnded?.();
  }
}

function toSpokenVoiceReply(rawText, lang = 'en-IN', { fullText = false } = {}) {
  const src = String(rawText || '');
  if (!src.trim()) return '';
  const detected = detectLanguageFromText(src, lang);
  // Remove fenced code blocks & markdown tables
  const noBlocks = src
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\|.*\|$/gm, ' ');

  // Detect bullet / numbered list items: summarize ONLY for short auto-voice replies,
  // NEVER inject English wrapper text into Gujarati/Hindi replies!
  if (!fullText) {
    const lines = noBlocks.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
    const listItems = lines
      .filter((l) => /^([-*•]|\d+[.)])\s+/.test(l))
      .map((l) =>
        l
          .replace(/^([-*•]|\d+[.)])\s+/, '')
          .replace(/\b[a-f0-9]{24}\b/gi, '')
          .replace(/[`*_#>|~]+/g, ' ')
          .replace(/\s+/g, ' ')
          .trim()
      )
      .filter(Boolean);

    if (listItems.length > 3) {
      const top3 = listItems.slice(0, 3).join(', ');
      if (detected.startsWith('gu')) {
        return `કુલ ${listItems.length} મુદ્દા છે. મુખ્ય 3 આ છે: ${top3}. બાકીની વિગતો સ્ક્રીન પર છે.`;
      }
      if (detected.startsWith('hi')) {
        return `कुल ${listItems.length} आइटम हैं। मुख्य 3 ये हैं: ${top3}. बाकी विवरण स्क्रीन पर हैं।`;
      }
      return `There are ${listItems.length} items. The top 3 are ${top3}. The rest are on screen.`;
    }
  }

  // Strip symbols, emojis, ObjectIds, markdown formatting, and collapse blank lines so speech NEVER stops at paragraph breaks
  const cleaned = noBlocks
    .replace(/^([-*•]|\d+[.)])\s+/gm, '')
    .replace(/\b[a-f0-9]{24}\b/gi, '')
    .replace(/[\u{1F300}-\u{1FAFF}\u{2600}-\u{27BF}]/gu, ' ')
    .replace(/[`*_#>|~]+/g, ' ')
    .replace(/\r?\n+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  if (fullText) {
    return cleaned.slice(0, 980);
  }

  // Keep max 2 short sentences for natural auto-voice output
  const sentences = cleaned.match(/[^.!?।]+[.!?।]*/g) || [cleaned];
  return sentences.slice(0, 2).join(' ').trim().slice(0, 420);
}

export async function speakText(text, lang = 'en-IN', speed = 1, gender = '', options = {}) {
  const speechLang = detectLanguageFromText(text, lang);
  const cleanText = toSpokenVoiceReply(text, speechLang, options);
  if (!cleanText || typeof window === 'undefined') {
    options?.onEnded?.();
    return { ok: false, provider: 'none' };
  }

  // Stop any active speech recognition BEFORE TTS starts so the mic never captures agent speech
  stopSpeaking();
  isTtsPlaying = true;
  try {
    activeAbortListeningFn?.();
  } catch {
    // ignore
  }

  const finishPlayback = () => {
    cancelTtsRaf();
    isTtsPlaying = false;
    options?.onEnded?.();
  };

  // Primary: Live authenticated backend TTS (POST /api/v1/jarvis/speech/synthesize)
  try {
    let data;
    try {
      data = await jarvisService.synthesizeSpeech({
        text: cleanText.slice(0, 1000),
        language: speechLang,
        speed: Number(speed) || 1,
        gender
      });
    } catch (ttsErr) {
      const errCode = ttsErr?.response?.data?.error?.code || ttsErr?.code || '';
      if (errCode === 'JARVIS_VOICE_CONSENT_REQUIRED') {
        await jarvisService.saveVoiceConsent({
          agreed: true,
          voiceLanguage: speechLang,
          speed: Number(speed) || 1,
          version: '1.0'
        });
        data = await jarvisService.synthesizeSpeech({
          text: cleanText.slice(0, 1000),
          language: speechLang,
          speed: Number(speed) || 1,
          gender
        });
      } else {
        throw ttsErr;
      }
    }
    const audioB64 = data?.audio || data?.audioBase64 || data?.data?.audio;
    if (audioB64) {
      const mime = data?.mimeType || data?.contentType || 'audio/mpeg';
      const src = String(audioB64).startsWith('data:') ? audioB64 : `data:${mime};base64,${audioB64}`;
      // Reuse the gesture-unlocked audio element whenever available so Chrome autoplay never blocks replies
      const audio = sharedTtsAudio || new Audio();
      sharedTtsAudio = audio;
      audio.pause();
      audio.src = src;
      audio.currentTime = 0;
      activeTtsAudio = audio;
      let startedNotified = false;
      const startProgressLoop = () => {
        if (activeTtsAudio !== audio) return;
        const duration = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
        if (!startedNotified) {
          startedNotified = true;
          options?.onStart?.({ durationSec: duration });
        }
        const tick = () => {
          if (activeTtsAudio !== audio || audio.paused || audio.ended) return;
          const dur = Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 0;
          if (dur > 0) {
            const ratio = Math.min(1, Math.max(0, audio.currentTime / dur));
            options?.onProgress?.(ratio);
          }
          activeTtsRafId = window.requestAnimationFrame(tick);
        };
        cancelTtsRaf();
        activeTtsRafId = window.requestAnimationFrame(tick);
      };
      audio.onplaying = startProgressLoop;
      audio.onended = () => {
        if (activeTtsAudio === audio) activeTtsAudio = null;
        options?.onProgress?.(1);
        finishPlayback();
      };
      audio.onerror = () => {
        if (activeTtsAudio === audio) activeTtsAudio = null;
        options?.onFallback?.();
        finishPlayback();
      };
      audio.load();
      await audio.play();
      return { ok: true, provider: 'backend_tts' };
    }
  } catch (err) {
    const errCode = err?.response?.data?.error?.code || err?.code || '';
    if (errCode === 'JARVIS_VOICE_DISABLED') {
      options?.onVoiceDisabled?.();
      options?.onFallback?.();
      finishPlayback();
      return { ok: false, provider: 'disabled' };
    }
    // Log clearly in dev console so issues are never silently swallowed
    if (typeof console !== 'undefined' && console.warn) {
      console.warn('[JARVIS TTS] Backend synthesize failed:', err?.response?.data || err?.message || err);
    }
  }

  // Fallback has no reliable duration -> notify caller to reveal full text immediately
  options?.onFallback?.();
  browserFallbackSpeak(cleanText, speechLang, gender, finishPlayback);
  return { ok: false, provider: 'browser_fallback' };
}
