import { analyze } from './analyze.js';

self.onmessage = (e) => {
  const { mono, sampleRate } = e.data;
  try {
    const result = analyze(mono, sampleRate, (p) => self.postMessage({ type: 'progress', p }));
    self.postMessage({ type: 'done', result });
  } catch (err) {
    self.postMessage({ type: 'error', message: err.message || String(err) });
  }
};
