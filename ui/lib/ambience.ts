// Suara ambience BUATAN (bukan suara asli lokasi): derau cokelat
// tersaring rendah menyerupai dengung jalan jauh, dibuat lokal dengan
// WebAudio tanpa file. Hanya bunyi bila pengguna menyalakannya sendiri.
let ctx: AudioContext | null = null;
let gain: GainNode | null = null;
let nodes: AudioNode[] = [];

export function startAmbience(volume: number): void {
    stopAmbience();
    const AC = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    const seconds = 4;
    const buffer = ctx.createBuffer(1, ctx.sampleRate * seconds, ctx.sampleRate);
    const data = buffer.getChannelData(0);
    let last = 0;
    for (let i = 0; i < data.length; i++) {
        const white = Math.random() * 2 - 1;
        last = (last + 0.02 * white) / 1.02;
        data[i] = last * 3.2;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = 420;
    gain = ctx.createGain();
    gain.gain.value = 0;
    gain.gain.linearRampToValueAtTime(Math.min(0.5, volume * 0.35), ctx.currentTime + 1.2);
    // Gelombang pelan agar tidak datar seperti dengung mesin.
    const lfo = ctx.createOscillator();
    lfo.frequency.value = 0.07;
    const lfoGain = ctx.createGain();
    lfoGain.gain.value = 90;
    lfo.connect(lfoGain);
    lfoGain.connect(filter.frequency);
    source.connect(filter);
    filter.connect(gain);
    gain.connect(ctx.destination);
    source.start();
    lfo.start();
    nodes = [source, lfo, filter, gain];
}

export function setAmbienceVolume(volume: number): void {
    if (ctx && gain) gain.gain.linearRampToValueAtTime(Math.min(0.5, volume * 0.35), ctx.currentTime + 0.2);
}

export function stopAmbience(): void {
    for (const node of nodes) {
        try {
            (node as AudioBufferSourceNode).stop?.();
        } catch {
            // sudah berhenti
        }
        node.disconnect();
    }
    nodes = [];
    gain = null;
    if (ctx) void ctx.close().catch(() => undefined);
    ctx = null;
}
