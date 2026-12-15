import type { SubtitleFontSettings, SubtitleTurn } from "../types/subtitle";

function wrapTextLines(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number
): string[] {
  const words = text.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return [];
  const lines: string[] = [];
  let current = words[0];

  for (let i = 1; i < words.length; i++) {
    const candidate = `${current} ${words[i]}`;
    if (ctx.measureText(candidate).width <= maxWidth) {
      current = candidate;
    } else {
      lines.push(current);
      current = words[i];
    }
  }
  lines.push(current);
  return lines;
}

export interface CanvasRenderInput {
  canvas: HTMLCanvasElement;
  settings: SubtitleFontSettings;
  completedTurns: SubtitleTurn[];
  liveTurkish: string;
  liveOriginal: string;
  isLive: boolean;
}

export function renderSubtitlesToCanvas({
  canvas,
  settings,
  completedTurns,
  liveTurkish,
  liveOriginal,
  isLive,
}: CanvasRenderInput) {
  const ctx = canvas.getContext("2d");
  if (!ctx) return;

  const w = canvas.width;
  const h = canvas.height;
  ctx.clearRect(0, 0, w, h);

  // Compact dark broadcast backdrop scaled by user's background opacity preference
  const alpha = Math.max(0.18, settings.bgOpacity / 100);
  ctx.fillStyle = `rgba(9, 12, 18, ${alpha})`;
  ctx.fillRect(0, 0, w, h);

  // Subtle hairline frame
  ctx.strokeStyle = "rgba(255, 255, 255, 0.12)";
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, w - 2, h - 2);

  // Prepare paired visible sentences based on maxLines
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

  const turkishToDisplay = pairs.map((p) => p.tr).filter(Boolean);
  const originalToDisplay =
    pairs.length > 0 ? pairs[pairs.length - 1].orig.trim() : "";

  if (turkishToDisplay.length === 0 && !originalToDisplay) {
    ctx.fillStyle = "rgba(148, 163, 184, 0.85)";
    ctx.font = `500 20px "${settings.fontFamily}", sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(
      isLive
        ? "Ses dinleniyor — alt yazı burada görünecek"
        : "SahaAltı Yüzen Pencere Hazır",
      w / 2,
      h / 2
    );
    return;
  }

  const paddingX = 28;
  const maxWidth = w - paddingX * 2;
  const scaledFontSize = Math.min(44, Math.round(settings.fontSize * 1.05));
  const origFontSize = Math.max(14, Math.round(scaledFontSize * 0.54));

  ctx.textAlign = "center";
  ctx.textBaseline = "top";

  // Measure original lines
  let origLines: string[] = [];
  if (settings.showOriginal && originalToDisplay) {
    ctx.font = `500 ${origFontSize}px "${settings.fontFamily}", sans-serif`;
    origLines = wrapTextLines(ctx, originalToDisplay, maxWidth).slice(-2);
  }

  // Measure Turkish lines
  ctx.font = `${settings.fontWeight} ${scaledFontSize}px "${settings.fontFamily}", sans-serif`;
  const wrappedTurkish: string[] = [];
  for (const sentence of turkishToDisplay) {
    wrappedTurkish.push(...wrapTextLines(ctx, sentence, maxWidth));
  }
  const maxRenderedLines = Math.max(2, settings.maxLines + 1);
  const finalTurkishLines = wrappedTurkish.slice(-maxRenderedLines);

  const origLineHeight = Math.round(origFontSize * 1.2);
  const trLineHeight = Math.round(scaledFontSize * 1.22);
  const origBlockHeight = origLines.length * origLineHeight;
  const gapBetweenOrigAndTr = origLines.length > 0 ? 6 : 0;
  const trBlockHeight = finalTurkishLines.length * trLineHeight;
  const totalBlockHeight = origBlockHeight + gapBetweenOrigAndTr + trBlockHeight;

  // Pack original + Turkish tightly together in the vertical center (no giant gap!)
  let yCursor = Math.max(10, Math.round((h - totalBlockHeight) / 2));

  if (origLines.length > 0) {
    ctx.font = `500 ${origFontSize}px "${settings.fontFamily}", sans-serif`;
    ctx.fillStyle = "rgba(203, 213, 225, 0.8)";
    for (const line of origLines) {
      ctx.fillText(line, w / 2, yCursor);
      yCursor += origLineHeight;
    }
    yCursor += gapBetweenOrigAndTr;
  }

  ctx.font = `${settings.fontWeight} ${scaledFontSize}px "${settings.fontFamily}", sans-serif`;
  for (const line of finalTurkishLines) {
    if (settings.textShadow) {
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0, 0, 0, 0.92)";
      ctx.lineWidth = 5;
      ctx.strokeText(line, w / 2, yCursor);
    }
    ctx.fillStyle = settings.textColor;
    ctx.fillText(line, w / 2, yCursor);
    yCursor += trLineHeight;
  }
}
