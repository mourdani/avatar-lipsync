import {
  createBufferSource,
  createMicrophoneSource,
  createUrlSource,
  WLipSyncEngine,
  type LipSyncSource,
} from 'three-vrm-lip-sync';

export type VisemeName = 'aa' | 'ih' | 'ou' | 'ee' | 'oh';
export type VisemeWeights = Record<VisemeName, number>;

/**
 * Thin wrapper over wlipSync: one AudioContext, one analysis engine, one
 * current source. The avatar only needs `weights` + `volume` each frame.
 */
export class LipSyncDriver {
  private source: LipSyncSource | null = null;

  private constructor(
    readonly audioContext: AudioContext,
    readonly engine: WLipSyncEngine,
  ) {}

  static async create(): Promise<LipSyncDriver> {
    const audioContext = new AudioContext();
    const engine = await WLipSyncEngine.create(audioContext, {
      gain: 1.15,
      smoothness: 0.045,
    });
    return new LipSyncDriver(audioContext, engine);
  }

  get weights(): VisemeWeights {
    return this.engine.weights;
  }

  get volume(): number {
    return this.engine.volume;
  }

  get playing(): boolean {
    return this.source !== null;
  }

  async resume(): Promise<void> {
    if (this.audioContext.state === 'suspended') await this.audioContext.resume();
  }

  private wire(source: LipSyncSource, audible: boolean): void {
    source.node.connect(this.engine.input);
    if (audible) source.node.connect(this.audioContext.destination);
    this.source = source;
  }

  async playUrl(url: string): Promise<LipSyncSource> {
    await this.resume();
    this.stop();
    const source = await createUrlSource(this.audioContext, url);
    this.wire(source, true);
    source.start();
    void source.ended.then(() => {
      if (this.source === source) this.source = null;
    });
    return source;
  }

  async playBuffer(buffer: AudioBuffer): Promise<LipSyncSource> {
    await this.resume();
    this.stop();
    const source = createBufferSource(this.audioContext, buffer);
    this.wire(source, true);
    source.start();
    void source.ended.then(() => {
      if (this.source === source) this.source = null;
    });
    return source;
  }

  async useMicrophone(): Promise<LipSyncSource> {
    await this.resume();
    this.stop();
    const source = await createMicrophoneSource(this.audioContext);
    this.wire(source, false);
    source.start();
    return source;
  }

  async decode(bytes: ArrayBuffer): Promise<AudioBuffer> {
    return this.audioContext.decodeAudioData(bytes);
  }

  stop(): void {
    if (!this.source) return;
    try {
      this.source.stop();
    } catch {
      /* already ended */
    }
    this.source = null;
  }
}
