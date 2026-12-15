import { useCallback, useEffect, useRef, useState } from "react";
import { Move, PictureInPicture2, Tv, X } from "lucide-react";
import type { SubtitleFontSettings, SubtitleTurn } from "../types/subtitle";
import { renderSubtitlesToCanvas } from "../utils/canvasPipRenderer";

interface DocumentPipApi {
  requestWindow(options?: { width?: number; height?: number }): Promise<Window>;
  window?: Window | null;
}

declare global {
  interface Window {
    documentPictureInPicture?: DocumentPipApi;
  }
}

interface FloatingOverlayControlsProps {
  settings: SubtitleFontSettings;
  onChangeFontSize: (delta: number) => void;
  completedTurns: SubtitleTurn[];
  liveTurkish: string;
  liveOriginal: string;
  isLive: boolean;
}

export function useFloatingWindows({
  settings,
  onChangeFontSize,
  completedTurns,
  liveTurkish,
  liveOriginal,
  isLive,
}: FloatingOverlayControlsProps) {
  const [docPipActive, setDocPipActive] = useState(false);
  const [videoPipActive, setVideoPipActive] = useState(false);
  const [inPageFloating, setInPageFloating] = useState(false);
  const [pipNotice, setPipNotice] = useState<string | null>(null);

  const docPipWindowRef = useRef<Window | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const pipVideoRef = useRef<HTMLVideoElement | null>(null);
  const streamInitializedRef = useRef(false);

  const supportsDocPip =
    typeof window !== "undefined" && Boolean(window.documentPictureInPicture);

  // Sync content & font styling into Document Picture-in-Picture window
  const syncDocPipContent = useCallback(() => {
    const pipWin = docPipWindowRef.current;
    if (!pipWin || pipWin.closed) return;

    const root = pipWin.document.getElementById("pip-subtitle-root");
    const origEl = pipWin.document.getElementById("pip-original-line");
    const trContainer = pipWin.document.getElementById("pip-turkish-lines");
    if (!root || !origEl || !trContainer) return;

    const alpha = Math.max(0.08, settings.bgOpacity / 100);
    pipWin.document.body.style.backgroundColor = `rgba(9, 12, 18, ${alpha})`;
    root.style.fontFamily = `"${settings.fontFamily}", sans-serif`;

    const hasLiveTurn = Boolean(liveTurkish.trim());
    const visibleCompleted = hasLiveTurn
      ? settings.maxLines > 1
        ? completedTurns.slice(-(settings.maxLines - 1))
        : []
      : completedTurns.slice(-settings.maxLines);

    const pairs = [
      ...visibleCompleted.map((t) => ({
        orig: t.originalText,
        tr: t.turkishText,
      })),
      ...(hasLiveTurn
        ? [{ orig: liveOriginal.trim(), tr: liveTurkish.trim() }]
        : []),
    ];

    const latestOrig =
      pairs.length > 0 ? pairs[pairs.length - 1].orig.trim() : "";

    if (settings.showOriginal && latestOrig) {
      origEl.style.display = "block";
      origEl.style.fontSize = `${Math.max(12, Math.round(settings.fontSize * 0.56))}px`;
      origEl.textContent = latestOrig;
    } else {
      origEl.style.display = "none";
      origEl.textContent = "";
    }

    trContainer.style.fontSize = `${settings.fontSize}px`;
    trContainer.style.fontWeight = String(settings.fontWeight);
    trContainer.style.color = settings.textColor;
    trContainer.style.textShadow = settings.textShadow
      ? "0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)"
      : "none";

    if (pairs.length === 0) {
      trContainer.innerHTML = `<div style="opacity:0.6;font-size:16px;font-weight:500;">${
        isLive
          ? "Dinleniyor — konuşma olduğunda Türkçe alt yazı burada akacak"
          : "SahaAltı Yüzen Pencere Hazır"
      }</div>`;
    } else {
      trContainer.innerHTML = "";
      pairs.forEach((pair, idx) => {
        const div = pipWin.document.createElement("div");
        div.style.opacity = idx === pairs.length - 1 ? "1" : "0.72";
        div.style.marginTop = idx > 0 ? "6px" : "0";
        div.textContent = pair.tr;
        trContainer.appendChild(div);
      });
    }
  }, [completedTurns, isLive, liveOriginal, liveTurkish, settings]);

  useEffect(() => {
    syncDocPipContent();
  }, [syncDocPipContent]);

  // Open Chrome/Edge Document Picture-in-Picture always-on-top window
  const openDocPip = useCallback(async () => {
    setPipNotice(null);
    if (!window.documentPictureInPicture) {
      setPipNotice(
        "Tarayıcınız Document PiP penceresini desteklemiyor. Firefox için aşağıdaki 'Video PiP' modunu veya 'Sayfa İçi Yüzen Mod'u kullanın."
      );
      return;
    }

    if (docPipWindowRef.current && !docPipWindowRef.current.closed) {
      docPipWindowRef.current.close();
      docPipWindowRef.current = null;
      setDocPipActive(false);
      return;
    }

    try {
      const pipWin = await window.documentPictureInPicture.requestWindow({
        width: 660,
        height: 118,
      });
      docPipWindowRef.current = pipWin;
      setDocPipActive(true);

      // Copy Google Fonts links so custom subtitle fonts render in the PiP window
      document
        .querySelectorAll('link[rel="stylesheet"], link[rel="preconnect"]')
        .forEach((node) => {
          pipWin.document.head.appendChild(node.cloneNode(true));
        });

      const style = pipWin.document.createElement("style");
      style.textContent = `
        * { box-sizing: border-box; margin: 0; padding: 0; }
        html, body {
          width: 100%;
          height: 100%;
          overflow: hidden;
          color: #f8fafc;
          display: flex;
          flex-direction: column;
          justify-content: center;
          padding: 8px 16px;
          user-select: text;
        }
        #pip-controls {
          position: fixed;
          top: 6px;
          right: 8px;
          display: flex;
          gap: 4px;
          opacity: 0.15;
          transition: opacity 150ms ease;
        }
        body:hover #pip-controls { opacity: 1; }
        .pip-btn {
          background: rgba(15, 23, 42, 0.88);
          color: #e2e8f0;
          border: 1px solid rgba(255,255,255,0.18);
          border-radius: 5px;
          padding: 2px 7px;
          font-size: 11px;
          font-family: system-ui, sans-serif;
          cursor: pointer;
        }
        .pip-btn:hover { background: rgba(30, 41, 59, 0.95); }
      `;
      pipWin.document.head.appendChild(style);

      pipWin.document.body.innerHTML = `
        <div id="pip-controls">
          <button class="pip-btn" id="pip-font-minus" title="Yazıyı Küçült">A-</button>
          <button class="pip-btn" id="pip-font-plus" title="Yazıyı Büyüt">A+</button>
        </div>
        <div id="pip-subtitle-root" style="width:100%; text-align:center; line-height:1.25;">
          <div id="pip-original-line" style="color:rgba(203,213,225,0.78); margin-bottom:4px; display:none;"></div>
          <div id="pip-turkish-lines"></div>
        </div>
      `;

      pipWin.document
        .getElementById("pip-font-minus")
        ?.addEventListener("click", () => onChangeFontSize(-2));
      pipWin.document
        .getElementById("pip-font-plus")
        ?.addEventListener("click", () => onChangeFontSize(2));

      pipWin.addEventListener("pagehide", () => {
        docPipWindowRef.current = null;
        setDocPipActive(false);
      });

      syncDocPipContent();
    } catch (err) {
      setPipNotice(
        err instanceof Error
          ? err.message
          : "Yüzen pencere açılamadı."
      );
    }
  }, [onChangeFontSize, syncDocPipContent]);

  // Render subtitles onto the Canvas stream for Firefox/Universal Video PiP
  const drawCanvasFrame = useCallback(() => {
    if (!canvasRef.current) return;
    renderSubtitlesToCanvas({
      canvas: canvasRef.current,
      settings,
      completedTurns,
      liveTurkish,
      liveOriginal,
      isLive,
    });
  }, [completedTurns, isLive, liveOriginal, liveTurkish, settings]);

  useEffect(() => {
    drawCanvasFrame();
  }, [drawCanvasFrame]);

  useEffect(() => {
    const id = window.setInterval(drawCanvasFrame, 250);
    return () => window.clearInterval(id);
  }, [drawCanvasFrame]);

  const ensureCanvasVideoStream = useCallback(async () => {
    const canvas = canvasRef.current;
    const video = pipVideoRef.current;
    if (!canvas || !video) return;

    drawCanvasFrame();
    if (!streamInitializedRef.current) {
      const stream = canvas.captureStream(30);
      video.srcObject = stream;
      streamInitializedRef.current = true;
    }
    if (video.paused) {
      await video.play().catch(() => {});
    }
  }, [drawCanvasFrame]);

  const toggleVideoPip = useCallback(async () => {
    setPipNotice(null);
    const video = pipVideoRef.current;
    if (!video) return;

    try {
      await ensureCanvasVideoStream();
      if (document.pictureInPictureElement === video) {
        await document.exitPictureInPicture();
        setVideoPipActive(false);
        return;
      }

      if (typeof video.requestPictureInPicture === "function") {
        await video.requestPictureInPicture();
        setVideoPipActive(true);
      } else {
        setPipNotice(
          "Firefox'ta sağdaki canlı alt yazı video kutusunun üzerine gelip Firefox'un kendi 'Pencere İçinde Pencere' simgesine tıklayın (veya sağ tık > Pencere İçinde Pencere'de İzle)."
        );
      }
    } catch {
      setPipNotice(
        "Tarayıcınız otomatik Video PiP açılışına izin vermedi. Aşağıdaki canlı video önizlemesinin üzerindeki tarayıcı PiP simgesini veya sağ tık menüsünü kullanabilirsiniz."
      );
    }
  }, [ensureCanvasVideoStream]);

  useEffect(() => {
    const video = pipVideoRef.current;
    if (!video) return;
    const handleLeave = () => setVideoPipActive(false);
    const handleEnter = () => setVideoPipActive(true);
    video.addEventListener("leavepictureinpicture", handleLeave);
    video.addEventListener("enterpictureinpicture", handleEnter);
    return () => {
      video.removeEventListener("leavepictureinpicture", handleLeave);
      video.removeEventListener("enterpictureinpicture", handleEnter);
    };
  }, []);

  return {
    supportsDocPip,
    docPipActive,
    videoPipActive,
    inPageFloating,
    setInPageFloating,
    pipNotice,
    setPipNotice,
    openDocPip,
    toggleVideoPip,
    ensureCanvasVideoStream,
    canvasRef,
    pipVideoRef,
  };
}

