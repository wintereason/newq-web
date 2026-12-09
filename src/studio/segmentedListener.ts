import { acquireMicrophone, releaseMicrophone } from "../voice/microphoneLease";
import { resampleTo16k, rms, TARGET_RATE } from "../voice/audio";

export interface Segment {
  audio: Float32Array; // 16 kHz mono
  durationMs: number;
}

export interface SegmentedListenerOptions {
  deviceId?: string | null;
  liveId?: number;
  phrasePauseMs?: number;
  commitOnRelease?: boolean;
  echoCancellation?: boolean;
  onIncomplete?: () => void;
  /** called when a speech segment is ready to transcribe */
  onSegment: (seg: Segment) => void;
  onError?: (err: Error) => void;
  onEnded?: () => void;
  /** level 0..1 for UI meter (optional) */
  onLevel?: (peak: number) => void;
  /** Captured only while normal speech input is blocked. Never enters the task transcript. */
  onPlaybackSegment?: (seg: Segment) => void;
  /** notify when speech is being heard (for "listening/hearing" UI) */
  onHearing?: (hearing: boolean) => void;
}

export class SegmentedListener {
  private stream: MediaStream | null = null;
  private ctx: AudioContext | null = null;
  private proc: ScriptProcessorNode | null = null;
  private source: MediaStreamAudioSourceNode | null = null;
  private chunks: Float32Array[] = [];
  private chunkSamples = 0;
  private speechMs = 0;
  private silenceMs = 0;
  private hearing = false;
  private running = false;
  private sampleRate = 48000;
  private stopped = false;
  private discarding = false;
  private captureBlocked = false;
  private playbackChunks: Float32Array[] = [];
  private playbackVoicedMs = 0;
  private playbackSilenceMs = 0;
  private playbackDiscard = false;

  // tuning (ms unless noted)
  private readonly silenceThreshold = 0.015;
  private readonly silenceCommitMs = 650;
  private readonly minSpeechMs = 350;
  private readonly maxSegmentMs = 4500;
  private readonly preSpeechKeepMs = 250; // keep a little audio before speech onset

  constructor(private opts: SegmentedListenerOptions) {}

  async start(): Promise<void> {
    if (this.running || this.stopped) return;
    const audio: MediaTrackConstraints = this.opts.deviceId ? { deviceId: { exact: this.opts.deviceId } } : {};
    if (this.opts.liveId !== undefined || this.opts.echoCancellation) audio.echoCancellation = true;
    const stream = await acquireMicrophone({ audio }, this.opts.liveId);
    if (this.stopped) {
      releaseMicrophone(stream);
      return;
    }
    this.stream = stream;
    this.stream.getAudioTracks()[0]?.addEventListener("ended", () => {
      if (!this.stopped) this.opts.onEnded?.();
    });
    this.ctx = new AudioContext();
    this.sampleRate = this.ctx.sampleRate || 48000;
    this.source = this.ctx.createMediaStreamSource(this.stream);
    this.proc = this.ctx.createScriptProcessor(4096, 1, 1);
    this.proc.onaudioprocess = (e) => this.onAudio(e);
    this.source.connect(this.proc);
    this.proc.connect(this.ctx.destination);
    this.running = true;
  }

  setCaptureBlocked(blocked: boolean): void {
    if (this.captureBlocked === blocked) return;
    this.captureBlocked = blocked;
    this.resetPlaybackAudio();
    this.discarding = false;
    this.resetSegment();
  }

  private onAudio(e: AudioProcessingEvent): void {
    if (!this.running) return;
    const input = e.inputBuffer.getChannelData(0);
    if (this.captureBlocked) {
      if (this.opts.onPlaybackSegment) this.capturePlaybackAudio(input);
      return;
    }
    const buf = new Float32Array(input.length);
    buf.set(input);
    const level = rms(buf);
    if (this.opts.onLevel) this.opts.onLevel(Math.min(1, level * 8));

    const ms = (buf.length / this.sampleRate) * 1000;
    const isSpeech = level >= this.silenceThreshold;
    if (this.discarding) {
      if (this.opts.commitOnRelease) return;
      this.silenceMs = isSpeech ? 0 : this.silenceMs + ms;
      if (this.silenceMs >= this.silenceCommitMs) {
        this.discarding = false;
        this.resetSegment();
        this.opts.onIncomplete?.();
      }
      return;
    }

    // always buffer into current segment while running; we'll trim leading silence on commit
    this.chunks.push(buf);
    this.chunkSamples += buf.length;

    if (isSpeech) {
      this.speechMs += ms;
      this.silenceMs = 0;
      if (!this.hearing) { this.hearing = true; this.opts.onHearing?.(true); }
    } else {
      if (this.hearing) this.silenceMs += ms;
    }

    const segmentMs = (this.chunkSamples / this.sampleRate) * 1000;

    if (this.opts.commitOnRelease) {
      if (this.hearing && segmentMs >= 24000) {
        this.discarding = true;
        this.chunks = [];
        this.chunkSamples = 0;
      } else if (!this.hearing) {
        this.trimLeading(Math.floor(this.sampleRate * (this.preSpeechKeepMs / 1000)));
      }
      return;
    }

    if (this.opts.onIncomplete && this.hearing) {
      if (this.silenceMs >= (this.opts.phrasePauseMs ?? this.silenceCommitMs)) {
        if (this.speechMs >= 160) this.commit(false);
        else { this.resetSegment(); this.opts.onIncomplete(); }
      } else if (segmentMs >= 24000) {
        this.discarding = true;
        this.chunks = [];
        this.chunkSamples = 0;
      }
      return;
    }

    // commit on sustained silence after speech
    if (this.hearing && this.silenceMs >= this.silenceCommitMs && this.speechMs >= this.minSpeechMs) {
      this.commit(false);
      return;
    }
    // force commit on max length
    if (this.hearing && (segmentMs >= this.maxSegmentMs || (segmentMs >= 2800 && this.silenceMs >= 180))) {
      this.commit(true);
      return;
    }

    // if we haven't detected speech for a long time, drop old buffered silence to bound memory
    if (!this.hearing) {
      this.trimLeading(Math.floor(this.sampleRate * (this.preSpeechKeepMs / 1000)));
    }
  }

