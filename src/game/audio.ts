class SoundEngine {
  private ctx: AudioContext | null = null;
  private muted = false;

  public getContext(): AudioContext | null {
    return this.ensureContext();
  }

  private ensureContext(): AudioContext | null {
    if (this.muted) return null;
    if (!this.ctx && typeof window !== 'undefined') {
      const AudioCtx =
        window.AudioContext ||
        (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (AudioCtx) {
        this.ctx = new AudioCtx();
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  }

  public setMuted(muted: boolean) {
    this.muted = muted;
  }

  public isMuted(): boolean {
    return this.muted;
  }

  private playTone(
    type: OscillatorType,
    startFreq: number,
    endFreq: number,
    duration: number,
    volume: number,
    pitch = 0.95 + Math.random() * 0.1
  ) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(startFreq * pitch, now);
    osc.frequency.exponentialRampToValueAtTime(Math.max(20, endFreq * pitch), now + duration);
    gain.gain.setValueAtTime(volume, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + duration);
    osc.connect(gain);
    gain.connect(ctx.destination);
    osc.start(now);
    osc.stop(now + duration + 0.01);
  }

  public playUiClick(pitch = 1.0) {
    this.playTone('triangle', 640, 880, 0.045, 0.06, pitch);
  }

  public playRifle(pitch = 0.95 + Math.random() * 0.1) {
    this.playTone('triangle', 540, 140, 0.055, 0.08, pitch);
  }

  public playPistol(pitch = 0.95 + Math.random() * 0.1) {
    this.playTone('sawtooth', 440, 110, 0.09, 0.11, pitch);
  }

  public playSmg(pitch = 0.95 + Math.random() * 0.1) {
    this.playTone('triangle', 700, 210, 0.04, 0.065, pitch);
  }

  public playSniper(pitch = 0.95 + Math.random() * 0.1) {
    this.playTone('sawtooth', 880, 75, 0.22, 0.16, pitch);
    this.playTone('sine', 1420, 320, 0.14, 0.1, pitch);
  }

  public playReloadStart() {
    this.playTone('square', 320, 210, 0.045, 0.05);
  }

  public playReloadComplete() {
    this.playTone('triangle', 480, 760, 0.06, 0.075);
  }

  public playShotgun(pitch = 0.95 + Math.random() * 0.1) {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;

    this.playTone('sawtooth', 175, 42, 0.16, 0.18, pitch);

    const bufferSize = Math.floor(ctx.sampleRate * 0.11);
    const buffer = ctx.createBuffer(1, bufferSize, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < bufferSize; i++) {
      data[i] = (Math.random() * 2 - 1) * Math.exp(-i / (bufferSize * 0.35));
    }
    const noise = ctx.createBufferSource();
    noise.buffer = buffer;
    const filter = ctx.createBiquadFilter();
    filter.type = 'bandpass';
    filter.frequency.value = 1100 * pitch;
    const nGain = ctx.createGain();
    nGain.gain.setValueAtTime(0.16, now);
    nGain.gain.exponentialRampToValueAtTime(0.001, now + 0.11);
    noise.connect(filter);
    filter.connect(nGain);
    nGain.connect(ctx.destination);
    noise.start(now);
  }

  public playDash(pitch = 0.95 + Math.random() * 0.1) {
    this.playTone('sine', 240, 520, 0.12, 0.09, pitch);
  }

  public playPowerByVariant(variant?: string, pitch = 1.0) {
    switch (variant) {
      case 'overload':
        this.playOverload(pitch);
        break;
      case 'singularity':
        this.playSingularity(pitch);
        break;
      case 'throw':
      case 'frag_grenade':
        this.playThrow(pitch);
        break;
      case 'warp':
        this.playWarp(pitch);
        break;
      case 'biotic_charge':
        this.playBioticCharge(pitch);
        break;
      case 'nova':
        this.playNova(pitch);
        break;
      case 'shockwave':
        this.playShockwave(pitch);
        break;
      case 'incinerate':
        this.playIncinerate(pitch);
        break;
      case 'cryo_blast':
        this.playCryoBlast(pitch);
        break;
      case 'tactical_cloak':
        this.playCloak(pitch);
        break;
      case 'combat_drone':
        this.playDroneSpawn(pitch);
        break;
      case 'concussive_shot':
        this.playConcussiveShot(pitch);
        break;
      case 'adrenaline_rush':
        this.playAdrenalineRush(pitch);
        break;
      case 'omni_blade':
        this.playOmniBlade(pitch);
        break;
      default:
        this.playThrow(pitch);
        break;
    }
  }

  public playOverload(pitch = 1.0) {
    this.playTone('sawtooth', 980, 210, 0.22, 0.14, pitch);
  }

  public playSingularity(pitch = 1.0) {
    this.playTone('sine', 110, 260, 0.28, 0.13, pitch);
  }

  public playThrow(pitch = 1.0) {
    this.playTone('triangle', 340, 680, 0.11, 0.11, pitch);
  }

  public playWarp(pitch = 1.0) {
    this.playTone('sine', 290, 130, 0.24, 0.13, pitch);
  }

  public playBioticCharge(pitch = 1.0) {
    this.playTone('sawtooth', 190, 620, 0.15, 0.15, pitch);
  }

  public playNova(pitch = 1.0) {
    this.playTone('sine', 300, 48, 0.36, 0.24, pitch);
    this.playTone('triangle', 520, 120, 0.26, 0.12, pitch);
  }

  public playShockwave(pitch = 1.0) {
    this.playTone('sawtooth', 140, 52, 0.18, 0.15, pitch);
  }

  public playIncinerate(pitch = 1.0) {
    this.playTone('sawtooth', 420, 120, 0.2, 0.13, pitch);
  }

  public playCryoBlast(pitch = 1.0) {
    this.playTone('sine', 920, 420, 0.19, 0.12, pitch);
    this.playTone('triangle', 1240, 680, 0.15, 0.08, pitch);
  }

  public playCloak(pitch = 1.0) {
    this.playTone('sine', 640, 280, 0.25, 0.1, pitch);
  }

  public playDroneSpawn(pitch = 1.0) {
    this.playTone('square', 440, 880, 0.14, 0.08, pitch);
  }

  public playDroneZap() {
    this.playTone('square', 760, 320, 0.06, 0.045);
  }

  public playConcussiveShot(pitch = 1.0) {
    this.playTone('sawtooth', 320, 80, 0.14, 0.15, pitch);
  }

  public playAdrenalineRush(pitch = 1.0) {
    this.playTone('sine', 180, 75, 0.35, 0.16, pitch);
  }

  public playGrenadeBounce() {
    this.playTone('triangle', 420, 220, 0.05, 0.07);
  }

  public playGrenadeExplosion() {
    this.playTone('sawtooth', 160, 34, 0.38, 0.26);
  }

  public playOmniBlade(pitch = 1.0) {
    this.playTone('sawtooth', 680, 190, 0.12, 0.15, pitch);
  }

  public playBioticExplosion(pitch = 1.0) {
    this.playTone('sine', 240, 36, 0.42, 0.28, pitch);
    this.playTone('triangle', 520, 180, 0.32, 0.12, pitch);
  }

  public playShieldBreak(pitch = 1.0) {
    this.playTone('square', 740, 190, 0.14, 0.09, pitch);
  }

  public playArmorBreak() {
    this.playTone('sawtooth', 310, 85, 0.18, 0.11);
  }

  public playWaveClear() {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const now = ctx.currentTime;
    const notes = [440, 554.37, 659.25];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'triangle';
      const t = now + idx * 0.08;
      osc.frequency.setValueAtTime(freq, t);
      gain.gain.setValueAtTime(0.09, t);
      gain.gain.exponentialRampToValueAtTime(0.001, t + 0.22);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(t);
      osc.stop(t + 0.23);
    });
  }

  public playPlayerHit() {
    this.playTone('sawtooth', 140, 55, 0.09, 0.12);
  }
}

export const soundEngine = new SoundEngine();
