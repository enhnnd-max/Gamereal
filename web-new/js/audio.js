// Sons : petits bruitages générés par code (comme audio_manager.gd) + fichiers pour l'ambiance.
import { settings } from './settings.js';

const BUSES = ['master', 'music', 'sfx'];
const db = (d) => Math.pow(10, d / 20);

class AudioManager {
  constructor() {
    this.ctx = null;
    this.gains = {};
    this.buffers = {};
    this.files = {}; // fichiers déjà téléchargés (avant que le contexte audio existe)
    this.ambient = null;
    settings.onChange((k) => this._apply(k));
  }

  /** À appeler lors d'un premier geste de l'utilisateur (obligatoire sur iPhone). */
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.gains.master = this.ctx.createGain();
      this.gains.master.connect(this.ctx.destination);
      for (const b of ['music', 'sfx']) {
        this.gains[b] = this.ctx.createGain();
        this.gains[b].connect(this.gains.master);
      }
      BUSES.forEach((k) => this._apply(k));
      this._buildTones();
      for (const [name, data] of Object.entries(this.files)) this._decode(name, data);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
  }

  /** Télécharge un fichier audio (décodé dès que le contexte existe). */
  async preload(name, url) {
    const r = await fetch(url);
    const data = await r.arrayBuffer();
    this.files[name] = data;
    if (this.ctx) await this._decode(name, data);
  }

  async _decode(name, data) {
    if (this.buffers[name] || !this.ctx) return;
    try { this.buffers[name] = await this.ctx.decodeAudioData(data.slice(0)); } catch (_) { /* format non lu : pas de son */ }
  }

  _apply(k) {
    const g = this.gains[k];
    if (!g) return;
    const v = settings.getVolume(k);
    g.gain.value = v <= 0.001 ? 0 : v;
  }

  _buildTones() {
    this.buffers.click = this._tone(660, 0.09, 0.45, 38);
    this.buffers.chime = this._tone(880, 0.4, 0.45, 8);
    this.buffers.equip = this._tone(784, 0.16, 0.4, 16);
    this.hits = {
      wood: this._hit(150, 0.16, 0.7, 20, 0.35),
      stone: this._hit(620, 0.12, 0.55, 34, 0.45),
      grass: this._hit(300, 0.16, 0.45, 20, 0.92),
      dig: this._hit(110, 0.22, 0.7, 14, 0.6),
      miss: this._hit(240, 0.12, 0.25, 26, 0.97),
      wrong: this._hit(880, 0.1, 0.4, 40, 0.2),
    };
  }

  _make(duration, fn) {
    const rate = 22050;
    const n = Math.floor(rate * duration);
    const buf = this.ctx.createBuffer(1, n, rate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < n; i++) d[i] = Math.max(-1, Math.min(1, fn(i / rate, i)));
    return buf;
  }

  _tone(freq, dur, vol, decay) {
    return this._make(dur, (t) => {
      const env = Math.exp(-t * decay) * Math.min(1, t * 300);
      return (Math.sin(2 * Math.PI * freq * t) + 0.3 * Math.sin(2 * Math.PI * freq * 2 * t)) * 0.77 * env * vol;
    });
  }

  _hit(freq, dur, vol, decay, noise) {
    let seed = Math.floor(freq * 10) || 1;
    const rnd = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296) * 2 - 1;
    return this._make(dur, (t) => {
      const env = Math.exp(-t * decay) * Math.min(1, t * 400);
      const tone = Math.sin(2 * Math.PI * freq * t * (1 - (0.3 * t) / dur));
      return (tone * (1 - noise) + rnd() * noise) * env * vol;
    });
  }

  _play(bus, buffer) {
    if (!this.ctx || !buffer || !this.gains[bus]) return;
    const src = this.ctx.createBufferSource();
    src.buffer = buffer;
    src.connect(this.gains[bus]);
    src.start();
  }

  playClick() { this._play('sfx', this.buffers.click); }
  playPickup() { this._play('sfx', this.buffers.pocket); }
  playEquip() { this._play('sfx', this.buffers.equip); }
  playHit(kind) { this._play('sfx', this.hits && this.hits[kind]); }
  playPreview(kind) {
    if (kind === 'music') this._play('music', this.buffers.chime);
    else if (kind === 'master') this._play('master' in this.gains ? 'master' : 'sfx', this.buffers.click);
    else this._play('sfx', this.buffers.click);
  }

  /** Ambiance du terrain : un vent léger dans les arbres. */
  startLandAmbience() {
    if (!this.ctx || this.ambient || !this.buffers.wind) return;
    const src = this.ctx.createBufferSource();
    const g = this.ctx.createGain();
    g.gain.value = db(-30);
    src.buffer = this.buffers.wind;
    src.loop = true;
    src.connect(g).connect(this.gains.music);
    src.start();
    this.ambient = src;
  }

  stopAmbience() {
    if (this.ambient) { try { this.ambient.stop(); } catch (_) { /* déjà arrêté */ } this.ambient = null; }
  }
}

export const audio = new AudioManager();
