// micro du studio : envoie le son par paquets, avec l'heure exacte du premier échantillon
registerProcessor('mixo-rec', class extends AudioWorkletProcessor {
  constructor() { super(); this.b = new Float32Array(2048); this.n = 0; this.t = 0; }
  process(i) { const x = i[0] && i[0][0]; if (x) { if (!this.n) this.t = currentTime; this.b.set(x, this.n); this.n += x.length; if (this.n >= 2048) { this.port.postMessage({ x: this.b.slice(), t: this.t }); this.n = 0; } } return true; }
});
