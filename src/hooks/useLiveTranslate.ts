import { useCallback, useEffect, useRef, useState } from "react";
import type {
  AudioSourceMode,
  ConnectionState,
  SubtitleTurn,
  TranslationSpeedMode,
} from "../types/subtitle";
import {
  clearScheduledPlayback,
  float32ToPcm16Base64,
  schedulePcm24kChunk,
} from "../utils/audioPipeline";

interface StartTranslateOptions {
  sourceMode: AudioSourceMode;
  micDeviceId?: string;
  videoElement?: HTMLVideoElement | null;
  sportLabel: string;
  glossaryPrompt: string;
  voiceName: string;
  speedMode: TranslationSpeedMode;
}

function formatClockTime(): string {
  const now = new Date();
  return now.toLocaleTimeString("tr-TR", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
}

function appendChunk(prev: string, chunk: string): string {
  if (!chunk) return prev;
  if (!prev) return chunk.trimStart();
  const needsSpace =
    !/\s$/.test(prev) && !/^\s/.test(chunk) && !/^[.,!?;:)'"…]/.test(chunk);
  return needsSpace ? `${prev} ${chunk}` : `${prev}${chunk}`;
}

export function useLiveTranslate() {
  const [connectionState, setConnectionState] =
    useState<ConnectionState>("idle");
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [completedTurns, setCompletedTurns] = useState<SubtitleTurn[]>([]);
  const [liveOriginal, setLiveOriginal] = useState<string>("");
  const [liveTurkish, setLiveTurkish] = useState<string>("");
  const [heardLive, setHeardLive] = useState<string>("");
  const [audioLevel, setAudioLevel] = useState<number>(0);
  const [dubEnabled, setDubEnabled] = useState<boolean>(false);
  const [dubVolume, setDubVolume] = useState<number>(0.75);

  const wsRef = useRef<WebSocket | null>(null);
  const inputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputAudioCtxRef = useRef<AudioContext | null>(null);
  const outputGainRef = useRef<GainNode | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const sourceNodeRef = useRef<AudioNode | null>(null);
  const videoSourceMapRef = useRef<
    WeakMap<HTMLVideoElement, MediaElementAudioSourceNode>
  >(new WeakMap());
  const analyserRef = useRef<AnalyserNode | null>(null);
  const levelRafRef = useRef<number | null>(null);

  const nextStartTimeRef = useRef<number>(0);
  const activeSourcesRef = useRef<Set<AudioBufferSourceNode>>(new Set());

  const liveOriginalRef = useRef<string>("");
  const liveTurkishRef = useRef<string>("");
  const activeSegmentIdRef = useRef<number>(1);
  const isStoppingRef = useRef<boolean>(false);

  // Sync dubbing volume to GainNode in real time
  useEffect(() => {
    if (outputGainRef.current && outputAudioCtxRef.current) {
      const targetGain = dubEnabled ? dubVolume : 0;
      outputGainRef.current.gain.setTargetAtTime(
        targetGain,
        outputAudioCtxRef.current.currentTime,
        0.02
      );
    }
  }, [dubEnabled, dubVolume]);

  const commitActiveTurn = useCallback(() => {
    const orig = liveOriginalRef.current.trim();
    const tr = liveTurkishRef.current.trim();
    if (!orig && !tr) return;

    const turn: SubtitleTurn = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
      timestamp: formatClockTime(),
      originalText: orig,
      turkishText: tr || orig,
      isFinal: true,
    };

    setCompletedTurns((prev) => [...prev.slice(-79), turn]);
    liveOriginalRef.current = "";
    liveTurkishRef.current = "";
    setLiveOriginal("");
    setLiveTurkish("");
  }, []);

  const stopSession = useCallback(() => {
    isStoppingRef.current = true;

    if (levelRafRef.current !== null) {
      cancelAnimationFrame(levelRafRef.current);
      levelRafRef.current = null;
    }
    setAudioLevel(0);
    setHeardLive("");

    commitActiveTurn();

    if (processorRef.current) {
      processorRef.current.onaudioprocess = null;
      try {
        processorRef.current.disconnect();
      } catch {
        // ignore
      }
      processorRef.current = null;
    }

    if (sourceNodeRef.current) {
      try {
        sourceNodeRef.current.disconnect();
      } catch {
        // ignore
      }
      sourceNodeRef.current = null;
    }

    if (analyserRef.current) {
      try {
        analyserRef.current.disconnect();
      } catch {
        // ignore
      }
      analyserRef.current = null;
    }

    if (mediaStreamRef.current) {
      for (const track of mediaStreamRef.current.getTracks()) {
        track.stop();
      }
      mediaStreamRef.current = null;
    }

    if (inputAudioCtxRef.current) {
      void inputAudioCtxRef.current.close().catch(() => {});
      inputAudioCtxRef.current = null;
    }

    clearScheduledPlayback(nextStartTimeRef, activeSourcesRef);

    if (outputAudioCtxRef.current) {
      void outputAudioCtxRef.current.close().catch(() => {});
      outputAudioCtxRef.current = null;
      outputGainRef.current = null;
    }

    if (wsRef.current) {
      try {
        wsRef.current.close();
      } catch {
        // ignore
      }
      wsRef.current = null;
    }

    setConnectionState("idle");
  }, [commitActiveTurn]);

  const startSession = useCallback(
    async (options: StartTranslateOptions) => {
      stopSession();
      isStoppingRef.current = false;
      setErrorMessage(null);
      setConnectionState("connecting");

      try {
        // 1. Obtain audio stream based on selected source
        const inputAudioCtx = new AudioContext({ sampleRate: 16000 });
        if (inputAudioCtx.state === "suspended") {
          await inputAudioCtx.resume();
        }
        inputAudioCtxRef.current = inputAudioCtx;

        const outputAudioCtx = new AudioContext({ sampleRate: 24000 });
        if (outputAudioCtx.state === "suspended") {
          await outputAudioCtx.resume();
        }
        const gainNode = outputAudioCtx.createGain();
        gainNode.gain.value = dubEnabled ? dubVolume : 0;
        gainNode.connect(outputAudioCtx.destination);
        outputAudioCtxRef.current = outputAudioCtx;
        outputGainRef.current = gainNode;

        let sourceNode: AudioNode;

        if (options.sourceMode === "tab") {
          const displayStream = await navigator.mediaDevices.getDisplayMedia({
            video: true,
            audio: {
              echoCancellation: false,
              noiseSuppression: false,
              autoGainControl: false,
            } as MediaTrackConstraints,
          });

          const audioTracks = displayStream.getAudioTracks();
          if (audioTracks.length === 0) {
            for (const t of displayStream.getTracks()) t.stop();
            throw new Error(
              "Seçilen sekme veya ekranda ses paylaşımı açık değil. Lütfen 'Sekme sesini paylaş' kutucuğunu işaretleyin veya Firefox için Mikrofon / Sanal Kablo modunu kullanın."
            );
          }

          // Stop video track immediately since we only need the audio stream
          for (const vt of displayStream.getVideoTracks()) {
            vt.stop();
          }

          audioTracks[0].onended = () => {
            if (!isStoppingRef.current) {
              stopSession();
            }
          };

          mediaStreamRef.current = displayStream;
          sourceNode = inputAudioCtx.createMediaStreamSource(displayStream);
        } else if (options.sourceMode === "video-file") {
          const videoEl = options.videoElement;
          if (!videoEl || !videoEl.src) {
            throw new Error("Lütfen önce test etmek için bir video dosyası seçin.");
          }
          let mediaElSource = videoSourceMapRef.current.get(videoEl);
          if (!mediaElSource) {
            mediaElSource = inputAudioCtx.createMediaElementSource(videoEl);
            videoSourceMapRef.current.set(videoEl, mediaElSource);
          }
          // Keep video audible through speakers while capturing
          mediaElSource.connect(inputAudioCtx.destination);
          sourceNode = mediaElSource;
          if (videoEl.paused) {
            await videoEl.play().catch(() => {});
          }
        } else {
          const micConstraints: MediaTrackConstraints = {
            echoCancellation: false,
            noiseSuppression: false,
            autoGainControl: true,
          };
          if (options.micDeviceId) {
            micConstraints.deviceId = { exact: options.micDeviceId };
          }
          const micStream = await navigator.mediaDevices.getUserMedia({
            audio: micConstraints,
          });
          mediaStreamRef.current = micStream;
          sourceNode = inputAudioCtx.createMediaStreamSource(micStream);
        }

        sourceNodeRef.current = sourceNode;

        // Analyser for live signal meter
        const analyser = inputAudioCtx.createAnalyser();
        analyser.fftSize = 256;
        analyserRef.current = analyser;
        sourceNode.connect(analyser);

        const dataArray = new Uint8Array(analyser.frequencyBinCount);
        const updateLevel = () => {
          if (!analyserRef.current) return;
          analyserRef.current.getByteTimeDomainData(dataArray);
          let sumSq = 0;
          for (let i = 0; i < dataArray.length; i++) {
            const norm = (dataArray[i] - 128) / 128;
            sumSq += norm * norm;
          }
          const rms = Math.sqrt(sumSq / dataArray.length);
          setAudioLevel(Math.min(100, Math.round(rms * 280)));
          levelRafRef.current = requestAnimationFrame(updateLevel);
        };
        levelRafRef.current = requestAnimationFrame(updateLevel);

        // 2. Open WebSocket to our backend bridge
        const wsProtocol =
          window.location.protocol === "https:" ? "wss:" : "ws:";
        const ws = new WebSocket(`${wsProtocol}//${window.location.host}/ws/translate`);
        wsRef.current = ws;

        // Ultra-low latency capture buffer (~42–64ms per chunk)
        const bufferSize = inputAudioCtx.sampleRate >= 44100 ? 2048 : 1024;
        const processor = inputAudioCtx.createScriptProcessor(bufferSize, 1, 1);
        processorRef.current = processor;

        // Route processor through a zero-gain sink so onaudioprocess fires without echoing mic
        const silentSink = inputAudioCtx.createGain();
        silentSink.gain.value = 0;
        sourceNode.connect(processor);
        processor.connect(silentSink);
        silentSink.connect(inputAudioCtx.destination);

        let socketReadyForAudio = false;

        ws.onopen = () => {
          ws.send(
            JSON.stringify({
              type: "start",
              sportLabel: options.sportLabel,
              glossaryPrompt: options.glossaryPrompt,
              voiceName: options.voiceName,
              speedMode: options.speedMode,
              targetLanguageCode: "tr",
            })
          );
        };

        processor.onaudioprocess = (event) => {
          if (!socketReadyForAudio || ws.readyState !== WebSocket.OPEN) return;
          const channelData = event.inputBuffer.getChannelData(0);
          const base64Pcm = float32ToPcm16Base64(
            channelData,
            inputAudioCtx.sampleRate
          );
          ws.send(JSON.stringify({ type: "audio", data: base64Pcm }));
        };

        ws.onmessage = (event) => {
          try {
            const msg = JSON.parse(event.data) as {
              type: string;
              text?: string;
              data?: string;
              message?: string;
              code?: number;
              reason?: string;
            };

            if (msg.type === "ready") {
              socketReadyForAudio = true;
              setConnectionState("live");
              return;
            }

            // Instant <300ms auxiliary English ticker from gemini-3.5-transcribe-live
            if (msg.type === "heardLive" && msg.text !== undefined) {
              setHeardLive(msg.text);
              return;
            }

            // Synchronized 1:1 EN + TR transcripts from gemini-4-live-translate
            if (msg.type === "inputTranscript" && msg.text) {
              const updated = appendChunk(liveOriginalRef.current, msg.text);
              liveOriginalRef.current = updated;
              setLiveOriginal(updated);
              return;
            }

            if (msg.type === "outputTranscript" && msg.text) {
              const updated = appendChunk(liveTurkishRef.current, msg.text);
              liveTurkishRef.current = updated;
              setLiveTurkish(updated);
              return;
            }

            if (msg.type === "turnComplete") {
              commitActiveTurn();
              return;
            }

            if (msg.type === "interrupted") {
              clearScheduledPlayback(nextStartTimeRef, activeSourcesRef);
              commitActiveTurn();
              return;
            }

            if (msg.type === "audio" && msg.data && outputAudioCtxRef.current && outputGainRef.current) {
              schedulePcm24kChunk(
                outputAudioCtxRef.current,
                outputGainRef.current,
                msg.data,
                nextStartTimeRef,
                activeSourcesRef
              );
              return;
            }

            if (msg.type === "error") {
              setErrorMessage(
                msg.message || "Canlı çeviri sırasında bir hata oluştu."
              );
              setConnectionState("error");
              socketReadyForAudio = false;
              return;
            }

            if (msg.type === "closed" && !isStoppingRef.current) {
              socketReadyForAudio = false;
              if (msg.code && msg.code !== 1000) {
                setErrorMessage(
                  msg.reason || `Oturum kapandı (kod: ${msg.code}). Tekrar başlatmayı deneyin.`
                );
                setConnectionState("error");
              } else {
                setConnectionState("idle");
              }
            }
          } catch {
            // ignore malformed frame
          }
        };

        ws.onerror = () => {
          if (!isStoppingRef.current) {
            setErrorMessage("WebSocket bağlantısı kurulamadı.");
            setConnectionState("error");
          }
        };

        ws.onclose = () => {
          socketReadyForAudio = false;
          if (!isStoppingRef.current) {
            setConnectionState((prev) => (prev === "error" ? "error" : "idle"));
          }
        };
      } catch (err) {
        stopSession();
        const message =
          err instanceof Error
            ? err.message
            : "Ses kaynağına erişilemedi. Tarayıcı izinlerini kontrol edin.";
        setErrorMessage(message);
        setConnectionState("error");
      }
    },
    [commitActiveTurn, dubEnabled, dubVolume, stopSession]
  );

  const clearHistory = useCallback(() => {
    setCompletedTurns([]);
    liveOriginalRef.current = "";
    liveTurkishRef.current = "";
    setLiveOriginal("");
    setLiveTurkish("");
    setHeardLive("");
  }, []);

  useEffect(() => {
    return () => {
      stopSession();
    };
  }, [stopSession]);

  return {
    connectionState,
    errorMessage,
    completedTurns,
    liveOriginal,
    liveTurkish,
    heardLive,
    audioLevel,
    dubEnabled,
    setDubEnabled,
    dubVolume,
    setDubVolume,
    startSession,
    stopSession,
    clearHistory,
  };
}
