// AudioRecorder lifecycle on a fake MediaRecorder: constructor failures
// must release the mic, concurrent stops must not hang, cancel must
// settle a pending stop.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AudioRecorder } from "../src/services/audio-recorder";

interface SpyTrack {
  stop: ReturnType<typeof vi.fn>;
}

class FakeMediaRecorder {
  static instances: FakeMediaRecorder[] = [];
  static shouldThrowCtor = false;
  static isTypeSupported = (): boolean => true;

  state = "recording";
  mimeType = "audio/webm;codecs=opus";
  ondataavailable: ((event: { data: Blob }) => void) | null = null;
  onstop: (() => void) | null = null;
  onerror: (() => void) | null = null;
  /** Real recorders settle onstop asynchronously; the tests fire it
   * manually through finish() unless this is on. */
  autoStopOnStop = false;

  constructor(
    public stream: MediaStream,
    public options?: MediaRecorderOptions,
  ) {
    FakeMediaRecorder.instances.push(this);
    if (FakeMediaRecorder.shouldThrowCtor) {
      throw new Error("unsupported recorder options");
    }
  }

  start(): void {}

  stop(): void {
    this.state = "inactive";
    if (this.autoStopOnStop) {
      this.finish();
    }
  }

  finish(): void {
    this.state = "inactive";
    this.onstop?.();
  }
}

let lastTrack: SpyTrack | null = null;

function installRecorderEnvironment(): SpyTrack {
  const track: SpyTrack = { stop: vi.fn() };
  const stream = { getTracks: (): SpyTrack[] => [track] };

  Object.defineProperty(globalThis, "MediaRecorder", {
    value: FakeMediaRecorder,
    configurable: true,
    writable: true,
  });
  Object.defineProperty(globalThis, "navigator", {
    value: {
      mediaDevices: {
        getUserMedia: vi.fn(async () => stream),
      },
    },
    configurable: true,
  });

  lastTrack = track;
  return track;
}

function uninstallRecorderEnvironment(): void {
  const g = globalThis as unknown as Record<string, unknown>;
  delete g.MediaRecorder;
  // Drop the stub navigator entirely; the next test rebuilds it.
  if (lastTrack !== null) {
    delete g.navigator;
    lastTrack = null;
  }
}

beforeEach(() => {
  FakeMediaRecorder.instances = [];
  FakeMediaRecorder.shouldThrowCtor = false;
  lastTrack = null;
});

afterEach(() => {
  uninstallRecorderEnvironment();
});

describe("AudioRecorder lifecycle (iteration-6)", () => {
  it("start and stop return the recording and release the microphone", async () => {
    const track = installRecorderEnvironment();
    const recorder = new AudioRecorder();

    await recorder.start();
    const instance = FakeMediaRecorder.instances.at(-1);
    expect(instance).toBeDefined();

    instance!.ondataavailable?.({ data: new Blob(["audio-bytes"]) });
    instance!.autoStopOnStop = true;
    const result = await recorder.stop();

    expect(result).not.toBeNull();
    expect(result!.blob.size).toBeGreaterThan(0);
    expect(track.stop).toHaveBeenCalled();
  });

  it("a concurrent stop joins the pending stop instead of hanging it", async () => {
    installRecorderEnvironment();
    const recorder = new AudioRecorder();

    await recorder.start();
    const instance = FakeMediaRecorder.instances.at(-1)!;

    const first = recorder.stop();
    const second = recorder.stop();

    instance.ondataavailable?.({ data: new Blob(["data"]) });
    instance.finish();

    const [r1, r2] = await Promise.all([first, second]);
    expect(r1).not.toBeNull();
    expect(r2).not.toBeNull();
    expect(r1!.blob.size).toBe(r2!.blob.size);
  });

  it("a recorder constructor failure releases the microphone tracks", async () => {
    const track = installRecorderEnvironment();
    FakeMediaRecorder.shouldThrowCtor = true;
    const recorder = new AudioRecorder();

    await expect(recorder.start()).rejects.toThrow(
      "unsupported recorder options",
    );
    expect(track.stop).toHaveBeenCalled();
  });

  it("cancel rejects a pending stop and releases the microphone", async () => {
    const track = installRecorderEnvironment();
    const recorder = new AudioRecorder();

    await recorder.start();
    const instance = FakeMediaRecorder.instances.at(-1)!;
    instance.autoStopOnStop = false;

    const pending = recorder.stop();
    recorder.cancel();

    await expect(pending).rejects.toThrow();
    expect(track.stop).toHaveBeenCalled();
  });
});
