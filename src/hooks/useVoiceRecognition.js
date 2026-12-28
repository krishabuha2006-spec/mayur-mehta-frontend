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
 *   1. Primary: MediaRecorder -> agent-backend -> Sarvam AI Saaras v4 STT (bypasses Chrome no-speech bug!)
 *   2. Fallback: Browser Web Speech API (en-IN / gu-IN) when backend is offline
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
      onFinalRef.current(combined);
    }
  }, []);

  const stopListening = useCallback(() => {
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

      // Track live peak mic level so we can detect muted / wrong input devices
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
            analyser.getByteTimeDomainData(data);
            let maxDev = 0;
            for (let i = 0; i < data.length; i += 1) {
              const dev = Math.abs(data[i] - 128) / 128;
              if (dev > maxDev) maxDev = dev;
            }
            if (maxDev > peakLevelRef.current) peakLevelRef.current = maxDev;
            if (maxDev > 0.04 && pitchSamplesRef.current.length < 180) {
              if (typeof analyser.getFloatTimeDomainData === 'function') {
                analyser.getFloatTimeDomainData(floatData);
                const hz = estimatePitchHz(floatData, ctx.sampleRate || 44100);
                if (hz >= 75 && hz <= 320) pitchSamplesRef.current.push(hz);
              }
            }
            rafRef.current = window.requestAnimationFrame(tick);
          };
          tick();
        }
      } catch {
        // non-fatal if Web Audio unavailable
      }

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : '';
      const recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = recorder;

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
            language: lang,
            user
          });
          const text = String(res?.transcript || '').trim();
          const speakerGender = resolveGenderFromPitches(pitchSamplesRef.current);
          if (speakerGender) setDetectedGender(speakerGender);
          if (text && typeof onFinalRef.current === 'function') {
            onFinalRef.current(text, { detectedGender: speakerGender });
          } else {
            setError(
              `Could not hear clear speech from "${micName}" (peak ${Math.round(peak * 100)}%, lang ${lang}). Try speaking clearly or toggle EN/GU.`
            );
          }
        } catch (err) {
          setError(err?.message || 'Voice transcription failed. Please try again or type below.');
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
        setElapsedSec((prev) => {
          if (prev >= 14) {
            try {
              if (recorder.state !== 'inactive') recorder.stop();
            } catch {
              // ignore
            }
            return 15;
          }
          return prev + 1;
        });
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

    // Prefer Sarvam AI STT when backend is online & MediaRecorder is available
    if (useSarvam && hasMediaRecorder) {
      startSarvamRecording();
      return true;
    }

    if (!SpeechRecognitionAPI) {
      setError('Speech recognition is not supported in this browser. Please use Chrome/Edge or type below.');
      return false;
    }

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

    const recognition = new SpeechRecognitionAPI();
    recognition.lang = lang;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.maxAlternatives = 3;

    recognition.onstart = () => {
      setIsListening(true);
      setInterimTranscript('');
      setElapsedSec(0);
      clearTimers();
      timerRef.current = window.setInterval(() => {
        setElapsedSec((prev) => {
          if (prev >= 29) {
            try {
              recognition.stop();
            } catch {
              // ignore
            }
            return 30;
          }
          return prev + 1;
        });
      }, 1000);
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

      if (silenceTimerRef.current) {
        window.clearTimeout(silenceTimerRef.current);
      }
      if (liveText) {
        silenceTimerRef.current = window.setTimeout(() => {
          try {
            recognition.stop();
          } catch {
            // ignore
          }
        }, 2200);
      }
    };

    recognition.onerror = (event) => {
      const code = event?.error;
      if (code === 'not-allowed' || code === 'service-not-allowed') {
        setError('Microphone permission denied. Click lock icon in browser address bar → Allow Microphone.');
      } else if (code === 'audio-capture') {
        setError('No microphone found. Enable a mic device in Windows Sound settings.');
      } else if (code === 'no-speech') {
        const hasText = Boolean(`${finalBufferRef.current}${interimBufferRef.current}`.trim());
        if (!hasText) {
          setError('No speech detected. Check your active mic input or type below.');
        }
      } else if (code === 'network') {
        setError('Browser speech service unavailable right now. Check internet or type below.');
      } else if (code !== 'aborted') {
        setError('Could not recognize speech. Please try again or type below.');
      }
      flushTranscript();
      setIsListening(false);
      setInterimTranscript('');
      clearTimers();
    };

    recognition.onend = () => {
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
    stopListening
  };
}

