// Процедурный Web Audio синтезатор (без внешних аудиофайлов)

class SoundEngine {
  constructor() {
    this.ctx = null;
    this.muted = false;
    this.suctionNode = null;
    this.suctionGain = null;
    this.suctionFilter = null;
    this.suctionActive = false;
  }

  init() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume();
      return;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return;
    this.ctx = new AudioCtx();

    // Подготовим непрерывный шум для пылесоса / веера
    const bufferSize = this.ctx.sampleRate * 2;
    const buffer = this.ctx.createBuffer(1, bufferSize, this.ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = Math.random() * 2 - 1;
    }

    this.suctionNode = this.ctx.createBufferSource();
    this.suctionNode.buffer = buffer;
    this.suctionNode.loop = true;

    this.suctionFilter = this.ctx.createBiquadFilter();
    this.suctionFilter.type = 'bandpass';
    this.suctionFilter.frequency.value = 320;
    this.suctionFilter.Q.value = 1.6;

    this.suctionGain = this.ctx.createGain();
    this.suctionGain.gain.value = 0;

    this.suctionNode.connect(this.suctionFilter);
    this.suctionFilter.connect(this.suctionGain);
    this.suctionGain.connect(this.ctx.destination);
    this.suctionNode.start();
  }

  toggleMute() {
    this.muted = !this.muted;
    if (this.muted && this.suctionGain && this.ctx) {
      this.suctionGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.05);
    }
    return this.muted;
  }

  setSuction(active, toolLevel = 0) {
    if (!this.ctx || !this.suctionGain) return;
    const now = this.ctx.currentTime;
    if (active && !this.muted) {
      const freqs = [240, 420, 620, 880];
      const vols = [0.06, 0.08, 0.1, 0.12];
      this.suctionFilter.frequency.setTargetAtTime(freqs[toolLevel] || 400, now, 0.08);
      this.suctionGain.gain.setTargetAtTime(vols[toolLevel] || 0.08, now, 0.08);
      this.suctionActive = true;
    } else if (this.suctionActive) {
      this.suctionGain.gain.setTargetAtTime(0, now, 0.08);
      this.suctionActive = false;
    }
  }

  playPop(isRare = false) {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = isRare ? 'triangle' : 'sine';
    const startFreq = isRare ? 520 : 260 + Math.random() * 140;
    const endFreq = isRare ? 1240 : startFreq * 1.9;
    osc.frequency.setValueAtTime(startFreq, now);
    osc.frequency.exponentialRampToValueAtTime(endFreq, now + (isRare ? 0.22 : 0.1));

    gain.gain.setValueAtTime(isRare ? 0.18 : 0.1, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + (isRare ? 0.25 : 0.12));

    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + (isRare ? 0.26 : 0.13));
  }

  playSell() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const notes = [523.25, 659.25, 783.99, 1046.5];
    notes.forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(freq, now + i * 0.055);
      gain.gain.setValueAtTime(0.14, now + i * 0.055);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.055 + 0.22);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.055);
      osc.stop(now + i * 0.055 + 0.24);
    });
  }

  playBuy() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    [440, 660].forEach((freq, i) => {
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(freq, now + i * 0.07);
      gain.gain.setValueAtTime(0.12, now + i * 0.07);
      gain.gain.exponentialRampToValueAtTime(0.001, now + i * 0.07 + 0.18);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(now + i * 0.07);
      osc.stop(now + i * 0.07 + 0.2);
    });
  }

  playPlace() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'square';
    osc.frequency.setValueAtTime(160, now);
    osc.frequency.exponentialRampToValueAtTime(65, now + 0.14);
    gain.gain.setValueAtTime(0.12, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.16);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.18);
  }

  playGrenadeBoom() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    // Басовый импульс озоновой волны
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sine';
    osc.frequency.setValueAtTime(220, now);
    osc.frequency.exponentialRampToValueAtTime(38, now + 0.45);
    gain.gain.setValueAtTime(0.28, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.5);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.52);

    // Высокий ионизирующий звон
    const chime = this.ctx.createOscillator();
    const cGain = this.ctx.createGain();
    chime.type = 'triangle';
    chime.frequency.setValueAtTime(980, now);
    chime.frequency.exponentialRampToValueAtTime(320, now + 0.35);
    cGain.gain.setValueAtTime(0.12, now);
    cGain.gain.exponentialRampToValueAtTime(0.001, now + 0.38);
    chime.connect(cGain);
    cGain.connect(this.ctx.destination);
    chime.start(now);
    chime.stop(now + 0.4);
  }

  playCannonShot() {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const osc = this.ctx.createOscillator();
    const gain = this.ctx.createGain();
    osc.type = 'sawtooth';
    osc.frequency.setValueAtTime(680, now);
    osc.frequency.exponentialRampToValueAtTime(140, now + 0.18);
    gain.gain.setValueAtTime(0.08, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + 0.2);
    osc.connect(gain);
    gain.connect(this.ctx.destination);
    osc.start(now);
    osc.stop(now + 0.22);
  }

  // Реалистичный звук мотора УАЗа (обороты и рык зависят от скорости и газа!)
  setEngine(active, speedRatio = 0, accelerating = false, drifting = false) {
    if (!this.ctx) return;
    if (!active || this.muted) {
      if (this.engineGain) {
        this.engineGain.gain.setTargetAtTime(0.0001, this.ctx.currentTime, 0.08);
      }
      return;
    }

    if (!this.engineOsc1) {
      this.engineOsc1 = this.ctx.createOscillator();
      this.engineOsc2 = this.ctx.createOscillator();
      this.engineFilter = this.ctx.createBiquadFilter();
      this.engineGain = this.ctx.createGain();

      this.engineOsc1.type = 'sawtooth';
      this.engineOsc2.type = 'triangle';
      this.engineFilter.type = 'lowpass';
      this.engineFilter.frequency.value = 180;
      this.engineGain.gain.value = 0.0001;

      this.engineOsc1.connect(this.engineFilter);
      this.engineOsc2.connect(this.engineFilter);
      this.engineFilter.connect(this.engineGain);
      this.engineGain.connect(this.ctx.destination);

      this.engineOsc1.start();
      this.engineOsc2.start();
    }

    const now = this.ctx.currentTime;
    const baseFreq = 42 + speedRatio * 78 + (accelerating ? 16 : 0) + (drifting ? 14 : 0);
    this.engineOsc1.frequency.setTargetAtTime(baseFreq, now, 0.06);
    this.engineOsc2.frequency.setTargetAtTime(baseFreq * 2.02, now, 0.06);
    this.engineFilter.frequency.setTargetAtTime(160 + speedRatio * 340 + (accelerating ? 120 : 0), now, 0.08);
    const vol = 0.032 + speedRatio * 0.042 + (accelerating ? 0.018 : 0);
    this.engineGain.gain.setTargetAtTime(vol, now, 0.08);
  }
}

export const sound = new SoundEngine();
