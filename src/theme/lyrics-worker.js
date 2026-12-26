// Transcribes a stretch of the song on this device with Whisper
// (transformers.js). The model is downloaded once and cached by the browser.
import { pipeline } from '@huggingface/transformers';

let asr = null;

self.onmessage = async (e) => {
  const { audio, language } = e.data;
  try {
    if (!asr) {
      const seen = new Map();
      asr = await pipeline('automatic-speech-recognition', 'Xenova/whisper-base', {
        dtype: 'q8',
        progress_callback: (p) => {
          if (p.status !== 'progress' || !p.total) return;
          seen.set(p.file, [p.loaded, p.total]);
          let loaded = 0, total = 0;
          for (const [l, t] of seen.values()) { loaded += l; total += t; }
          self.postMessage({ type: 'loading', p: loaded / total });
        },
      });
    }
    self.postMessage({ type: 'transcribing' });
    const out = await asr(audio, {
      chunk_length_s: 30,
      stride_length_s: 5,
      language,
      return_timestamps: true,
      task: language === 'english' ? 'transcribe' : 'translate',
    });
    const res = Array.isArray(out) ? out[0] : out;
    const lines = (res.chunks || []).map((c) => ({ t: c.timestamp[0] ?? 0, text: (c.text || '').trim() })).filter((c) => c.text);
    self.postMessage({ type: 'done', text: res.text || '', lines });
  } catch (err) {
    self.postMessage({ type: 'error', message: err?.message || String(err) });
  }
};
