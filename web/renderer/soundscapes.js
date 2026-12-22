/* Selah Soundscapes — pure Web Audio API synthesizer.
 * Three independently mixable layers: Ambient nature noise, Warm harmonic pad,
 * and stereo Binaural beats. Works completely offline in both Electron and preview.
 */
(function () {
  'use strict';

  let ctx = null;
  let master = null;
  let nodes = null;
  let activePreset = null;
  let playing = false;
  let timerHandle = null;
  let endsAt = 0;
  let durationMinutes = 30;
  let levels = { ambient: 65, pad: 45, beats: 30 };
  let beatHzOverride = null;
  const listeners = [];

  function notify() {
    const snap = getState();
    listeners.forEach(fn => { try { fn(snap); } catch (e) {} });
  }

  function ensureContext() {
    if (!ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return null;
      ctx = new AC();
      master = ctx.createGain();
      master.gain.value = 0.0001;
      master.connect(ctx.destination);
    }
    if (ctx.state === 'suspended') ctx.resume().catch(() => {});
    return ctx;
  }

  function makeNoiseBuffer(audioCtx, type) {
    const len = audioCtx.sampleRate * 4;
    const buf = audioCtx.createBuffer(2, len, audioCtx.sampleRate);
    for (let ch = 0; ch < 2; ch++) {
      const out = buf.getChannelData(ch);
      let last = 0;
      let b0 = 0, b1 = 0, b2 = 0;
      for (let i = 0; i < len; i++) {
        const white = Math.random() * 2 - 1;
        if (type === 'rain') {
          /* Pink-ish soft rain */
          b0 = 0.997 * b0 + white * 0.029;
          b1 = 0.985 * b1 + white * 0.032;
          b2 = 0.950 * b2 + white * 0.048;
          out[i] = (b0 + b1 + b2 + white * 0.015) * 0.65;
        } else {
          /* Warm brown noise for waves / pine wind */
          last = (last + 0.02 * white) / 1.02;
          out[i] = last * 2.8;
        }
      }
    }
    return buf;
  }

  function teardownNodes() {
    if (!nodes) return;
    try {
      nodes.sources.forEach(s => { try { s.stop(); } catch (e) {} });
      nodes.disconnect.forEach(n => { try { n.disconnect(); } catch (e) {} });
    } catch (e) {}
    nodes = null;
  }

  function buildGraph(preset) {
    const audioCtx = ensureContext();
    if (!audioCtx) return false;
    teardownNodes();

    const sources = [];
    const disconnect = [];

    /* 1. Ambient nature layer */
    const ambGain = audioCtx.createGain();
    ambGain.gain.value = (levels.ambient / 100) * 0.34;
    const noise = audioCtx.createBufferSource();
    noise.buffer = makeNoiseBuffer(audioCtx, preset.ambientType);
    noise.loop = true;

    const filter = audioCtx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = preset.ambientType === 'rain' ? 1900 : (preset.ambientType === 'waves' ? 520 : 760);
    filter.Q.value = 0.6;

    /* Subtle breathing swell for waves & wind */
    if (preset.ambientType !== 'rain') {
      const lfo = audioCtx.createOscillator();
      const lfoGain = audioCtx.createGain();
      lfo.frequency.value = preset.ambientType === 'waves' ? 0.11 : 0.07;
      lfoGain.gain.value = preset.ambientType === 'waves' ? 240 : 180;
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);
      lfo.start();
      sources.push(lfo);
      disconnect.push(lfo, lfoGain);
    }

    noise.connect(filter);
    filter.connect(ambGain);
    ambGain.connect(master);
    noise.start();
    sources.push(noise);
    disconnect.push(noise, filter, ambGain);

    /* 2. Warm harmonic pad layer */
    const padGain = audioCtx.createGain();
    padGain.gain.value = (levels.pad / 100) * 0.16;
    const padFilter = audioCtx.createBiquadFilter();
    padFilter.type = 'lowpass';
    padFilter.frequency.value = 680;
    padFilter.connect(padGain);
    padGain.connect(master);
    disconnect.push(padFilter, padGain);

    (preset.padNotes || [261.63, 329.63, 392.00]).forEach((freq, idx) => {
      const osc = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      osc.type = idx === 0 ? 'sine' : 'triangle';
      osc.frequency.value = freq * (idx === 0 ? 0.5 : 1);
      g.gain.value = idx === 0 ? 0.45 : 0.22;
      osc.connect(g);
      g.connect(padFilter);
      osc.start();
      sources.push(osc);
      disconnect.push(osc, g);
    });

    /* 3. Stereo binaural beat layer */
    const beatGain = audioCtx.createGain();
    beatGain.gain.value = (levels.beats / 100) * 0.11;
    beatGain.connect(master);
    disconnect.push(beatGain);

    const carrier = preset.carrierHz || 180;
    const hz = beatHzOverride != null ? beatHzOverride : (preset.beatHz || 10);

    const oscL = audioCtx.createOscillator();
    const oscR = audioCtx.createOscillator();
    oscL.type = 'sine';
    oscR.type = 'sine';
    oscL.frequency.value = carrier;
    oscR.frequency.value = carrier + hz;

    if (typeof audioCtx.createStereoPanner === 'function') {
      const panL = audioCtx.createStereoPanner();
      const panR = audioCtx.createStereoPanner();
      panL.pan.value = -0.85;
      panR.pan.value = 0.85;
      oscL.connect(panL); panL.connect(beatGain);
      oscR.connect(panR); panR.connect(beatGain);
      disconnect.push(panL, panR);
    } else {
      oscL.connect(beatGain);
      oscR.connect(beatGain);
    }
    oscL.start();
    oscR.start();
    sources.push(oscL, oscR);
    disconnect.push(oscL, oscR);

    nodes = { sources, disconnect, ambGain, padGain, beatGain, oscR, carrier };
    return true;
  }

  function scheduleTimer() {
    if (timerHandle) clearTimeout(timerHandle);
    timerHandle = null;
    if (!playing || !durationMinutes) { endsAt = 0; return; }
    endsAt = Date.now() + durationMinutes * 60000;
    timerHandle = setTimeout(() => stop(), durationMinutes * 60000);
  }

  function play(preset) {
    if (!preset) return;
    const switching = !activePreset || activePreset.id !== preset.id;
    activePreset = preset;
    if (switching && preset.defaults) {
      levels = Object.assign({}, preset.defaults);
      beatHzOverride = preset.beatHz;
    }
    if (!buildGraph(preset)) return;
    playing = true;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(0.85, now, 0.35);
    scheduleTimer();
    notify();
  }

  function pause() {
    if (!playing || !ctx || !master) return;
    playing = false;
    if (timerHandle) clearTimeout(timerHandle);
    timerHandle = null;
    endsAt = 0;
    const now = ctx.currentTime;
    master.gain.cancelScheduledValues(now);
    master.gain.setTargetAtTime(0.0001, now, 0.2);
    setTimeout(() => { if (!playing) teardownNodes(); }, 650);
    notify();
  }

  function stop() {
    pause();
  }

  function toggle(preset) {
    if (playing && activePreset && (!preset || preset.id === activePreset.id)) {
      pause();
    } else {
      play(preset || activePreset || (window.SelahBrowser && window.SelahBrowser.SOUNDSCAPES[0]));
    }
  }

  function setLevel(layer, value) {
    const v = Math.max(0, Math.min(100, Number(value) || 0));
    levels[layer] = v;
    if (nodes && ctx) {
      const now = ctx.currentTime;
      if (layer === 'ambient') nodes.ambGain.gain.setTargetAtTime((v / 100) * 0.34, now, 0.08);
      if (layer === 'pad') nodes.padGain.gain.setTargetAtTime((v / 100) * 0.16, now, 0.08);
      if (layer === 'beats') nodes.beatGain.gain.setTargetAtTime((v / 100) * 0.11, now, 0.08);
    }
    notify();
  }

  function setBeatHz(hz) {
    beatHzOverride = Math.max(2, Math.min(20, Number(hz) || 10));
    if (nodes && ctx && nodes.oscR) {
      nodes.oscR.frequency.setTargetAtTime(nodes.carrier + beatHzOverride, ctx.currentTime, 0.1);
    }
    notify();
  }

  function setDuration(minutes) {
    durationMinutes = Number(minutes) || 0;
    if (playing) scheduleTimer();
    notify();
  }

  function getState() {
    return {
      playing,
      preset: activePreset,
      levels: Object.assign({}, levels),
      beatHz: beatHzOverride != null ? beatHzOverride : (activePreset ? activePreset.beatHz : 10),
      durationMinutes,
      endsAt
    };
  }

  function subscribe(fn) {
    listeners.push(fn);
    return () => {
      const i = listeners.indexOf(fn);
      if (i >= 0) listeners.splice(i, 1);
    };
  }

  window.SelahSoundscapes = {
    play, pause, stop, toggle, setLevel, setBeatHz, setDuration, getState, subscribe
  };
})();
