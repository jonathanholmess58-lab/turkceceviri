import { useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  Copy,
  FileVideo,
  Mic,
  Monitor,
  Play,
  Square,
  Trash2,
  Volume2,
  VolumeX,
} from "lucide-react";
import { BrowserGuide } from "./components/BrowserGuide";
import {
  DraggableSubtitleHud,
  PipButtonsBar,
  useFloatingWindows,
} from "./components/FloatingOverlayWindows";
import { InspectorPanel } from "./components/InspectorPanel";
import { buildGlossaryPrompt, SPORT_PROFILES } from "./data/sportsGlossary";
import { useLiveTranslate } from "./hooks/useLiveTranslate";
import type {
  AudioSourceMode,
  GlossaryTerm,
  SportProfileId,
  SubtitleFontSettings,
  TranslationSpeedMode,
  VoiceOption,
} from "./types/subtitle";

const STORAGE_SETTINGS_KEY = "sahaalti_font_settings_v1";
const STORAGE_GLOSSARY_KEY = "sahaalti_custom_terms_v1";
const STORAGE_PROFILE_KEY = "sahaalti_sport_profile_v1";
const STORAGE_SPEED_KEY = "sahaalti_speed_mode_v1";

const DEFAULT_FONT_SETTINGS: SubtitleFontSettings = {
  fontFamily: "Plus Jakarta Sans",
  fontSize: 28,
  fontWeight: 700,
  textColor: "#FFFFFF",
  bgOpacity: 80,
  textShadow: true,
  showOriginal: true,
  maxLines: 2,
};

function loadJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [activeView, setActiveView] = useState<"studio" | "glossary" | "guide">(
    "studio"
  );
  const [sidebarTab, setSidebarTab] = useState<"style" | "glossary">("style");

  const [fontSettings, setFontSettings] = useState<SubtitleFontSettings>(() => ({
    ...DEFAULT_FONT_SETTINGS,
    ...loadJsonStorage<Partial<SubtitleFontSettings>>(STORAGE_SETTINGS_KEY, {}),
  }));

  const [sportProfileId, setSportProfileId] = useState<SportProfileId>(() => {
    const saved = localStorage.getItem(STORAGE_PROFILE_KEY);
    if (
      saved === "nba" ||
      saved === "nba2k" ||
      saved === "football" ||
      saved === "general"
    ) {
      return saved;
    }
    return "nba";
  });

  const [glossaryEnabled, setGlossaryEnabled] = useState<boolean>(true);
  const [customTerms, setCustomTerms] = useState<GlossaryTerm[]>(() =>
    loadJsonStorage<GlossaryTerm[]>(STORAGE_GLOSSARY_KEY, [])
  );

  const [sourceMode, setSourceMode] = useState<AudioSourceMode>(() => {
    const isFirefox =
      typeof navigator !== "undefined" &&
      navigator.userAgent.toLowerCase().includes("firefox");
    return isFirefox ? "mic" : "tab";
  });

  const [speedMode, setSpeedMode] = useState<TranslationSpeedMode>(() => {
    const saved = localStorage.getItem(STORAGE_SPEED_KEY);
    return saved === "live-translate-only" ? "live-translate-only" : "hybrid-fast";
  });

  const [audioDevices, setAudioDevices] = useState<MediaDeviceInfo[]>([]);
  const [selectedDeviceId, setSelectedDeviceId] = useState<string>("");
  const [videoFileUrl, setVideoFileUrl] = useState<string | null>(null);
  const [videoFileName, setVideoFileName] = useState<string>("");
  const videoElRef = useRef<HTMLVideoElement | null>(null);

  const [voices, setVoices] = useState<VoiceOption[]>([
    { id: "mirror", display_name: "Orijinal Sese Benzet (Varsayılan)" },
    { id: "Zephyr", display_name: "Zephyr (Doğal / Dengeli)" },
    { id: "Kore", display_name: "Kore (Net / Spiker)" },
    { id: "Puck", display_name: "Puck (Enerjik)" },
    { id: "Charon", display_name: "Charon (Derin / Tok)" },
    { id: "Fenrir", display_name: "Fenrir (Dinamik)" },
  ]);
  const [selectedVoice, setSelectedVoice] = useState<string>("mirror");
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [showFirefoxPipMonitor, setShowFirefoxPipMonitor] = useState<boolean>(
    () =>
      typeof navigator !== "undefined" &&
      navigator.userAgent.toLowerCase().includes("firefox")
  );

  const {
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
  } = useLiveTranslate();

  const isLive = connectionState === "live";
  const isConnecting = connectionState === "connecting";
  const isActive = isLive || isConnecting;

  const updateFontSettings = (patch: Partial<SubtitleFontSettings>) => {
    setFontSettings((prev) => {
      const next = { ...prev, ...patch };
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const resetFontSettings = () => {
    setFontSettings(DEFAULT_FONT_SETTINGS);
    localStorage.setItem(
      STORAGE_SETTINGS_KEY,
      JSON.stringify(DEFAULT_FONT_SETTINGS)
    );
  };

  const handleChangeFontSize = (delta: number) => {
    setFontSettings((prev) => {
      const clamped = Math.max(16, Math.min(48, prev.fontSize + delta));
      const next = { ...prev, fontSize: clamped };
      localStorage.setItem(STORAGE_SETTINGS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const floating = useFloatingWindows({
    settings: fontSettings,
    onChangeFontSize: handleChangeFontSize,
    completedTurns,
    liveTurkish,
    liveOriginal,
    isLive,
  });

  // Load voices from backend
  useEffect(() => {
    fetch("/api/voices")
      .then((res) => res.json())
      .then((data: { voices?: VoiceOption[] }) => {
        if (data.voices && data.voices.length > 0) {
          setVoices(data.voices);
        }
      })
      .catch(() => {});
  }, []);

  // Enumerate microphone / loopback audio input devices
  const refreshAudioDevices = async () => {
    try {
      const devices = await navigator.mediaDevices.enumerateDevices();
      const inputs = devices.filter((d) => d.kind === "audioinput");
      setAudioDevices(inputs);
      if (!selectedDeviceId && inputs.length > 0) {
        setSelectedDeviceId(inputs[0].deviceId);
      }
    } catch {
      // ignore permission block before first capture
    }
  };

  useEffect(() => {
    void refreshAudioDevices();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Persist sport profile & custom terms
  useEffect(() => {
    localStorage.setItem(STORAGE_PROFILE_KEY, sportProfileId);
  }, [sportProfileId]);

  useEffect(() => {
    localStorage.setItem(STORAGE_GLOSSARY_KEY, JSON.stringify(customTerms));
  }, [customTerms]);

  // Revoke local video blob URL on change/unmount
  useEffect(() => {
    return () => {
      if (videoFileUrl) {
        URL.revokeObjectURL(videoFileUrl);
      }
    };
  }, [videoFileUrl]);

  // Initialize Firefox Video PiP canvas stream when visible
  useEffect(() => {
    if (showFirefoxPipMonitor) {
      void floating.ensureCanvasVideoStream();
    }
  }, [showFirefoxPipMonitor, floating]);

  const activeProfile = SPORT_PROFILES[sportProfileId];
  const glossaryPrompt = useMemo(
    () => buildGlossaryPrompt(sportProfileId, customTerms, glossaryEnabled),
    [sportProfileId, customTerms, glossaryEnabled]
  );

  const handleStartOrStop = async () => {
    if (isActive) {
      stopSession();
      return;
    }

    await startSession({
      sourceMode,
      micDeviceId: selectedDeviceId || undefined,
      videoElement: videoElRef.current,
      sportLabel: activeProfile.shortLabel,
      glossaryPrompt,
      voiceName: selectedVoice,
      speedMode,
    });
    void refreshAudioDevices();
  };

  const handleVideoFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (videoFileUrl) {
      URL.revokeObjectURL(videoFileUrl);
    }
    const url = URL.createObjectURL(file);
    setVideoFileUrl(url);
    setVideoFileName(file.name);
    setSourceMode("video-file");
  };

  const handleAddCustomTerm = (source: string, target: string) => {
    setCustomTerms((prev) => [
      {
        id: `custom-${Date.now()}`,
        source,
        target,
        isCustom: true,
      },
      ...prev,
    ]);
  };

  const handleRemoveCustomTerm = (id: string) => {
    setCustomTerms((prev) => prev.filter((t) => t.id !== id));
  };

  const handleCopyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(null), 1500);
    } catch {
      // ignore clipboard restriction
    }
  };

  const handleHeaderFloatingAction = () => {
    if (floating.supportsDocPip) {
      void floating.openDocPip();
    } else {
      setShowFirefoxPipMonitor(true);
      void floating.toggleVideoPip();
    }
  };

  // Paired EN + TR subtitle items: only advance to active pair once Turkish translation begins
  const hasSyncedLiveTurn = Boolean(liveTurkish.trim());
  const visibleCompleted = hasSyncedLiveTurn
    ? fontSettings.maxLines > 1
      ? completedTurns.slice(-(fontSettings.maxLines - 1))
      : []
    : completedTurns.slice(-fontSettings.maxLines);

  const stagePairs = [
    ...visibleCompleted.map((t) => ({
      id: t.id,
      orig: t.originalText,
      tr: t.turkishText,
      isActive: false,
    })),
    ...(hasSyncedLiveTurn
      ? [
          {
            id: "live-active",
            orig: liveOriginal.trim(),
            tr: liveTurkish.trim(),
            isActive: true,
          },
        ]
      : []),
  ];

  return (
    <div className="min-h-screen bg-[#090C12] text-slate-100 flex flex-col">
      {/* 3-Zone Top Bar Contract */}
      <header className="border-b border-slate-800/90 bg-[#0B0F17]/95 backdrop-blur-sm sticky top-0 z-30">
        <div className="max-w-[1440px] mx-auto px-6 h-16 flex items-center justify-between gap-8">
          {/* Zone 1: Brand Title */}
          <a
            href="#studio"
            onClick={(e) => {
              e.preventDefault();
              setActiveView("studio");
            }}
            className="font-display text-xl font-bold tracking-tight text-slate-50 whitespace-nowrap shrink-0"
          >
            SahaAltı
          </a>

          {/* Zone 2: Navigation Links */}
          <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-400">
            <button
              type="button"
              onClick={() => {
                setActiveView("studio");
                setSidebarTab("style");
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === "studio" && sidebarTab === "style"
                  ? "text-slate-50 border-b-2 border-amber-500"
                  : "hover:text-slate-100"
              }`}
            >
              Canlı Stüdyo
            </button>
            <button
              type="button"
              onClick={() => {
                setActiveView("studio");
                setSidebarTab("glossary");
              }}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === "studio" && sidebarTab === "glossary"
                  ? "text-slate-50 border-b-2 border-amber-500"
                  : "hover:text-slate-100"
              }`}
            >
              Terim Sözlüğü
            </button>
            <button
              type="button"
              onClick={() => setActiveView("guide")}
              className={`py-1 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeView === "guide"
                  ? "text-slate-50 border-b-2 border-amber-500"
                  : "hover:text-slate-100"
              }`}
            >
              Kurulum Rehberi
            </button>
          </nav>

          {/* Zone 3: Single Primary Action */}
          <div className="flex items-center shrink-0">
            <button
              type="button"
              onClick={handleHeaderFloatingAction}
              className="px-4 py-2 rounded-lg bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Yüzen Pencere Aç
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 max-w-[1440px] w-full mx-auto px-4 sm:px-6 py-6">
        {activeView === "guide" ? (
          <BrowserGuide />
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-[1fr_380px] gap-6 items-start">
            {/* Primary Left Stage */}
            <div className="space-y-5 min-w-0">
              {/* Control Bar & Source Selector */}
              <section className="bg-[#111722] border border-slate-800/90 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h1 className="font-display text-xl sm:text-2xl font-bold text-slate-50 text-balance">
                      Canlı Spor Alt Yazı Stüdyosu
                    </h1>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-400 mt-1">
                      <span>{activeProfile.label}</span>
                      <span aria-hidden="true">·</span>
                      <span>
                        {glossaryEnabled
                          ? "Terim çevirisi aktif"
                          : "Standart çeviri"}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span
                        className={`inline-flex items-center gap-1.5 font-medium ${
                          isLive
                            ? "text-emerald-400"
                            : isConnecting
                            ? "text-amber-400"
                            : connectionState === "error"
                            ? "text-red-400"
                            : "text-slate-400"
                        }`}
                      >
                        {isLive && (
                          <span className="w-2 h-2 rounded-full bg-emerald-400" />
                        )}
                        {isLive
                          ? "Canlı Çeviri Aktif"
                          : isConnecting
                          ? "Bağlanıyor..."
                          : connectionState === "error"
                          ? "Bağlantı Hatası"
                          : "Hazır"}
                      </span>
                    </div>
                  </div>

                  {/* Primary Listen Start / Stop Button */}
                  <button
                    type="button"
                    onClick={handleStartOrStop}
                    className={`inline-flex items-center gap-2.5 px-5 py-2.5 rounded-lg text-sm font-bold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      isActive
                        ? "bg-red-600 hover:bg-red-500 text-white"
                        : "bg-amber-500 hover:bg-amber-400 text-slate-950"
                    }`}
                  >
                    {isActive ? (
                      <>
                        <Square className="w-4 h-4 fill-current" />
                        Dinlemeyi Durdur
                      </>
                    ) : (
                      <>
                        <Play className="w-4 h-4 fill-current" />
                        Dinlemeyi Başlat
                      </>
                    )}
                  </button>
                </div>

                {/* Audio Source Segmented Controls */}
                <div className="pt-3 border-t border-slate-800/80 flex flex-col gap-3">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div className="flex flex-wrap items-center gap-1 p-1 rounded-lg bg-[#090C12] border border-slate-800/80">
                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => setSourceMode("tab")}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                          sourceMode === "tab"
                            ? "bg-slate-800 text-slate-50"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <Monitor className="w-3.5 h-3.5" />
                        Sekme / Ekran Sesi (Chrome)
                      </button>

                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => setSourceMode("mic")}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                          sourceMode === "mic"
                            ? "bg-slate-800 text-slate-50"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <Mic className="w-3.5 h-3.5" />
                        Mikrofon / Sanal Kablo (Firefox)
                      </button>

                      <button
                        type="button"
                        disabled={isActive}
                        onClick={() => setSourceMode("video-file")}
                        className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                          sourceMode === "video-file"
                            ? "bg-slate-800 text-slate-50"
                            : "text-slate-400 hover:text-slate-200"
                        }`}
                      >
                        <FileVideo className="w-3.5 h-3.5" />
                        Yerel Video Testi
                      </button>
                    </div>

                    {/* Dubbed 24kHz Output Toggle + Live Signal Meter */}
                    <div className="flex items-center gap-4">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setDubEnabled((v) => !v)}
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                            dubEnabled
                              ? "bg-amber-500/15 border-amber-500/70 text-amber-300"
                              : "bg-[#090C12] border-slate-800 text-slate-400 hover:text-slate-200"
                          }`}
                          title="24kHz Türkçe sesli çeviriyi aç/kapat"
                        >
                          {dubEnabled ? (
                            <Volume2 className="w-3.5 h-3.5" />
                          ) : (
                            <VolumeX className="w-3.5 h-3.5" />
                          )}
                          Sesli Çeviri
                        </button>
                        {dubEnabled && (
                          <input
                            type="range"
                            min={0.1}
                            max={1}
                            step={0.05}
                            value={dubVolume}
                            onChange={(e) =>
                              setDubVolume(Number(e.target.value))
                            }
                            className="w-20 accent-amber-500 cursor-pointer"
                            aria-label="Sesli çeviri düzeyi"
                          />
                        )}
                      </div>

                      {/* Real Audio RMS Level Meter */}
                      <div
                        className="flex items-center gap-2"
                        title="Giriş ses seviyesi"
                      >
                        <span className="text-[11px] font-mono text-slate-500">
                          SES
                        </span>
                        <div className="w-24 h-2 bg-[#090C12] rounded-full overflow-hidden border border-slate-800">
                          <div
                            className="h-full bg-amber-500 transition-[width] duration-75"
                            style={{ width: `${audioLevel}%` }}
                          />
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Latency / Engine Mode Strip */}
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <div className="flex items-center gap-2 text-xs">
                      <span className="text-slate-400">Çeviri Motoru:</span>
                      <div className="inline-flex items-center gap-1 p-0.5 rounded-lg bg-[#090C12] border border-slate-800">
                        <button
                          type="button"
                          disabled={isActive}
                          onClick={() => {
                            setSpeedMode("hybrid-fast");
                            localStorage.setItem(STORAGE_SPEED_KEY, "hybrid-fast");
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                            speedMode === "hybrid-fast"
                              ? "bg-amber-500 text-slate-950"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          Çift Kanal (Anlık + Senkron)
                        </button>
                        <button
                          type="button"
                          disabled={isActive}
                          onClick={() => {
                            setSpeedMode("live-translate-only");
                            localStorage.setItem(
                              STORAGE_SPEED_KEY,
                              "live-translate-only"
                            );
                          }}
                          className={`px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer disabled:opacity-60 ${
                            speedMode === "live-translate-only"
                              ? "bg-amber-500 text-slate-950"
                              : "text-slate-400 hover:text-slate-200"
                          }`}
                        >
                          Tek Kanal (Sadece Çeviri)
                        </button>
                      </div>
                    </div>
                    <span className="text-[11px] text-slate-500">
                      {speedMode === "hybrid-fast"
                        ? "Kota dostu canlı akış: anlık duyulan metin + senkron Türkçe alt yazı"
                        : "Tek WebSocket oturumuyla canlı konuşma-çeviri akışı"}
                    </span>
                  </div>

                  {/* Source-specific sub-controls */}
                  {sourceMode === "tab" && (
                    <p className="text-xs text-slate-400">
                      <strong className="text-slate-200">Dinlemeyi Başlat</strong>{" "}
                      dediğinizde videonun açık olduğu Chrome sekmesini seçip{" "}
                      <strong className="text-amber-300">Sekme sesini paylaş</strong>{" "}
                      kutucuğunu işaretleyin. Firefox kullanıyorsanız{" "}
                      <button
                        type="button"
                        onClick={() => setSourceMode("mic")}
                        className="text-amber-400 underline cursor-pointer"
                      >
                        Mikrofon / Sanal Kablo
                      </button>{" "}
                      moduna geçin.
                    </p>
                  )}

                  {sourceMode === "mic" && (
                    <div className="flex flex-wrap items-center gap-3">
                      <label
                        htmlFor="mic-device-select"
                        className="text-xs text-slate-400 shrink-0"
                      >
                        Ses Giriş Cihazı:
                      </label>
                      <select
                        id="mic-device-select"
                        disabled={isActive}
                        value={selectedDeviceId}
                        onChange={(e) => setSelectedDeviceId(e.target.value)}
                        className="flex-1 min-w-[220px] bg-[#090C12] border border-slate-700/80 rounded-lg px-3 py-1.5 text-xs text-slate-100 focus:outline-none focus:border-amber-500 disabled:opacity-60"
                      >
                        {audioDevices.length === 0 ? (
                          <option value="">Varsayılan Mikrofon</option>
                        ) : (
                          audioDevices.map((dev, idx) => (
                            <option key={dev.deviceId} value={dev.deviceId}>
                              {dev.label || `Ses Girişi ${idx + 1}`}
                            </option>
                          ))
                        )}
                      </select>
                      <span className="text-[11px] text-slate-500">
                        Firefox için VB-Cable / Stereo Karışımı / Monitor veya hoparlör yakını mikrofon seçebilirsiniz.
                      </span>
                    </div>
                  )}

                  {sourceMode === "video-file" && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3">
                        <label className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 cursor-pointer transition-colors">
                          <FileVideo className="w-3.5 h-3.5" />
                          Video Dosyası Seç (.mp4 / .webm)
                          <input
                            type="file"
                            accept="video/*,audio/*"
                            onChange={handleVideoFileSelect}
                            className="hidden"
                          />
                        </label>
                        {videoFileName && (
                          <span className="text-xs text-slate-300 truncate max-w-xs">
                            {videoFileName}
                          </span>
                        )}
                      </div>
                      {videoFileUrl && (
                        <video
                          ref={videoElRef}
                          src={videoFileUrl}
                          controls
                          className="w-full max-h-64 rounded-lg bg-black border border-slate-800"
                        />
                      )}
                    </div>
                  )}

                  {errorMessage && (
                    <div className="px-3.5 py-2.5 rounded-lg bg-red-950/50 border border-red-800/70 text-xs text-red-200">
                      {errorMessage}
                    </div>
                  )}
                </div>
              </section>

              {/* Live Subtitle Stage & Floating Window Integration */}
              <section className="bg-[#111722] border border-slate-800/90 rounded-xl p-5 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <span className="text-xs font-semibold text-slate-300">
                    Canlı Alt Yazı Monitörü & Yüzen Pencere Çıkışı
                  </span>
                  <PipButtonsBar
                    supportsDocPip={floating.supportsDocPip}
                    docPipActive={floating.docPipActive}
                    videoPipActive={floating.videoPipActive}
                    inPageFloating={floating.inPageFloating}
                    onToggleDocPip={() => void floating.openDocPip()}
                    onToggleVideoPip={() => {
                      setShowFirefoxPipMonitor(true);
                      void floating.toggleVideoPip();
                    }}
                    onToggleInPage={() =>
                      floating.setInPageFloating((v) => !v)
                    }
                  />
                </div>

                {floating.pipNotice && (
                  <div className="px-3.5 py-2.5 rounded-lg bg-amber-950/40 border border-amber-800/70 text-xs text-amber-200">
                    {floating.pipNotice}
                  </div>
                )}

                {/* Live Subtitle Preview Canvas Box */}
                <div
                  style={{
                    backgroundColor: `rgba(9, 12, 18, ${
                      fontSettings.bgOpacity / 100
                    })`,
                    fontFamily: `"${fontSettings.fontFamily}", sans-serif`,
                  }}
                  className="min-h-[108px] rounded-xl border border-slate-800 px-5 py-4 flex flex-col items-center justify-center text-center transition-colors"
                >
                  {stagePairs.length > 0 ? (
                    <div className="max-w-3xl w-full space-y-3">
                      {stagePairs.map((pair, i) => {
                        const isLatest = i === stagePairs.length - 1;
                        return (
                          <div
                            key={pair.id}
                            className={isLatest ? "opacity-100" : "opacity-65"}
                          >
                            {fontSettings.showOriginal && pair.orig && (
                              <p
                                style={{
                                  fontSize: `${Math.max(
                                    12,
                                    Math.round(fontSettings.fontSize * 0.54)
                                  )}px`,
                                }}
                                className="text-slate-300/80 mb-1 leading-snug"
                              >
                                {pair.orig}
                              </p>
                            )}
                            <p
                              style={{
                                fontSize: `${fontSettings.fontSize}px`,
                                fontWeight: fontSettings.fontWeight,
                                color: fontSettings.textColor,
                                textShadow: fontSettings.textShadow
                                  ? "0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)"
                                  : "none",
                              }}
                              className="leading-snug"
                            >
                              {pair.tr}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  ) : (
                    <p className="text-sm text-slate-400 max-w-md leading-relaxed">
                      {isLive
                        ? "Ses akışı dinleniyor. Konuşma başladığında İngilizce ve Türkçe alt yazı eşzamanlı olarak görünecek."
                        : "Dinlemeyi başlattığınızda video konuşmaları seçtiğiniz yazı tipi ve spor terimleriyle burada Türkçe alt yazıya dönüşür."}
                    </p>
                  )}
                </div>

                {isLive && (heardLive.trim() || liveOriginal.trim()) && (
                  <div className="px-3 py-1.5 rounded-lg bg-[#0B0F17] border border-slate-800/80 text-xs text-slate-400 truncate">
                    <span className="text-slate-500 mr-2">Duyulan:</span>
                    <span>{heardLive.trim() || liveOriginal.trim()}</span>
                  </div>
                )}

                {/* Hidden/Toggleable Video PiP Stream for Firefox & Universal browsers */}
                <canvas
                  ref={floating.canvasRef}
                  width={920}
                  height={150}
                  className="hidden"
                />

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowFirefoxPipMonitor((v) => !v)}
                    className="text-xs text-slate-400 hover:text-slate-200 underline cursor-pointer"
                  >
                    {showFirefoxPipMonitor
                      ? "Firefox PiP Video Akış Kutusunu Gizle"
                      : "Firefox İçin PiP Video Akış Kutusunu Göster"}
                  </button>
                  <span className="text-[11px] text-slate-500">
                    Sağdaki ayarlardan yazı tipini değiştirdiğinizde yüzen pencere anında güncellenir.
                  </span>
                </div>

                {showFirefoxPipMonitor && (
                  <div className="pt-2 border-t border-slate-800/80 space-y-2">
                    <p className="text-xs text-slate-400">
                      Firefox’ta bu kutunun üzerine gelip sağ üstte çıkan{" "}
                      <strong className="text-slate-200">
                        Pencere İçinde Pencere
                      </strong>{" "}
                      düğmesine basarak alt yazıyı Firefox dışına yüzen pencere olarak çıkarabilirsiniz:
                    </p>
                    <video
                      ref={floating.pipVideoRef}
                      playsInline
                      muted
                      autoPlay
                      controls
                      className="w-full max-w-lg rounded-lg border border-slate-700/80 bg-[#090C12]"
                    />
                  </div>
                )}
              </section>

              {/* Completed Sentences Feed (Committed immediately on turnComplete) */}
              <section className="bg-[#111722] border border-slate-800/90 rounded-xl overflow-hidden">
                <div className="px-5 py-3.5 border-b border-slate-800/90 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-2">
                    <h2 className="font-display text-sm font-bold text-slate-100">
                      Tamamlanan Cümle Akışı
                    </h2>
                    <span className="text-xs font-mono tabular-nums text-slate-500">
                      {completedTurns.length} cümle
                    </span>
                  </div>
                  {completedTurns.length > 0 && (
                    <button
                      type="button"
                      onClick={clearHistory}
                      className="inline-flex items-center gap-1.5 text-xs text-slate-400 hover:text-red-400 transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      Temizle
                    </button>
                  )}
                </div>

                {completedTurns.length === 0 ? (
                  <div className="px-5 py-8 text-center text-xs text-slate-500">
                    Konuşmacı cümlesini bitirip durduğunda tam Türkçe çeviri burada tarihçeye eklenir.
                  </div>
                ) : (
                  <div className="divide-y divide-slate-800/70 max-h-[360px] overflow-y-auto">
                    {[...completedTurns].reverse().map((turn) => (
                      <div
                        key={turn.id}
                        className="px-5 py-3.5 flex items-start justify-between gap-4 hover:bg-slate-800/25 transition-colors"
                      >
                        <div className="space-y-1 min-w-0">
                          <div className="flex items-center gap-2 text-[11px] font-mono tabular-nums text-slate-500">
                            <span>{turn.timestamp}</span>
                            {turn.originalText && (
                              <>
                                <span aria-hidden="true">·</span>
                                <span className="font-sans text-slate-400 truncate">
                                  {turn.originalText}
                                </span>
                              </>
                            )}
                          </div>
                          <p className="text-sm font-medium text-slate-100 leading-relaxed">
                            {turn.turkishText}
                          </p>
                        </div>

                        <button
                          type="button"
                          onClick={() =>
                            void handleCopyText(turn.id, turn.turkishText)
                          }
                          className="p-1.5 rounded-md text-slate-500 hover:text-slate-200 hover:bg-slate-800 transition-colors shrink-0 cursor-pointer"
                          title="Çeviriyi kopyala"
                        >
                          {copiedId === turn.id ? (
                            <Check className="w-3.5 h-3.5 text-emerald-400" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" />
                          )}
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </section>
            </div>

            {/* Right Inspector Sidebar */}
            <InspectorPanel
              activeTab={sidebarTab}
              onTabChange={setSidebarTab}
              settings={fontSettings}
              onUpdateSettings={updateFontSettings}
              onResetSettings={resetFontSettings}
              sportProfileId={sportProfileId}
              onChangeSportProfile={setSportProfileId}
              glossaryEnabled={glossaryEnabled}
              onToggleGlossary={setGlossaryEnabled}
              customTerms={customTerms}
              onAddCustomTerm={handleAddCustomTerm}
              onRemoveCustomTerm={handleRemoveCustomTerm}
              voices={voices}
              selectedVoice={selectedVoice}
              onSelectVoice={setSelectedVoice}
              isLive={isActive}
            />
          </div>
        )}
      </main>

      <DraggableSubtitleHud
        visible={floating.inPageFloating}
        onClose={() => floating.setInPageFloating(false)}
        settings={fontSettings}
        completedTurns={completedTurns}
        liveTurkish={liveTurkish}
        liveOriginal={liveOriginal}
        isLive={isLive}
      />
    </div>
  );
}
