import "dotenv/config";
import express from "express";
import http from "http";
import path from "path";
import { WebSocketServer, WebSocket } from "ws";
import {
  GoogleGenAI,
  Modality,
  type LiveServerMessage,
} from "@google/genai";

// Dedicated module-scope v1beta client for Gemini Live API (BidiGenerateContent)
export const liveAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: "v1beta",
  httpOptions: {
    headers: {
      "User-Agent": "aistudio-build",
    },
  },
});

interface StartSessionMessage {
  type: "start";
  sportLabel?: string;
  glossaryPrompt?: string;
  voiceName?: string;
  targetLanguageCode?: string;
  speedMode?: "hybrid-fast" | "live-translate-only";
}

interface AudioChunkMessage {
  type: "audio";
  data: string;
}

type ClientWsMessage = StartSessionMessage | AudioChunkMessage;

type LiveSession = Awaited<ReturnType<typeof liveAi.live.connect>>;

function safeSend(ws: WebSocket, payload: Record<string, unknown>) {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function appendPhrase(base: string, addition: string): string {
  const a = addition.trim();
  if (!a) return base;
  if (!base) return a;
  const needsSpace = !/\s$/.test(base) && !/^[.,!?;:)'"…]/.test(a);
  return needsSpace ? `${base} ${a}` : `${base}${a}`;
}

async function startServer() {
  const app = express();
  app.use(express.json());

  app.get("/api/health", (_req, res) => {
    res.json({
      ok: true,
      hasApiKey: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  app.get("/api/voices", async (_req, res) => {
    const fallbackVoices = [
      { id: "mirror", display_name: "Orijinal Sese Benzet (Varsayılan)" },
      { id: "Zephyr", display_name: "Zephyr (Doğal / Dengeli)" },
      { id: "Kore", display_name: "Kore (Net / Spiker)" },
      { id: "Puck", display_name: "Puck (Enerjik)" },
      { id: "Charon", display_name: "Charon (Derin / Tok)" },
      { id: "Fenrir", display_name: "Fenrir (Dinamik)" },
    ];
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.json({ voices: fallbackVoices });
        return;
      }
      const result = await liveAi.voices.list({
        type: ["prebuilt"],
        page_size: 20,
      });
      const fetched = (result.voices ?? []).slice(0, 12).map((v) => ({
        id: v.id,
        display_name: v.display_name || v.id,
        gender: v.gender,
        accent: v.accent,
      }));
      res.json({
        voices: [
          { id: "mirror", display_name: "Orijinal Sese Benzet (Varsayılan)" },
          ...(fetched.length > 0 ? fetched : fallbackVoices.slice(1)),
        ],
      });
    } catch {
      res.json({ voices: fallbackVoices });
    }
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ noServer: true });

  server.on("upgrade", (req, socket, head) => {
    try {
      const url = new URL(req.url || "/", "http://localhost");
      if (url.pathname === "/ws/translate") {
        wss.handleUpgrade(req, socket, head, (ws) => {
          wss.emit("connection", ws, req);
        });
      }
    } catch {
      socket.destroy();
    }
  });

  wss.on("connection", (clientWs) => {
    let translateSession: LiveSession | null = null;
    let translatePromise: Promise<LiveSession> | null = null;
    let transcribeSession: LiveSession | null = null;
    let transcribePromise: Promise<LiveSession> | null = null;

    let isClosing = false;
    let translateReady = false;
    let transcribeReady = false;

    const cleanupSessions = () => {
      translateReady = false;
      transcribeReady = false;
      if (translateSession) {
        try {
          translateSession.close();
        } catch {
          // ignore
        }
        translateSession = null;
      }
      if (transcribeSession) {
        try {
          transcribeSession.close();
        } catch {
          // ignore
        }
        transcribeSession = null;
      }
      translatePromise = null;
      transcribePromise = null;
    };

    const connectSessions = async (opts: StartSessionMessage) => {
      if (!process.env.GEMINI_API_KEY) {
        safeSend(clientWs, {
          type: "error",
          message:
            "GEMINI_API_KEY yapılandırılmamış. Ayarlar > Secrets panelinden anahtarı ekleyin.",
        });
        return;
      }

      const speedMode = opts.speedMode || "hybrid-fast";
      const targetLang = opts.targetLanguageCode || "tr";
      const voiceName =
        opts.voiceName && opts.voiceName !== "mirror" ? opts.voiceName : undefined;
      const glossaryText = (opts.glossaryPrompt || "").trim();
      const sportLabel = (opts.sportLabel || "Spor").trim();

      const translateInstruction =
        glossaryText.length > 0
          ? `Translate spoken ${sportLabel} audio into natural, idiomatic Turkish subtitles. Keep player and team names accurate and apply these sports terms: ${glossaryText}`
          : `Translate spoken ${sportLabel} audio into natural, idiomatic Turkish subtitles.`;

      let readySent = false;
      const maybeEmitReady = () => {
        if (readySent) return;
        if (translateReady) {
          readySent = true;
          safeSend(clientWs, { type: "ready" });
        }
      };

      // 1. Primary Live Speech-to-Speech + Synchronized EN/TR Transcription (zero REST quota burn!)
      const connectLiveTranslate = async (allowInstruction: boolean) => {
        const config: Record<string, unknown> = {
          responseModalities: [Modality.AUDIO],
          inputAudioTranscription: {},
          outputAudioTranscription: {},
          translationConfig: {
            targetLanguageCode: targetLang,
            echoTargetLanguage: false,
          },
        };

        if (voiceName) {
          config.speechConfig = {
            voiceConfig: {
              prebuiltVoiceConfig: { voiceName },
            },
          };
        }

        if (allowInstruction && translateInstruction) {
          config.systemInstruction = translateInstruction;
        }

        let opened = false;
        let retriedWithoutInstruction = false;

        const attempt = async (withInstr: boolean) => {
          if (!withInstr) delete config.systemInstruction;
          translatePromise = liveAi.live.connect({
            model: "gemini-4-live-translate",
            config: config as Parameters<typeof liveAi.live.connect>[0]["config"],
            callbacks: {
              onopen: () => {
                opened = true;
                translateReady = true;
                maybeEmitReady();
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (!content) return;

                if (content.inputTranscription?.text) {
                  safeSend(clientWs, {
                    type: "inputTranscript",
                    text: content.inputTranscription.text,
                  });
                }

                if (content.outputTranscription?.text) {
                  safeSend(clientWs, {
                    type: "outputTranscript",
                    text: content.outputTranscription.text,
                  });
                }

                if (content.turnComplete) {
                  safeSend(clientWs, { type: "turnComplete" });
                }

                if (content.interrupted) {
                  safeSend(clientWs, { type: "interrupted" });
                }

                for (const part of content.modelTurn?.parts ?? []) {
                  if (part.inlineData?.data) {
                    safeSend(clientWs, {
                      type: "audio",
                      data: part.inlineData.data,
                    });
                  }
                }
              },
              onerror: (err: unknown) => {
                if (
                  !opened &&
                  withInstr &&
                  !retriedWithoutInstruction &&
                  !isClosing
                ) {
                  retriedWithoutInstruction = true;
                  void attempt(false);
                  return;
                }
                const msg =
                  err instanceof Error
                    ? err.message
                    : "Canlı çeviri bağlantısında hata oluştu.";
                safeSend(clientWs, { type: "error", message: msg });
              },
              onclose: (ev: { code?: number; reason?: string }) => {
                translateReady = false;
                if (
                  !opened &&
                  withInstr &&
                  !retriedWithoutInstruction &&
                  !isClosing &&
                  ev?.code === 1007
                ) {
                  retriedWithoutInstruction = true;
                  void attempt(false);
                  return;
                }
                if (!isClosing) {
                  safeSend(clientWs, {
                    type: "closed",
                    code: ev?.code,
                    reason: ev?.reason,
                  });
                }
              },
            },
          });

          try {
            translateSession = await translatePromise;
          } catch (err) {
            if (withInstr && !retriedWithoutInstruction && !isClosing) {
              retriedWithoutInstruction = true;
              await attempt(false);
              return;
            }
            const message =
              err instanceof Error
                ? err.message
                : "Gemini Live API oturumu başlatılamadı.";
            safeSend(clientWs, { type: "error", message });
          }
        };

        await attempt(allowInstruction);
      };

      // 2. Auxiliary instant ASR stream (gemini-3.5-transcribe-live) for <300ms "Duyulan" live ticker
      const connectLiveTranscribe = async () => {
        let committedPhrase = "";
        let latestInterim = "";
        let clearTimer: ReturnType<typeof setTimeout> | null = null;

        try {
          transcribePromise = liveAi.live.connect({
            model: "gemini-3.5-transcribe-live",
            config: {
              responseModalities: [Modality.TEXT],
              inputAudioTranscription: {
                languageCodes: [],
              },
            },
            callbacks: {
              onopen: () => {
                transcribeReady = true;
              },
              onmessage: (message: LiveServerMessage) => {
                const content = message.serverContent;
                if (!content) return;

                if (content.interimInputTranscription?.text) {
                  if (clearTimer) {
                    clearTimeout(clearTimer);
                    clearTimer = null;
                  }
                  latestInterim = content.interimInputTranscription.text;
                  safeSend(clientWs, {
                    type: "heardLive",
                    text: appendPhrase(committedPhrase, latestInterim),
                  });
                }

                if (content.inputTranscription?.text) {
                  if (clearTimer) {
                    clearTimeout(clearTimer);
                    clearTimer = null;
                  }
                  committedPhrase = appendPhrase(
                    committedPhrase,
                    content.inputTranscription.text
                  );
                  latestInterim = "";
                  safeSend(clientWs, {
                    type: "heardLive",
                    text: committedPhrase,
                  });

                  // Keep only the current short phrase in the "Duyulan" ticker
                  const words = committedPhrase.split(/\s+/).filter(Boolean);
                  if (words.length >= 16 || /[.!?…]["']?$/.test(committedPhrase)) {
                    committedPhrase = "";
                  } else {
                    clearTimer = setTimeout(() => {
                      committedPhrase = "";
                    }, 900);
                  }
                }
              },
              onerror: () => {
                // Non-fatal auxiliary ticker; keep primary translation session running
              },
              onclose: () => {
                transcribeReady = false;
                if (clearTimer) {
                  clearTimeout(clearTimer);
                  clearTimer = null;
                }
              },
            },
          });

          transcribeSession = await transcribePromise;
        } catch {
          // Non-fatal auxiliary ticker
        }
      };

      if (speedMode === "hybrid-fast") {
        await Promise.all([connectLiveTranslate(true), connectLiveTranscribe()]);
      } else {
        await connectLiveTranslate(true);
      }
    };

    clientWs.on("message", async (raw) => {
      try {
        const parsed = JSON.parse(raw.toString()) as ClientWsMessage;
        if (parsed.type === "start") {
          cleanupSessions();
          await connectSessions(parsed);
          return;
        }

        if (parsed.type === "audio" && parsed.data) {
          const audioInput = {
            audio: {
              data: parsed.data,
              mimeType: "audio/pcm;rate=16000",
            },
          };

          if (translatePromise && translateReady) {
            void translatePromise.then((s) => {
              if (!isClosing && translateReady) {
                s.sendRealtimeInput(audioInput);
              }
            });
          }

          if (transcribePromise && transcribeReady) {
            void transcribePromise.then((s) => {
              if (!isClosing && transcribeReady) {
                s.sendRealtimeInput(audioInput);
              }
            });
          }
        }
      } catch (err) {
        const message =
          err instanceof Error ? err.message : "Ses paketi işlenemedi.";
        safeSend(clientWs, { type: "error", message });
      }
    });

    clientWs.on("close", () => {
      isClosing = true;
      cleanupSessions();
    });
  });

  if (process.env.NODE_ENV !== "production") {
    if (!process.env.DISABLE_HMR) {
      process.env.DISABLE_HMR = "true";
    }
    const { createServer: createViteServer } = await import("vite");
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
        hmr: false,
        ws: {
          server,
          path: "/__vite_hmr",
        },
      },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path.join(distDir, "index.html"));
    });
  }

  const port = Number(process.env.PORT) || 3000;
  server.listen(port, "0.0.0.0", () => {
    console.log(`SahaAltı server listening on http://0.0.0.0:${port}`);
  });
}

startServer().catch((err) => {
  console.error("Failed to start server:", err);
  process.exit(1);
});
