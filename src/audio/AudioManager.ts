/**
 * Prozedurale Soundeffekte mit WebAudio (keine Audiodateien -> schneller Download).
 * Echte Sounds/Musik können später über AssetManager ergänzt werden.
 * Respektiert CrazyGames "muteAudio" (Vorrang vor der In-Game-Lautstärke).
 */
export type Sfx =
  | 'swing' | 'hit' | 'crit' | 'fire' | 'frost' | 'storm' | 'explosion'
  | 'levelup' | 'coin' | 'pickup' | 'hurt' | 'click' | 'roar' | 'splash'
  | 'quest' | 'death' | 'dodge' | 'jump' | 'error';

export class AudioManager {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private ambience: GainNode | null = null;
  private noiseBuffer: AudioBuffer | null = null;
  private volume = 0.7;
  private platformMuted = false;
  private adMuted = false;

  /** Muss aus einer Nutzeraktion heraus aufgerufen werden (Browser-Autoplay-Regeln, iOS). */
  unlock(): void {
    if (!this.ctx) {
      const Ctor = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.connect(this.ctx.destination);
      this.noiseBuffer = this.makeNoise();
      this.startAmbience();
      this.applyVolume();
    }
    if (this.ctx.state !== 'running') this.ctx.resume().catch(() => {});
  }

  setVolume(v: number): void {
    this.volume = Math.max(0, Math.min(1, v));
    this.applyVolume();
  }

  setPlatformMuted(m: boolean): void {
    this.platformMuted = m;
    this.applyVolume();
  }

  setAdMuted(m: boolean): void {
    this.adMuted = m;
    this.applyVolume();
  }

  private applyVolume(): void {
    if (!this.master || !this.ctx) return;
    const v = this.platformMuted || this.adMuted ? 0 : this.volume;
    this.master.gain.setTargetAtTime(v, this.ctx.currentTime, 0.02);
  }

  private makeNoise(): AudioBuffer {
    const ctx = this.ctx!;
    const buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    return buf;
  }

  /** Leises Meeresrauschen als Grundatmosphäre */
  private startAmbience(): void {
    const ctx = this.ctx!;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    src.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    const gain = ctx.createGain();
    gain.gain.value = 0.05;
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.12;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 0.035;
    lfo.connect(lfoGain).connect(gain.gain);
    src.connect(filter).connect(gain).connect(this.master!);
    src.start();
    lfo.start();
    this.ambience = gain;
  }

  setAmbienceLevel(level: number): void {
    if (this.ambience && this.ctx) this.ambience.gain.setTargetAtTime(0.05 * level, this.ctx.currentTime, 0.5);
  }

  private tone(freq: number, dur: number, type: OscillatorType, vol: number, slideTo?: number, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const osc = ctx.createOscillator();
    const g = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (slideTo) osc.frequency.exponentialRampToValueAtTime(Math.max(20, slideTo), t + dur);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    osc.connect(g).connect(this.master!);
    osc.start(t);
    osc.stop(t + dur + 0.02);
  }

  private noise(dur: number, freq: number, vol: number, type: BiquadFilterType = 'bandpass', slideTo?: number, delay = 0): void {
    const ctx = this.ctx!;
    const t = ctx.currentTime + delay;
    const src = ctx.createBufferSource();
    src.buffer = this.noiseBuffer;
    const f = ctx.createBiquadFilter();
    f.type = type;
    f.frequency.setValueAtTime(freq, t);
    if (slideTo) f.frequency.exponentialRampToValueAtTime(slideTo, t + dur);
    const g = ctx.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    src.connect(f).connect(g).connect(this.master!);
    src.start(t, Math.random());
    src.stop(t + dur + 0.02);
  }

  play(name: Sfx, volume = 1): void {
    if (!this.ctx || !this.master || this.ctx.state !== 'running') return;
    const v = volume;
    const p = 0.92 + Math.random() * 0.16;
    switch (name) {
      case 'swing': this.noise(0.14, 1800 * p, 0.25 * v, 'bandpass', 600); break;
      case 'hit': this.tone(180 * p, 0.12, 'square', 0.18 * v, 70); this.noise(0.08, 900, 0.3 * v); break;
      case 'crit': this.tone(320 * p, 0.16, 'square', 0.2 * v, 90); this.noise(0.12, 2400, 0.35 * v); break;
      case 'fire': this.noise(0.35, 700 * p, 0.35 * v, 'lowpass', 2200); this.tone(120, 0.3, 'sawtooth', 0.06 * v, 60); break;
      case 'frost': this.tone(1400 * p, 0.25, 'sine', 0.12 * v, 2400); this.noise(0.25, 5000, 0.15 * v, 'highpass'); break;
      case 'storm': this.noise(0.18, 3000, 0.4 * v, 'highpass'); this.tone(90 * p, 0.25, 'sawtooth', 0.12 * v, 40); break;
      case 'explosion': this.noise(0.6, 900, 0.6 * v, 'lowpass', 80); this.tone(70, 0.5, 'sine', 0.3 * v, 30); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone(f, 0.28, 'triangle', 0.16 * v, undefined, i * 0.09)); break;
      case 'coin': this.tone(988, 0.08, 'square', 0.07 * v); this.tone(1318, 0.18, 'square', 0.07 * v, undefined, 0.07); break;
      case 'pickup': this.tone(660 * p, 0.12, 'triangle', 0.12 * v, 1320); break;
      case 'hurt': this.tone(220 * p, 0.2, 'sawtooth', 0.14 * v, 110); break;
      case 'click': this.tone(880, 0.05, 'triangle', 0.08 * v); break;
      case 'roar': this.noise(1.1, 300, 0.5 * v, 'lowpass', 90); this.tone(55, 1.0, 'sawtooth', 0.2 * v, 35); break;
      case 'splash': this.noise(0.4, 1200, 0.25 * v, 'lowpass', 300); break;
      case 'quest': [784, 988, 1175].forEach((f, i) => this.tone(f, 0.22, 'sine', 0.14 * v, undefined, i * 0.1)); break;
      case 'death': this.tone(330, 0.9, 'triangle', 0.15 * v, 80); break;
      case 'dodge': this.noise(0.18, 1200, 0.18 * v, 'bandpass', 3000); break;
      case 'jump': this.tone(300 * p, 0.12, 'sine', 0.06 * v, 520); break;
      case 'error': this.tone(160, 0.15, 'square', 0.08 * v); break;
    }
  }
}
