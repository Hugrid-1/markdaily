import { useEffect, useRef, useState } from "react";
import type { ChangeEvent, ReactNode } from "react";
import { Notice } from "obsidian";
import type { AudioEntry, DayData } from "../../types";
import { useAppSnapshot, useDjpContext } from "../ui/DjpProvider";
import { Button, IconButton, SectionTitle } from "../ui/Primitives";
import { AudioRecorder } from "../../services/audio-recorder";
import { errorMessage } from "../../utils/errors";
import { cn } from "../../utils/classnames";
import { resolveVaultFile, vaultResourceUrl } from "../../data/resource";
import { openDjpModal } from "../ui/Modal";
import { MediaActionPanel } from "./MediaActionPanel";
import { openAudioMetaEditor } from "./AudioMetaPanel";

import { t } from "../../i18n";
function formatDuration(seconds: number | null): string {
  if (seconds === null || !Number.isFinite(seconds) || seconds < 0) {
    return "—";
  }

  const total = Math.floor(seconds);
  const minutes = Math.floor(total / 60);
  const rest = total % 60;
  return `${minutes}:${String(rest).padStart(2, "0")}`;
}

interface AudioPlayerProps {
  entry: AudioEntry;
  index: number;
  active: boolean;
  readOnly: boolean;
  reduceMotion: boolean;
  onRequestActivate: (link: string) => void;
}

function Equalizer({ reduceMotion }: { reduceMotion: boolean }): ReactNode {
  return (
    <span
      className={cn("djp-eq", reduceMotion ? "is-static" : "")}
      aria-hidden="true"
    >
      <i />
      <i />
      <i />
      <i />
    </span>
  );
}

