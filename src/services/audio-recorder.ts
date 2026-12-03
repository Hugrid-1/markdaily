import { t } from "../i18n";
export interface AudioRecording {
  blob: Blob;
  duration: number;
  mimeType: string;
}

const MIME_CANDIDATES = [
  "audio/webm;codecs=opus",
  "audio/webm",
  "audio/mp4",
  "audio/x-m4a",
  "audio/ogg;codecs=opus",
  "audio/ogg",
  "audio/mpeg",
] as const;

function supportedMime(): string | null {
  if (typeof MediaRecorder === "undefined") {
    return null;
  }

  for (const candidate of MIME_CANDIDATES) {
    if (MediaRecorder.isTypeSupported(candidate)) {
      return candidate;
    }
  }

  return null;
}

export function audioRecordingSupported(): boolean {
  return (
    typeof navigator !== "undefined" &&
    typeof navigator.mediaDevices?.getUserMedia === "function" &&
    typeof MediaRecorder !== "undefined"
  );
}

export class AudioRecorder {
  private stream: MediaStream | null = null;
  private recorder: MediaRecorder | null = null;
  private chunks: Blob[] = [];
  private startedAt = 0;
  private resolveStop: ((blob: Blob) => void) | null = null;
  private rejectStop: ((error: Error) => void) | null = null;
  /** In-flight stop: a second stop() joins it instead of overwriting the
   * resolvers, which used to leave the first caller pending forever. */
  private pendingStop: Promise<AudioRecording | null> | null = null;

  get isSupported(): boolean {
    return audioRecordingSupported();
  }

  get active(): boolean {
    return this.recorder?.state === "recording";
  }

  async start(): Promise<void> {
    if (this.recorder || this.stream) {
      this.stopTracks();
    }

    if (!audioRecordingSupported()) {
      throw new Error(t("recorder.unavailable"));
    }

    const requestedMime = supportedMime();
    if (!requestedMime) {
      throw new Error(t("recorder.noFormat"));
    }

    const stream = await navigator.mediaDevices.getUserMedia({
      audio: {
        channelCount: 1,
        echoCancellation: true,
        noiseSuppression: true,
      },
    });

    let recorder: MediaRecorder;
    try {
      recorder = new MediaRecorder(stream, {
        mimeType: requestedMime,
        audioBitsPerSecond: 96_000,
      });
    } catch (error) {
      // The mic was granted but the engine refused the recorder options
      // (some mobile WebViews): stop the tracks or the OS recording
      // indicator stays on forever.
      this.stream = stream;
      this.stopTracks();
      throw error;
    }

    this.chunks = [];
    this.stream = stream;
    this.recorder = recorder;

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data.size > 0) {
        this.chunks.push(event.data);
      }
    };

    recorder.onstop = () => {
      const blob = new Blob(this.chunks, {
        type: recorder.mimeType || requestedMime,
      });

      if (blob.size === 0) {
        this.rejectStop?.(new Error(t("recorder.empty")));
      } else {
        this.resolveStop?.(blob);
      }

      this.resolveStop = null;
      this.rejectStop = null;
      this.chunks = [];
      this.stopTracks();
      this.recorder = null;
    };

    recorder.onerror = () => {
      const error = new Error(t("recorder.error"));
      this.rejectStop?.(error);
      this.resolveStop = null;
      this.rejectStop = null;
      this.cleanup();
    };

    this.startedAt = Date.now();
    recorder.start(250);
  }

  async stop(): Promise<AudioRecording | null> {
    const recorder = this.recorder;
    if (!recorder) {
      return null;
    }

    // A concurrent stop joins the pending one: both callers observe the
    // same result instead of the second overwriting the first's
    // resolvers and hanging it forever.
    if (this.pendingStop) {
      return this.pendingStop;
    }

    const duration = Math.max(0, Math.round((Date.now() - this.startedAt) / 1000));

    this.pendingStop = new Promise<Blob>((resolve, reject) => {
      this.resolveStop = resolve;
      this.rejectStop = reject;

      if (recorder.state === "inactive") {
        reject(new Error(t("recorder.alreadyStopped")));
      } else {
        recorder.stop();
      }
    }).then(
      (blob) => {
        this.pendingStop = null;
        return {
          blob,
          duration,
          mimeType: blob.type || recorder.mimeType || "audio/webm",
        };
      },
      (error: unknown) => {
        this.pendingStop = null;
        throw error;
      },
    );

    return this.pendingStop;
  }

  cancel(): void {
    const recorder = this.recorder;
    if (recorder && recorder.state !== "inactive") {
      recorder.onstop = null;
      recorder.stop();
    }

    // A pending stop can never settle after the onstop handler is gone —
    // reject it so its caller does not wait forever.
    const pendingReject = this.rejectStop;
    this.resolveStop = null;
    this.rejectStop = null;
    this.pendingStop = null;
    pendingReject?.(new Error(t("recorder.cancelled")));
    this.cleanup();
  }

  cleanup(): void {
    this.stopTracks();
    this.recorder = null;
    this.chunks = [];
  }

  private stopTracks(): void {
    for (const track of this.stream?.getTracks() ?? []) {
      try {
        track.stop();
      } catch {
        // Track may already be stopped after permission denial or app pause.
      }
    }

    this.stream = null;
  }
}
