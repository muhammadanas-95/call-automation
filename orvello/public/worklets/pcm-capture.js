// AudioWorklet: microphone (usually 48 kHz float) → 16 kHz PCM16 frames of 20 ms + RMS level.
class PcmCapture extends AudioWorkletProcessor {
  constructor(options) {
    super();
    this.targetRate = (options && options.processorOptions && options.processorOptions.targetRate) || 16000;
    this.ratio = sampleRate / this.targetRate;
    this.frameSize = Math.round(this.targetRate * 0.02); // 320 samples = 20 ms
    this.frame = new Int16Array(this.frameSize);
    this.filled = 0;
    this.pos = 0; // fractional read position into the input stream
    this.acc = 0;
    this.accCount = 0;
    this.sumSq = 0;
  }

  process(inputs) {
    const input = inputs[0] && inputs[0][0];
    if (!input) return true;

    for (let i = 0; i < input.length; i++) {
      // Average the input samples that fall into each output sample (simple low-pass + decimate).
      this.acc += input[i];
      this.accCount++;
      this.pos += 1;
      if (this.pos >= this.ratio) {
        this.pos -= this.ratio;
        const s = Math.max(-1, Math.min(1, this.acc / this.accCount));
        this.acc = 0;
        this.accCount = 0;
        this.sumSq += s * s;
        this.frame[this.filled++] = s < 0 ? s * 0x8000 : s * 0x7fff;
        if (this.filled === this.frameSize) {
          const rms = Math.sqrt(this.sumSq / this.frameSize);
          const out = this.frame.slice(0);
          this.port.postMessage({ pcm: out.buffer, rms }, [out.buffer]);
          this.filled = 0;
          this.sumSq = 0;
        }
      }
    }
    return true;
  }
}

registerProcessor("pcm-capture", PcmCapture);