function AudioPlayer({
  entry,
  index,
  active,
  readOnly,
  reduceMotion,
  onRequestActivate,
}: AudioPlayerProps): ReactNode {
  const { app, store } = useDjpContext();
  const audioRef = useRef<HTMLAudioElement>(null);
  const [url, setUrl] = useState<string | null>(null);
  const [playing, setPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(entry.duration ?? 0);

  useEffect(() => {
    setUrl(vaultResourceUrl(app, entry.link));
  }, [app, entry.link]);

  useEffect(() => {
    const audio = audioRef.current;

    if (!audio) {
      return;
    }

    const handlePlay = (): void => setPlaying(true);
    const handlePause = (): void => setPlaying(false);
    const handleTime = (): void => setCurrentTime(audio.currentTime);
    const handleMeta = (): void => {
      if (Number.isFinite(audio.duration)) {
        setDuration(audio.duration);
      }
    };

    audio.addEventListener("play", handlePlay);
    audio.addEventListener("pause", handlePause);
    audio.addEventListener("ended", handlePause);
    audio.addEventListener("timeupdate", handleTime);
    audio.addEventListener("loadedmetadata", handleMeta);

    return () => {
      audio.removeEventListener("play", handlePlay);
      audio.removeEventListener("pause", handlePause);
      audio.removeEventListener("ended", handlePause);
      audio.removeEventListener("timeupdate", handleTime);
      audio.removeEventListener("loadedmetadata", handleMeta);
      // Unmount only (day switch, readOnly re-parent): a detached media
      // element can keep playing in Chromium until GC — stop it here.
      // Deliberately NOT on `active` reruns: that would kill the play()
      // started in the same tick the player becomes active.
      audio.pause();
    };
  }, []);

  // Only one player may sound at a time: deactivate pauses this one.
  useEffect(() => {
    const audio = audioRef.current;
    if (audio && !active && !audio.paused) {
      audio.pause();
    }
  }, [active]);

  const toggle = async (): Promise<void> => {
    const audio = audioRef.current;
    if (!audio || !url) {
      new Notice(t("voice.fileUnavailable"), 5_000);
      return;
    }

    if (active && playing) {
      audio.pause();
      return;
    }

    onRequestActivate(entry.link);

    try {
      if (audio.paused) {
        await audio.play();
      } else {
        audio.pause();
      }
    } catch (error) {
      new Notice(t("voice.playFailed", { error: errorMessage(error) }));
    }
  };

  const openActions = (): void => {
    const file = resolveVaultFile(app, entry.link);
    openDjpModal(store, t("voice.actionsTitle"), (close) => (
      <MediaActionPanel
        close={close}
        hasFile={file !== null}
        onUnlink={async () => {
          const result = await store.removeAudio(entry.link, false);
          if (result.message) {
            new Notice(result.message);
          }
        }}
        onDelete={async () => {
          const result = await store.removeAudio(entry.link, true);
          if (result.message) {
            new Notice(result.message, 8_000);
          } else {
            new Notice(t("voice.trashed"), 3_000);
          }
        }}
      />
    ));
  };

  const name = entry.title ?? t("voice.defaultName", { index: index + 1 });

  return (
    <div
      className={cn(
        "djp-voice-item",
        active ? "is-active" : "",
        playing ? "is-playing" : "",
      )}
    >
      <audio
        ref={audioRef}
        src={url ?? undefined}
        preload="metadata"
        onEnded={() => setPlaying(false)}
      />

      <IconButton
        label={playing ? t("voice.stopAria", { name }) : t("voice.playAria", { name })}
        className="djp-play-button"
        onClick={() => void toggle()}
        disabled={!url}
      >
        {playing ? <Equalizer reduceMotion={reduceMotion} /> : "▶"}
      </IconButton>

      <div className="djp-voice-main">
        <div className="djp-voice-name" title={name}>
          {name} · {formatDuration(duration || entry.duration)}
        </div>

        {entry.tags.length > 0 ? (
          <div className="djp-voice-tags">
            {entry.tags.map((tag) => (
              <span key={tag} className="djp-voice-tag">
                #{tag}
              </span>
            ))}
          </div>
        ) : null}

        <input
          className="djp-audio-range"
          type="range"
          min={0}
          max={Math.max(1, duration)}
          step={0.1}
          value={currentTime}
          disabled={!url}
          aria-label={t("voice.seekAria")}
          onChange={(event) => {
            const value = Number(event.currentTarget.value);
            setCurrentTime(value);
            if (audioRef.current) {
              audioRef.current.currentTime = value;
            }
          }}
        />

        <div className="djp-voice-times">
          <span>{formatDuration(currentTime)}</span>
          <span>{formatDuration(duration || entry.duration)}</span>
        </div>
      </div>

      {readOnly ? null : (
        <>
          <IconButton
            label={t("voice.metaButton")}
            onClick={() => openAudioMetaEditor(store, entry)}
          >
            ✎
          </IconButton>
          <IconButton label={t("voice.actionsButton")} onClick={openActions}>
            ⋮
          </IconButton>
        </>
      )}
    </div>
  );
}

export function VoiceSection({
  data,
  readOnly = false,
}: {
  data: DayData;
  readOnly?: boolean;
}): ReactNode {
  const { store } = useDjpContext();
  const snapshot = useAppSnapshot();
  const reduceMotion = snapshot.settings.reduceMotion;
  const recorderRef = useRef<AudioRecorder | null>(null);
  const audioInput = useRef<HTMLInputElement>(null);
  const externalInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<
    "idle" | "starting" | "recording" | "finalizing"
  >("idle");
  const [seconds, setSeconds] = useState(0);
  const [activeLink, setActiveLink] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    const recorder = new AudioRecorder();
    recorderRef.current = recorder;

    return () => {
      recorder.cancel();
      recorderRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (status !== "recording") {
      return;
    }

    const timer = window.setInterval(() => setSeconds((value) => value + 1), 1_000);
    return () => window.clearInterval(timer);
  }, [status]);

  useEffect(() => {
    const flush = async (): Promise<void> => {
      const recorder = recorderRef.current;

      if (recorder?.active) {
        const recording = await recorder.stop();
        if (recording) {
          await store.addAudioBlob(recording.blob, recording.duration);
        }
        setStatus("idle");
      }
    };

    return store.registerFlusher(flush);
  }, [store]);

  const startRecording = async (): Promise<void> => {
    const recorder = recorderRef.current;
    if (!recorder) {
      return;
    }

    if (!recorder.isSupported) {
      setStatus("idle");
      setMessage(
        t("voice.recorderUnavailable"),
      );
      new Notice(t("voice.recordingUnavailable"), 6_000);
      return;
    }

    setStatus("starting");
    setMessage(null);

    try {
      await recorder.start();
      setSeconds(0);
      setStatus("recording");
    } catch (error) {
      recorder.cancel();
      setStatus("idle");
      const reason = errorMessage(error);
      setMessage(reason);
      new Notice(t("voice.startFailed", { reason }), 8_000);
    }
  };

  const stopRecording = async (): Promise<void> => {
    const recorder = recorderRef.current;
    if (!recorder) {
      return;
    }

    setStatus("finalizing");
    setMessage(null);

    try {
      const recording = await recorder.stop();
      if (recording) {
        await store.addAudioBlob(recording.blob, recording.duration);
        new Notice(t("voice.savedNotice"), 3_000);
      }
    } catch (error) {
      recorder.cancel();
      const reason = errorMessage(error);
      setMessage(reason);
      new Notice(t("voice.saveFailed", { reason }), 8_000);
    } finally {
      setStatus("idle");
      setSeconds(0);
    }
  };

  const importAudio = async (event: ChangeEvent<HTMLInputElement>): Promise<void> => {
    const file = event.currentTarget.files?.[0];
    event.currentTarget.value = "";

    if (!file) {
      return;
    }

    setStatus("finalizing");
    try {
      // Size-based duration estimate (~8 kB/s); the player replaces it with
      // the real duration once the metadata loads. Kept integer like the
      // recordings' stopwatch durations.
      await store.addAudioBlob(file, Math.max(1, Math.round(file.size / 8_000)));
      new Notice(t("voice.importedNotice"), 3_000);
    } catch (error) {
      new Notice(t("voice.importFailed", { error: errorMessage(error) }), 8_000);
    } finally {
      setStatus("idle");
    }
  };

  // Read-only: player only — no capture, import, hints or destructive menus.
  if (readOnly) {
    return (
      <section className="djp-voice-section" aria-label={t("voice.sectionAria")}>
        {data.audio.length > 0 ? (
          <div className="djp-voice-list">
            {data.audio.map((entry, index) => (
              <AudioPlayer
                key={entry.link}
                entry={entry}
                index={index}
                active={activeLink === entry.link}
                readOnly={readOnly}
                reduceMotion={reduceMotion}
                onRequestActivate={setActiveLink}
              />
            ))}
          </div>
        ) : (
          <div className="djp-voice-empty">{t("voice.empty")}</div>
        )}
      </section>
    );
  }

  return (
    <section className="djp-voice-section" aria-label={t("voice.sectionAria")}>
      <input
        ref={audioInput}
        type="file"
        accept="audio/*"
        hidden
        onChange={(event) => void importAudio(event)}
      />
      <input
        ref={externalInput}
        type="file"
        accept="audio/*"
        hidden
        onChange={(event) => void importAudio(event)}
      />

      <div className="djp-recorder-row">
        <div className="djp-recorder-status">
          <span className="djp-recorder-timer" aria-live="polite">
            {status === "recording" ? <span className="djp-rec-dot" /> : null}
            {formatDuration(seconds)}
          </span>
          <div className="djp-recorder-caption">
            {status === "idle" && t("voice.idleHint")}
            {status === "starting" && t("voice.startingHint")}
            {status === "recording" && t("voice.recordingHint")}
            {status === "finalizing" && t("voice.finalizingHint")}
          </div>
        </div>

        {status === "recording" ? (
          <Button tone="danger" size="large" onClick={() => void stopRecording()}>
            {t("voice.stop")}
          </Button>
        ) : (
          <Button
            tone="primary"
            size="large"
            disabled={status !== "idle"}
            onClick={() => void startRecording()}
          >
            {t("voice.record")}
          </Button>
        )}
      </div>

      <div className="djp-recorder-actions">
        <Button size="large" onClick={() => audioInput.current?.click()}>
          {t("voice.import")}
        </Button>
        <Button
          size="large"
          onClick={() => externalInput.current?.click()}
        >
          {t("voice.externalRecorder")}
        </Button>
      </div>

      {message ? (
        <div className="djp-recorder-message" role="status">
          {message}
        </div>
      ) : null}

      {data.audio.length > 0 ? (
        <>
          <SectionTitle>{t("voice.listTitle")}</SectionTitle>
          <div className="djp-voice-list">
            {data.audio.map((entry, index) => (
              <AudioPlayer
                key={entry.link}
                entry={entry}
                index={index}
                active={activeLink === entry.link}
                readOnly={readOnly}
                reduceMotion={reduceMotion}
                onRequestActivate={setActiveLink}
              />
            ))}
          </div>
        </>
      ) : null}

      <div className="djp-voice-hint">
        {t("voice.externalHint")}
      </div>
    </section>
  );
}
