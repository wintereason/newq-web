export type ConversationPhase = "listening" | "transcribing" | "thinking" | "speaking";

interface VoicePorts<Reply, Input> {
  blockCapture(blocked: boolean): void;
  transcribe(audio: Float32Array): Promise<Input | undefined>;
  ask(question: Input): Promise<Reply | undefined>;
  speak(reply: Reply): Promise<void>;
  cancelQuestion(): void;
  onPhase(phase: ConversationPhase): void;
  onError(error: unknown): void;
  afterPlayback?(): Promise<void>;
}

/** Run one spoken turn at a time and discard late results after Stop. */
export class VoiceConversation<Reply, Input = string> {
  private stopped = false;
  private phase: ConversationPhase = "listening";
  constructor(private ports: VoicePorts<Reply, Input>) {}

  private transition(phase: ConversationPhase) {
    this.phase = phase;
    this.ports.onPhase(phase);
  }

  async receive(audio: Float32Array) {
    if (this.stopped || this.phase !== "listening") return;
    this.ports.blockCapture(true);
    try {
      this.transition("transcribing");
      const question = await this.ports.transcribe(audio);
      if (this.stopped || !question) return;
      this.transition("thinking");
      const reply = await this.ports.ask(question);
      if (this.stopped || !reply) return;
      await this.play(reply);
    } catch (error) {
      if (!this.stopped) this.ports.onError(error);
    } finally {
      this.listenAgain();
    }
  }

  /** Start a teacher-led turn using the same capture gate as replies. */
  async prompt(reply: Reply) {
    if (this.stopped || this.phase !== "listening") return;
    this.ports.blockCapture(true);
    try {
      await this.play(reply);
    } catch (error) {
      if (!this.stopped) this.ports.onError(error);
    } finally {
      this.listenAgain();
    }
  }

  private async play(reply: Reply) {
    this.transition("speaking");
    await this.ports.speak(reply);
    if (!this.stopped) await this.ports.afterPlayback?.();
  }

  private listenAgain() {
    if (this.stopped) return;
    this.ports.blockCapture(false);
    this.transition("listening");
  }

  stop() {
    this.stopped = true;
    if (this.phase === "thinking") this.ports.cancelQuestion();
  }
}
