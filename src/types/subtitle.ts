export type SportProfileId = "nba" | "nba2k" | "football" | "general";

export type AudioSourceMode = "tab" | "mic" | "video-file";

export type TranslationSpeedMode = "hybrid-fast" | "live-translate-only";

export type ConnectionState =
  | "idle"
  | "connecting"
  | "live"
  | "error";

export interface GlossaryTerm {
  id: string;
  source: string;
  target: string;
  isCustom?: boolean;
}

export interface SportProfile {
  id: SportProfileId;
  label: string;
  shortLabel: string;
  description: string;
  terms: GlossaryTerm[];
}

export interface SubtitleFontSettings {
  fontFamily: string;
  fontSize: number;
  fontWeight: 400 | 500 | 700 | 800;
  textColor: string;
  bgOpacity: number;
  textShadow: boolean;
  showOriginal: boolean;
  maxLines: 1 | 2 | 3;
}

export interface SubtitleTurn {
  id: string;
  timestamp: string;
  originalText: string;
  turkishText: string;
  isFinal: boolean;
}

export interface VoiceOption {
  id: string;
  display_name: string;
  gender?: string;
  accent?: string;
}