interface DraggableSubtitleHudProps {
  visible: boolean;
  onClose: () => void;
  settings: SubtitleFontSettings;
  completedTurns: SubtitleTurn[];
  liveTurkish: string;
  liveOriginal: string;
  isLive: boolean;
}

export function DraggableSubtitleHud({
  visible,
  onClose,
  settings,
  completedTurns,
  liveTurkish,
  liveOriginal,
  isLive,
}: DraggableSubtitleHudProps) {
  const [offset, setOffset] = useState({ x: 0, y: 0 });
  const dragStateRef = useRef<{
    dragging: boolean;
    startX: number;
    startY: number;
    originX: number;
    originY: number;
  }>({ dragging: false, startX: 0, startY: 0, originX: 0, originY: 0 });

  if (!visible) return null;

  const hasLiveTurn = Boolean(liveTurkish.trim());
  const visibleCompleted = hasLiveTurn
    ? settings.maxLines > 1
      ? completedTurns.slice(-(settings.maxLines - 1))
      : []
    : completedTurns.slice(-settings.maxLines);

  const pairs = [
    ...visibleCompleted.map((t) => ({
      orig: t.originalText,
      tr: t.turkishText,
    })),
    ...(hasLiveTurn
      ? [{ orig: liveOriginal.trim(), tr: liveTurkish.trim() }]
      : []),
  ];

  const origText = pairs.length > 0 ? pairs[pairs.length - 1].orig.trim() : "";
  const linesToDisplay = pairs.map((p) => p.tr).filter(Boolean);

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest("button")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragStateRef.current = {
      dragging: true,
      startX: e.clientX,
      startY: e.clientY,
      originX: offset.x,
      originY: offset.y,
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragStateRef.current.dragging) return;
    setOffset({
      x: dragStateRef.current.originX + (e.clientX - dragStateRef.current.startX),
      y: dragStateRef.current.originY + (e.clientY - dragStateRef.current.startY),
    });
  };

  const handlePointerUp = () => {
    dragStateRef.current.dragging = false;
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerUp}
      style={{
        transform: `translate3d(${offset.x}px, ${offset.y}px, 0)`,
        backgroundColor: `rgba(9, 12, 18, ${settings.bgOpacity / 100})`,
        fontFamily: `"${settings.fontFamily}", sans-serif`,
      }}
      className="fixed bottom-4 left-1/2 -translate-x-1/2 z-50 w-[min(92vw,660px)] rounded-xl border border-white/15 px-4 py-2.5 backdrop-blur-md cursor-grab active:cursor-grabbing shadow-2xl select-none group"
    >
      <div className="flex items-center justify-between gap-4 mb-1 text-[11px] text-slate-400">
        <span className="inline-flex items-center gap-1.5 opacity-60 group-hover:opacity-100 transition-opacity">
          <Move className="w-3 h-3 text-amber-400" />
          Sürükle
        </span>
        <button
          type="button"
          onClick={onClose}
          className="p-0.5 rounded hover:bg-white/10 text-slate-400 hover:text-slate-100 transition-colors"
          aria-label="Yüzen katmanı kapat"
        >
          <X className="w-3.5 h-3.5" />
        </button>
      </div>

      {settings.showOriginal && origText && (
        <p
          style={{
            fontSize: `${Math.max(12, Math.round(settings.fontSize * 0.54))}px`,
          }}
          className="text-center text-slate-300/80 mb-1 leading-tight"
        >
          {origText}
        </p>
      )}

      <div
        style={{
          fontSize: `${settings.fontSize}px`,
          fontWeight: settings.fontWeight,
          color: settings.textColor,
          textShadow: settings.textShadow
            ? "0 2px 6px rgba(0,0,0,0.95), 0 0 2px rgba(0,0,0,0.95)"
            : "none",
        }}
        className="text-center leading-snug space-y-1"
      >
        {linesToDisplay.length > 0 ? (
          linesToDisplay.map((line, i) => (
            <p
              key={`${i}-${line.slice(0, 12)}`}
              className={
                i === linesToDisplay.length - 1 ? "opacity-100" : "opacity-75"
              }
            >
              {line}
            </p>
          ))
        ) : (
          <p className="text-sm font-medium text-slate-400">
            {isLive
              ? "Konuşma bekleniyor..."
              : "Dinlemeyi başlattığınızda Türkçe alt yazılar burada görünecek."}
          </p>
        )}
      </div>
    </div>
  );
}