/**
 * Server-side ElevenLabs Multilingual v2 TTS (via /api/assistant/tts proxy — zero API key in browser!).
 * Automatically falls back to free browser speechSynthesis if agent-backend is offline or fails.
 */
let activeTtsAudio = null;

export function stopSpeaking() {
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

function pickBrowserVoice(lang = 'en-IN', gender = '') {
  if (typeof window === 'undefined' || !window.speechSynthesis) return null;
  const voices = window.speechSynthesis.getVoices() || [];
  if (!voices.length) return null;
  const prefix = String(lang || 'en-IN').toLowerCase().split('-')[0];
  const langMatches = voices.filter((v) => String(v.lang || '').toLowerCase().startsWith(prefix));
  const pool = langMatches.length ? langMatches : voices;
  if (gender === 'female') {
    return pool.find((v) => FEMALE_VOICE_HINTS.test(v.name)) || voices.find((v) => FEMALE_VOICE_HINTS.test(v.name)) || pool[0];
  }
  if (gender === 'male') {
    return pool.find((v) => MALE_VOICE_HINTS.test(v.name)) || voices.find((v) => MALE_VOICE_HINTS.test(v.name)) || pool[0];
  }
  return pool[0];
}

function browserFallbackSpeak(text, lang = 'en-IN', gender = '') {
  if (typeof window === 'undefined' || !window.speechSynthesis || !text) return;
  try {
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(String(text));
    utter.lang = lang;
    utter.rate = 1.02;
    const chosen = pickBrowserVoice(lang, gender);
    if (chosen) utter.voice = chosen;
    window.speechSynthesis.speak(utter);
  } catch {
    // non-fatal
  }
}

function toSpokenVoiceReply(rawText) {
  const src = String(rawText || '');
  if (!src.trim()) return '';
  // Remove fenced code blocks & markdown tables
  const noBlocks = src
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/^\|.*\|$/gm, ' ');

  // Detect bullet / numbered list items: if > 3, summarize count + top 3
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
    return `There are ${listItems.length} items. The top 3 are ${top3}. The rest are on screen.`;
  }

  // Strip symbols, ObjectIds, markdown formatting
  const cleaned = noBlocks
    .replace(/\b[a-f0-9]{24}\b/gi, '')
    .replace(/[`*_#>|~]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  // Keep max 2 short sentences for natural spoken output
  const sentences = cleaned.match(/[^.!?।]+[.!?।]*/g) || [cleaned];
  return sentences.slice(0, 2).join(' ').trim().slice(0, 420);
}

export async function speakText(text, lang = 'en-IN', speed = 1, gender = '') {
  const cleanText = toSpokenVoiceReply(text);
  if (!cleanText || typeof window === 'undefined') return;

  stopSpeaking();

  // Primary: Live authenticated backend TTS (POST /api/v1/jarvis/speech/synthesize)
  try {
    const data = await jarvisService.synthesizeSpeech({
      text: cleanText.slice(0, 1000),
      language: lang,
      speed: Number(speed) || 1,
      gender
    });
    const audioB64 = data?.audio || data?.audioBase64 || data?.data?.audio;
    if (audioB64) {
      const mime = data?.mimeType || data?.contentType || 'audio/mpeg';
      const src = String(audioB64).startsWith('data:') ? audioB64 : `data:${mime};base64,${audioB64}`;
      const audio = new Audio(src);
      activeTtsAudio = audio;
      audio.onended = () => {
        if (activeTtsAudio === audio) activeTtsAudio = null;
      };
      await audio.play();
      return;
    }
  } catch {
    // Seamless fallback to free browser speechSynthesis if backend TTS is unavailable
  }

  browserFallbackSpeak(cleanText, lang, gender);
}
