(function (global) {
  'use strict';

  const ChatStudio = (global.ChatStudio = global.ChatStudio || {});

  class AudioEngine {
    constructor() {
      this.ctx = null;
      this.masterGain = null;
      this.sfxGain = null;
      this.bgmGain = null;
      this.droneGain = null;
      this.streamDest = null;

      this.enabled = true;
      this.sfxVolume = 0.85;
      this.bgmVolume = 0.32;
      this.droneEnabled = false;

      this.bgmBuffer = null;
      this.bgmFileName = '';
      this.bgmSource = null;
      this.droneNodes = null;
      this.isBgmPlaying = false;
      this.noiseBuffer = null;
      this.softClipCurve = null;
    }

    ensureContext() {
      if (!this.ctx) {
        const AudioCtx = global.AudioContext || global.webkitAudioContext;
        if (!AudioCtx) {
          throw new Error('Bu tarayıcı Web Audio API desteklemiyor.');
        }
        this.ctx = new AudioCtx();

        this.masterGain = this.ctx.createGain();
        this.masterGain.gain.value = 1.0;

        this.sfxGain = this.ctx.createGain();
        this.sfxGain.gain.value = this.enabled ? this.sfxVolume : 0;

        this.bgmGain = this.ctx.createGain();
        this.bgmGain.gain.value = this.enabled ? this.bgmVolume : 0;

        this.droneGain = this.ctx.createGain();
        this.droneGain.gain.value = 0;

        // Nazik limiter/compressor ile kayıt sırasında klip oluşmasını önle
        const compressor = this.ctx.createDynamicsCompressor();
        compressor.threshold.value = -10;
        compressor.knee.value = 14;
        compressor.ratio.value = 5;
        compressor.attack.value = 0.004;
        compressor.release.value = 0.14;

        this.sfxGain.connect(compressor);
        this.bgmGain.connect(compressor);
        this.droneGain.connect(compressor);
        compressor.connect(this.masterGain);

        this.masterGain.connect(this.ctx.destination);
        this.streamDest = this.ctx.createMediaStreamDestination();
        this.masterGain.connect(this.streamDest);

        this.noiseBuffer = this._createNoiseBuffer(2.0);
        this.softClipCurve = this._createSoftClipCurve(2.2);
      }

      if (this.ctx.state === 'suspended') {
        this.ctx.resume().catch(() => {});
      }
      return this.ctx;
    }

    getOutputStream() {
      this.ensureContext();
      return this.streamDest.stream;
    }

    setEnabled(enabled) {
      this.enabled = Boolean(enabled);
      this._syncGains();
    }

    setSfxVolume(vol01) {
      this.sfxVolume = Math.max(0, Math.min(1, Number(vol01) || 0));
      this._syncGains();
    }

    setBgmVolume(vol01) {
      this.bgmVolume = Math.max(0, Math.min(1, Number(vol01) || 0));
      this._syncGains();
    }

    setDroneEnabled(on) {
      this.droneEnabled = Boolean(on);
      if (this.droneEnabled) {
        this.startDrone();
      } else {
        this.stopDrone();
      }
    }

    _syncGains() {
      if (!this.ctx) return;
      const now = this.ctx.currentTime;
      this.sfxGain.gain.setTargetAtTime(this.enabled ? this.sfxVolume : 0, now, 0.02);
      this.bgmGain.gain.setTargetAtTime(this.enabled ? this.bgmVolume : 0, now, 0.04);
      if (this.droneGain) {
        const target = this.enabled && this.droneEnabled ? Math.max(0.06, this.bgmVolume * 0.65) : 0;
        this.droneGain.gain.setTargetAtTime(target, now, 0.12);
      }
    }

    _createNoiseBuffer(seconds) {
      const sampleRate = this.ctx.sampleRate;
      const length = Math.floor(sampleRate * seconds);
      const buf = this.ctx.createBuffer(1, length, sampleRate);
      const data = buf.getChannelData(0);
      for (let i = 0; i < length; i++) {
        data[i] = Math.random() * 2 - 1;
      }
      return buf;
    }

    _createSoftClipCurve(amount) {
      const samples = 512;
      const curve = new Float32Array(samples);
      for (let i = 0; i < samples; i++) {
        const x = (i * 2) / samples - 1;
        curve[i] = Math.tanh(x * amount);
      }
      return curve;
    }

    /**
     * Gerçekçi gelen mesaj bildirim sesi (WhatsApp / iMessage karakterine uyarlanmış)
     */
    playIncoming(themeId = 'whatsapp') {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      const now = ctx.currentTime;

      if (themeId === 'imessage') {
        // Temiz camsı çift-üçlü iOS benzeri ping
        const notes = [
          { freq: 1174.66, start: 0, dur: 0.24, gain: 0.18 },
          { freq: 1567.98, start: 0.06, dur: 0.34, gain: 0.15 }
        ];
        notes.forEach((n) => {
          const osc = ctx.createOscillator();
          const harm = ctx.createOscillator();
          const g = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(n.freq, now + n.start);
          harm.type = 'triangle';
          harm.frequency.setValueAtTime(n.freq * 2, now + n.start);

          const hGain = ctx.createGain();
          hGain.gain.value = 0.08;

          g.gain.setValueAtTime(0.0001, now + n.start);
          g.gain.exponentialRampToValueAtTime(n.gain, now + n.start + 0.008);
          g.gain.exponentialRampToValueAtTime(0.0001, now + n.start + n.dur);

          osc.connect(g);
          harm.connect(hGain);
          hGain.connect(g);
          g.connect(this.sfxGain);

          osc.start(now + n.start);
          harm.start(now + n.start);
          osc.stop(now + n.start + n.dur + 0.03);
          harm.stop(now + n.start + n.dur + 0.03);
        });
        return;
      }

      // WhatsApp benzeri sıcak marimba / ahşap ping
      const osc1 = ctx.createOscillator();
      const osc2 = ctx.createOscillator();
      const filter = ctx.createBiquadFilter();
      const g = ctx.createGain();

      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(783.99, now); // G5
      osc1.frequency.setValueAtTime(1046.5, now + 0.075); // C6

      osc2.type = 'triangle';
      osc2.frequency.setValueAtTime(1567.98, now);
      osc2.frequency.setValueAtTime(2093.0, now + 0.075);

      const g2 = ctx.createGain();
      g2.gain.value = 0.09;

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(3400, now);
      filter.frequency.exponentialRampToValueAtTime(1600, now + 0.28);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.24, now + 0.007);
      g.gain.exponentialRampToValueAtTime(0.04, now + 0.07);
      g.gain.exponentialRampToValueAtTime(0.21, now + 0.083);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);

      osc1.connect(filter);
      osc2.connect(g2);
      g2.connect(filter);
      filter.connect(g);
      g.connect(this.sfxGain);

      osc1.start(now);
      osc2.start(now);
      osc1.stop(now + 0.38);
      osc2.stop(now + 0.38);
    }

    /**
     * Hafif, tok giden mesaj gönderme "pop" sesi
     */
    playOutgoing() {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      const now = ctx.currentTime;

      const osc = ctx.createOscillator();
      const g = ctx.createGain();

      osc.type = 'sine';
      osc.frequency.setValueAtTime(185, now);
      osc.frequency.exponentialRampToValueAtTime(560, now + 0.055);
      osc.frequency.exponentialRampToValueAtTime(310, now + 0.095);

      g.gain.setValueAtTime(0.0001, now);
      g.gain.exponentialRampToValueAtTime(0.22, now + 0.008);
      g.gain.exponentialRampToValueAtTime(0.0001, now + 0.11);

      osc.connect(g);
      g.connect(this.sfxGain);
      osc.start(now);
      osc.stop(now + 0.125);

      // Çok hafif hava/dokunuş çıtırtısı
      if (this.noiseBuffer) {
        const noise = ctx.createBufferSource();
        noise.buffer = this.noiseBuffer;
        const bp = ctx.createBiquadFilter();
        bp.type = 'bandpass';
        bp.frequency.setValueAtTime(1800, now);
        bp.Q.value = 1.4;
        const ng = ctx.createGain();
        ng.gain.setValueAtTime(0.06, now);
        ng.gain.exponentialRampToValueAtTime(0.0001, now + 0.032);
        noise.connect(bp);
        bp.connect(ng);
        ng.connect(this.sfxGain);
        noise.start(now);
        noise.stop(now + 0.04);
      }
    }

    /**
     * Ters köşe (Plot Twist) derin sub-bass gerilim darbesi
     */
    playTwist(effectType = 'shake') {
      if (!this.enabled) return;
      const ctx = this.ensureContext();
      const now = ctx.currentTime;

      const effects = Array.isArray(effectType)
        ? effectType
        : String(effectType || 'shake').split(/[,\s]+/).filter(Boolean);

      const hasGlitch = effects.includes('glitch');
      const hasRed = effects.includes('red_vignette');

      // Ana derin sub-bass drop
      const sub = ctx.createOscillator();
      const subShaper = ctx.createWaveShaper();
      subShaper.curve = this.softClipCurve;
      const subFilter = ctx.createBiquadFilter();
      const subGain = ctx.createGain();

      sub.type = 'sine';
      sub.frequency.setValueAtTime(hasGlitch ? 125 : 102, now);
      sub.frequency.exponentialRampToValueAtTime(30, now + (hasRed ? 1.45 : 0.95));

      subFilter.type = 'lowpass';
      subFilter.frequency.setValueAtTime(220, now);
      subFilter.frequency.exponentialRampToValueAtTime(65, now + 1.1);

      subGain.gain.setValueAtTime(0.0001, now);
      subGain.gain.exponentialRampToValueAtTime(0.68, now + 0.014);
      subGain.gain.exponentialRampToValueAtTime(0.0001, now + (hasRed ? 1.65 : 1.15));

      sub.connect(subShaper);
      subShaper.connect(subFilter);
      subFilter.connect(subGain);
      subGain.connect(this.sfxGain);
      sub.start(now);
      sub.stop(now + 1.75);

      // Karanlık çarpma gürültü katmanı (low slam)
      if (this.noiseBuffer) {
        const hit = ctx.createBufferSource();
        hit.buffer = this.noiseBuffer;
        const lp = ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.setValueAtTime(hasGlitch ? 3800 : 950, now);
        lp.frequency.exponentialRampToValueAtTime(140, now + 0.65);

        const hg = ctx.createGain();
        hg.gain.setValueAtTime(0.0001, now);
        hg.gain.exponentialRampToValueAtTime(hasGlitch ? 0.28 : 0.22, now + 0.006);
        hg.gain.exponentialRampToValueAtTime(0.0001, now + 0.72);

        hit.connect(lp);
        lp.connect(hg);
        hg.connect(this.sfxGain);
        hit.start(now);
        hit.stop(now + 0.8);
      }

      // Glitch için kısa dijital kesik patlama
      if (hasGlitch && this.noiseBuffer) {
        for (let i = 0; i < 4; i++) {
          const offset = i * 0.055;
          const burst = ctx.createBufferSource();
          burst.buffer = this.noiseBuffer;
          const bp = ctx.createBiquadFilter();
          bp.type = 'bandpass';
          bp.frequency.setValueAtTime(900 + i * 680, now + offset);
          bp.Q.value = 3.2;

          const bg = ctx.createGain();
          bg.gain.setValueAtTime(0.22 - i * 0.03, now + offset);
          bg.gain.exponentialRampToValueAtTime(0.0001, now + offset + 0.038);

          burst.connect(bp);
          bp.connect(bg);
          bg.connect(this.sfxGain);
          burst.start(now + offset);
          burst.stop(now + offset + 0.045);
        }
      }

      // Kırmızı gerilim vinyeti için ikinci kalp atışı & karanlık armonik
      if (hasRed) {
        const beat = ctx.createOscillator();
        const bg = ctx.createGain();
        beat.type = 'sine';
        beat.frequency.setValueAtTime(64, now + 0.42);
        beat.frequency.exponentialRampToValueAtTime(34, now + 0.68);
        bg.gain.setValueAtTime(0.0001, now + 0.42);
        bg.gain.exponentialRampToValueAtTime(0.42, now + 0.44);
        bg.gain.exponentialRampToValueAtTime(0.0001, now + 0.88);
        beat.connect(bg);
        bg.connect(this.sfxGain);
        beat.start(now + 0.41);
        beat.stop(now + 0.92);
      }

      // İnce metalik gerilim tınısı
      const eerie = ctx.createOscillator();
      const eerieGain = ctx.createGain();
      eerie.type = 'sawtooth';
      eerie.frequency.setValueAtTime(hasRed ? 116.54 : 110, now);
      const eerieFilter = ctx.createBiquadFilter();
      eerieFilter.type = 'bandpass';
      eerieFilter.frequency.setValueAtTime(420, now);
      eerieFilter.Q.value = 4;

      eerieGain.gain.setValueAtTime(0.0001, now);
      eerieGain.gain.exponentialRampToValueAtTime(0.055, now + 0.06);
      eerieGain.gain.exponentialRampToValueAtTime(0.0001, now + 1.05);

      eerie.connect(eerieFilter);
      eerieFilter.connect(eerieGain);
      eerieGain.connect(this.sfxGain);
      eerie.start(now);
      eerie.stop(now + 1.1);
    }

    async loadBgmFile(file) {
      const ctx = this.ensureContext();
      const arrayBuf = await file.arrayBuffer();
      const decoded = await ctx.decodeAudioData(arrayBuf.slice(0));
      this.stopBgm();
      this.bgmBuffer = decoded;
      this.bgmFileName = file.name;
      return {
        name: file.name,
        duration: decoded.duration
      };
    }

    clearBgm() {
      this.stopBgm();
      this.bgmBuffer = null;
      this.bgmFileName = '';
    }

    startBgm(offsetSec = 0) {
      if (!this.bgmBuffer) return;
      const ctx = this.ensureContext();
      this.stopBgm();
      const src = ctx.createBufferSource();
      src.buffer = this.bgmBuffer;
      src.loop = true;
      const safeOffset = this.bgmBuffer.duration > 0 ? offsetSec % this.bgmBuffer.duration : 0;
      src.connect(this.bgmGain);
      src.start(0, safeOffset);
      this.bgmSource = src;
      this.isBgmPlaying = true;
      this._syncGains();
    }

    stopBgm() {
      if (this.bgmSource) {
        try {
          this.bgmSource.stop();
          this.bgmSource.disconnect();
        } catch (_) {}
        this.bgmSource = null;
      }
      this.isBgmPlaying = false;
    }

    startDrone() {
      if (this.droneNodes) {
        this._syncGains();
        return;
      }
      const ctx = this.ensureContext();
      const now = ctx.currentTime;

      const oscA = ctx.createOscillator();
      const oscB = ctx.createOscillator();
      const lfo = ctx.createOscillator();
      const lfoGain = ctx.createGain();
      const filter = ctx.createBiquadFilter();

      oscA.type = 'sawtooth';
      oscA.frequency.setValueAtTime(55, now); // A1
      oscB.type = 'triangle';
      oscB.frequency.setValueAtTime(58.27, now); // A#1 (gerilimli minör 2'li beat)

      filter.type = 'lowpass';
      filter.frequency.setValueAtTime(145, now);
      filter.Q.value = 3.5;

      lfo.type = 'sine';
      lfo.frequency.setValueAtTime(0.18, now);
      lfoGain.gain.setValueAtTime(48, now);
      lfo.connect(lfoGain);
      lfoGain.connect(filter.frequency);

      const mix = ctx.createGain();
      mix.gain.value = 0.25;

      oscA.connect(filter);
      oscB.connect(filter);
      filter.connect(mix);
      mix.connect(this.droneGain);

      oscA.start(now);
      oscB.start(now);
      lfo.start(now);

      this.droneNodes = { oscA, oscB, lfo };
      this._syncGains();
    }

    stopDrone() {
      if (!this.droneNodes) return;
      try {
        this.droneNodes.oscA.stop();
        this.droneNodes.oscB.stop();
        this.droneNodes.lfo.stop();
      } catch (_) {}
      this.droneNodes = null;
    }

    fadeBgmForExportEnd(durationSec = 0.9) {
      if (!this.ctx || !this.bgmGain) return;
      const now = this.ctx.currentTime;
      this.bgmGain.gain.cancelScheduledValues(now);
      this.bgmGain.gain.setValueAtTime(this.bgmGain.gain.value, now);
      this.bgmGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);
      if (this.droneGain && this.droneEnabled) {
        this.droneGain.gain.cancelScheduledValues(now);
        this.droneGain.gain.setValueAtTime(this.droneGain.gain.value, now);
        this.droneGain.gain.linearRampToValueAtTime(0.0001, now + durationSec);
      }
    }

    restoreMixLevels() {
      this._syncGains();
    }
  }

  ChatStudio.AudioEngine = AudioEngine;
})(window);