interface PipButtonsBarProps {
  supportsDocPip: boolean;
  docPipActive: boolean;
  videoPipActive: boolean;
  inPageFloating: boolean;
  onToggleDocPip: () => void;
  onToggleVideoPip: () => void;
  onToggleInPage: () => void;
}

export function PipButtonsBar({
  supportsDocPip,
  docPipActive,
  videoPipActive,
  inPageFloating,
  onToggleDocPip,
  onToggleVideoPip,
  onToggleInPage,
}: PipButtonsBarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={onToggleDocPip}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          docPipActive
            ? "bg-amber-500 text-slate-950"
            : supportsDocPip
            ? "bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
            : "bg-slate-900 text-slate-400 border border-slate-800 hover:border-slate-700"
        }`}
        title="Chrome ve Edge'de diğer pencerelerin üzerinde yüzen gerçek pencere açar"
      >
        <PictureInPicture2 className="w-3.5 h-3.5" />
        {docPipActive ? "Üst Pencereyi Kapat" : "Her Zaman Üstte Pencere (Chrome)"}
      </button>

      <button
        type="button"
        onClick={onToggleVideoPip}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          videoPipActive
            ? "bg-amber-500 text-slate-950"
            : "bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
        }`}
        title="Firefox ve tüm tarayıcılarda alt yazıyı video akışı olarak dışarı çıkarır"
      >
        <Tv className="w-3.5 h-3.5" />
        {videoPipActive ? "Video PiP Kapat" : "Video PiP (Firefox & Evrensel)"}
      </button>

      <button
        type="button"
        onClick={onToggleInPage}
        className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
          inPageFloating
            ? "bg-amber-500 text-slate-950"
            : "bg-slate-800 hover:bg-slate-700 text-slate-100 border border-slate-700"
        }`}
      >
        <Move className="w-3.5 h-3.5" />
        {inPageFloating ? "Sayfa Katmanını Gizle" : "Sayfa İçi Yüzen Bar"}
      </button>
    </div>
  );
}