  private capturePlaybackAudio(input: Float32Array): void {
    const ms = input.length / this.sampleRate * 1000;
    const voiced = rms(input) >= this.silenceThreshold * 1.8;
    if (voiced) {
      this.playbackVoicedMs += ms;
      this.playbackSilenceMs = 0;
    } else if (this.playbackVoicedMs > 0) {
      this.playbackSilenceMs += ms;
    } else return;

    if (this.playbackVoicedMs > 1300) {
      this.playbackChunks = [];
      this.playbackDiscard = true;
    }
    if (!this.playbackDiscard) this.playbackChunks.push(new Float32Array(input));
    if (this.playbackSilenceMs < 200) return;
    if (!this.playbackDiscard && this.playbackVoicedMs >= 170) {
      const count = this.playbackChunks.reduce((sum, chunk) => sum + chunk.length, 0);
      const joined = new Float32Array(count);
      let offset = 0;
      for (const chunk of this.playbackChunks) { joined.set(chunk, offset); offset += chunk.length; }
      this.opts.onPlaybackSegment?.({ audio: resampleTo16k(joined, this.sampleRate), durationMs: count / this.sampleRate * 1000 });
    }
    this.resetPlaybackAudio();
  }

  private resetPlaybackAudio(): void {
    this.playbackChunks = [];
    this.playbackVoicedMs = 0;
    this.playbackSilenceMs = 0;
    this.playbackDiscard = false;
  }

  private trimLeading(keepSamples: number): void {
    if (keepSamples <= 0) { this.chunks = []; this.chunkSamples = 0; return; }
    // keep only last keepSamples
    let total = this.chunkSamples;
    while (this.chunks.length > 1 && total - this.chunks[0].length >= keepSamples) {
      total -= this.chunks[0].length;
      this.chunks.shift();
    }
    this.chunkSamples = total;
  }

  private commit(force: boolean): void {
    if (this.chunks.length === 0) { this.resetSegment(); return; }
    const total = this.chunkSamples;
    const joined = new Float32Array(total);
    let o = 0;
    for (const c of this.chunks) { joined.set(c, o); o += c.length; }
    // Keep a little padding for the last word and leave natural pauses inside the command intact.
    const tail = this.opts.commitOnRelease ? Math.floor(Math.max(0, this.silenceMs - 200) * this.sampleRate / 1000) : 0;
    const speech = joined.subarray(0, total - tail);
    const durationMs = Math.round((speech.length / this.sampleRate) * 1000);
    const hadSpeech = this.speechMs >= (this.opts.onIncomplete ? 160 : this.minSpeechMs) || (force && this.speechMs > 150);
    this.resetSegment();
    if (!hadSpeech) return;
    const audio = resampleTo16k(speech, this.sampleRate);
    // skip very short/empty after resample
    if (audio.length < TARGET_RATE * 0.25) return;
    this.opts.onSegment({ audio, durationMs: this.opts.onIncomplete ? durationMs : Math.min(durationMs, this.maxSegmentMs) });
  }

  private resetSegment(): void {
    this.chunks = [];
    this.chunkSamples = 0;
    this.speechMs = 0;
    this.silenceMs = 0;
    if (this.hearing) { this.hearing = false; this.opts.onHearing?.(false); }
  }

  /** Stop listening and emit any remaining speech segment. */
  async stop(): Promise<void> {
    if (!this.running || (this.opts.onIncomplete && !this.opts.commitOnRelease)) { this.cancel(); return; }
    this.running = false;
    this.stopped = true;
    try { this.commit(true); } catch { /* ignore */ }
    this.teardown();
  }

  cancel(): void {
    this.running = false;
    this.stopped = true;
    this.resetSegment();
    this.teardown();
  }

  private teardown(): void {
    this.resetPlaybackAudio();
    try { this.proc?.disconnect(); } catch { /* ignore */ }
    try { this.source?.disconnect(); } catch { /* ignore */ }
    this.proc = null; this.source = null;
    if (this.stream) releaseMicrophone(this.stream);
    this.stream = null;
    const ctx = this.ctx;
    this.ctx = null;
    if (ctx) { void ctx.close().catch(() => {}); }
  }
}
