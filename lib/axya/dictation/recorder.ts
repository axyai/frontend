import { streamLevelSource, type LevelSource } from "@razzui/ui/lib/voice";

/* The microphone for one dictation: opened by a press and never before, recorded by the browser's MediaRecorder into memory, and read for its loudness by an analyser, so the waveform shows what is heard. It records its own stream, so it is opened here rather than through a level-only source. `stop()` hands back the clip and `cancel()` throws it away; either one, or a failure while opening, stops every track and closes the audio context, so the browser's recording mark goes away. */

export type MicrophoneFailure = "denied" | "missing" | "busy" | "unsupported";

export class MicrophoneError extends Error {
  constructor(readonly failure: MicrophoneFailure) {
    super(failure);
    this.name = "MicrophoneError";
  }
}

export type Clip = { blob: Blob; durationMs: number };

export type Recording = {
  source: LevelSource;
  /* performance.now() when the recording began. */
  startedAt: number;
  stop: () => Promise<Clip>;
  cancel: () => void;
};

/* What MediaRecorder writes, in order of preference: Opus in WebM (Chrome, Firefox, Edge), then MP4 (Safari), then Ogg. */
const recorderTypes = ["audio/webm;codecs=opus", "audio/webm", "audio/mp4", "audio/ogg;codecs=opus"];
/* Speech needs little: 48 kbit/s keeps five minutes under 2 MB. */
const BITS_PER_SECOND = 48_000;

const failures: Record<string, MicrophoneFailure> = {
  NotAllowedError: "denied",
  SecurityError: "denied",
  NotFoundError: "missing",
  OverconstrainedError: "missing",
  NotReadableError: "busy",
  AbortError: "busy",
};

/* Asks for the microphone and starts recording. Call it from the press itself, so a browser that starts audio only from a gesture starts the analyser running. `onLost` is called when the microphone goes away mid-recording (unplugged, or its permission withdrawn). Rejects with a MicrophoneError. */
export async function openRecording(onLost: () => void): Promise<Recording> {
  const media = typeof navigator === "undefined" ? undefined : navigator.mediaDevices;
  if (!media?.getUserMedia || typeof MediaRecorder === "undefined" || typeof AudioContext === "undefined") throw new MicrophoneError("unsupported");
  const type = recorderTypes.find((candidate) => MediaRecorder.isTypeSupported(candidate));
  let context: AudioContext;
  try {
    context = new AudioContext();
  } catch {
    throw new MicrophoneError("unsupported");
  }
  let stream: MediaStream | null = null;
  const release = () => {
    for (const track of stream?.getTracks() ?? []) track.stop();
    void context.close().catch(() => undefined);
  };
  try {
    stream = await media.getUserMedia({ audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true, channelCount: 1 } });
    if (context.state === "suspended") await context.resume().catch(() => undefined);

    const recorder = new MediaRecorder(stream, { ...(type ? { mimeType: type } : {}), audioBitsPerSecond: BITS_PER_SECOND });
    const chunks: Blob[] = [];
    recorder.addEventListener("dataavailable", (event) => {
      if (event.data.size > 0) chunks.push(event.data);
    });
    let live = true;
    for (const track of stream.getAudioTracks())
      track.addEventListener("ended", () => {
        if (live) onLost();
      });
    recorder.start(1000);
    const startedAt = performance.now();

    /* The kit's level source over this stream (@razzui/ui/lib/voice), silent once the recording ends. */
    const source: LevelSource = streamLevelSource(context, stream, () => live);

    const end = () => {
      live = false;
      release();
    };
    return {
      source,
      startedAt,
      stop: () =>
        new Promise<Clip>((resolve) => {
          const durationMs = performance.now() - startedAt;
          const finish = () => {
            end();
            resolve({ blob: new Blob(chunks, { type: recorder.mimeType || type || "audio/webm" }), durationMs });
          };
          if (recorder.state === "inactive") finish();
          else {
            recorder.addEventListener("stop", finish, { once: true });
            recorder.stop();
          }
        }),
      cancel: () => {
        if (recorder.state !== "inactive") recorder.stop();
        chunks.length = 0;
        end();
      },
    };
  } catch (reason) {
    release();
    if (reason instanceof MicrophoneError) throw reason;
    throw new MicrophoneError(failures[reason instanceof DOMException ? reason.name : ""] ?? "busy");
  }
}
