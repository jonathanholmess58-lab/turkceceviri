import { useState } from "react";
import { Plus, RotateCcw, Trash2 } from "lucide-react";
import { SPORT_PROFILES } from "../data/sportsGlossary";
import type {
  GlossaryTerm,
  SportProfileId,
  SubtitleFontSettings,
  VoiceOption,
} from "../types/subtitle";

export const FONT_FAMILY_OPTIONS = [
  { label: "Plus Jakarta Sans (Net & Modern)", value: "Plus Jakarta Sans" },
  { label: "Outfit (Yayın Stüdyosu)", value: "Outfit" },
  { label: "Barlow Condensed (Skorbord)", value: "Barlow Condensed" },
  { label: "Oswald (Kalın Spor Başlığı)", value: "Oswald" },
  { label: "Manrope (Yumuşak Okunaklı)", value: "Manrope" },
  { label: "DM Sans (Minimalist)", value: "DM Sans" },
  { label: "JetBrains Mono (Sabit Genişlik)", value: "JetBrains Mono" },
];

export const TEXT_COLOR_OPTIONS = [
  { label: "Saf Beyaz", value: "#FFFFFF" },
  { label: "Yayın Sarısı", value: "#FACC15" },
  { label: "Buz Mavisi", value: "#38BDF8" },
  { label: "Saha Yeşili", value: "#4ADE80" },
];

interface InspectorPanelProps {
  activeTab: "style" | "glossary";
  onTabChange: (tab: "style" | "glossary") => void;
  settings: SubtitleFontSettings;
  onUpdateSettings: (patch: Partial<SubtitleFontSettings>) => void;
  onResetSettings: () => void;
  sportProfileId: SportProfileId;
  onChangeSportProfile: (id: SportProfileId) => void;
  glossaryEnabled: boolean;
  onToggleGlossary: (enabled: boolean) => void;
  customTerms: GlossaryTerm[];
  onAddCustomTerm: (source: string, target: string) => void;
  onRemoveCustomTerm: (id: string) => void;
  voices: VoiceOption[];
  selectedVoice: string;
  onSelectVoice: (voiceId: string) => void;
  isLive: boolean;
}

export function InspectorPanel({
  activeTab,
  onTabChange,
  settings,
  onUpdateSettings,
  onResetSettings,
  sportProfileId,
  onChangeSportProfile,
  glossaryEnabled,
  onToggleGlossary,
  customTerms,
  onAddCustomTerm,
  onRemoveCustomTerm,
  voices,
  selectedVoice,
  onSelectVoice,
  isLive,
}: InspectorPanelProps) {
  const [newSource, setNewSource] = useState("");
  const [newTarget, setNewTarget] = useState("");

  const activeProfile = SPORT_PROFILES[sportProfileId];

  const handleAddTerm = (e: React.FormEvent) => {
    e.preventDefault();
    const s = newSource.trim();
    const t = newTarget.trim();
    if (!s || !t) return;
    onAddCustomTerm(s, t);
    setNewSource("");
    setNewTarget("");
  };

  return (
    <aside className="bg-[#111722] border border-slate-800/90 rounded-xl flex flex-col overflow-hidden">
      {/* Segmented Control */}
      <div className="p-3 border-b border-slate-800/90 bg-[#0E131D]">
        <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#090C12] border border-slate-800/80">
          <button
            type="button"
            onClick={() => onTabChange("style")}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "style"
                ? "bg-slate-800 text-slate-50 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Yazı Tipi & Görünüm
          </button>
          <button
            type="button"
            onClick={() => onTabChange("glossary")}
            className={`px-3 py-2 text-xs font-semibold rounded-md transition-colors whitespace-nowrap cursor-pointer ${
              activeTab === "glossary"
                ? "bg-slate-800 text-slate-50 shadow-sm"
                : "text-slate-400 hover:text-slate-200"
            }`}
          >
            Spor Terimleri
          </button>
        </div>
      </div>

      {activeTab === "style" ? (
        <div className="p-5 space-y-5 overflow-y-auto">
          {/* Font Family */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="font-family-select"
                className="text-xs font-semibold text-slate-300"
              >
                Alt Yazı Yazı Tipi
              </label>
              <button
                type="button"
                onClick={onResetSettings}
                className="inline-flex items-center gap-1 text-xs text-slate-400 hover:text-amber-400 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3 h-3" />
                Sıfırla
              </button>
            </div>
            <select
              id="font-family-select"
              value={settings.fontFamily}
              onChange={(e) => onUpdateSettings({ fontFamily: e.target.value })}
              className="w-full bg-[#090C12] border border-slate-700/80 rounded-lg px-3 py-2.5 text-sm text-slate-100 focus:outline-none focus:border-amber-500"
            >
              {FONT_FAMILY_OPTIONS.map((font) => (
                <option key={font.value} value={font.value}>
                  {font.label}
                </option>
              ))}
            </select>
          </div>

          {/* Font Size */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="font-size-range"
                className="text-xs font-semibold text-slate-300"
              >
                Yazı Boyutu
              </label>
              <span className="text-xs font-mono tabular-nums text-amber-400">
                {settings.fontSize}px
              </span>
            </div>
            <input
              id="font-size-range"
              type="range"
              min={16}
              max={48}
              step={1}
              value={settings.fontSize}
              onChange={(e) =>
                onUpdateSettings({ fontSize: Number(e.target.value) })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Font Weight */}
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-2">
              Yazı Kalınlığı
            </span>
            <div className="grid grid-cols-4 gap-1.5">
              {(
                [
                  { label: "Normal", value: 400 },
                  { label: "Orta", value: 500 },
                  { label: "Kalın", value: 700 },
                  { label: "Ekstra", value: 800 },
                ] as const
              ).map((w) => (
                <button
                  key={w.value}
                  type="button"
                  onClick={() => onUpdateSettings({ fontWeight: w.value })}
                  className={`py-2 px-2 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                    settings.fontWeight === w.value
                      ? "bg-amber-500/15 border-amber-500 text-amber-300"
                      : "bg-[#090C12] border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>

          {/* Text Color */}
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-2">
              Metin Rengi
            </span>
            <div className="grid grid-cols-2 gap-2">
              {TEXT_COLOR_OPTIONS.map((c) => (
                <button
                  key={c.value}
                  type="button"
                  onClick={() => onUpdateSettings({ textColor: c.value })}
                  className={`flex items-center gap-2.5 px-3 py-2 rounded-lg border text-xs font-medium transition-colors cursor-pointer ${
                    settings.textColor === c.value
                      ? "bg-slate-800 border-amber-500 text-slate-100"
                      : "bg-[#090C12] border-slate-800 text-slate-400 hover:text-slate-200"
                  }`}
                >
                  <span
                    className="w-3.5 h-3.5 rounded-full border border-white/20 shrink-0"
                    style={{ backgroundColor: c.value }}
                  />
                  <span className="truncate">{c.label}</span>
                </button>
              ))}
            </div>
          </div>

          {/* Background Opacity */}
          <div>
            <div className="flex items-center justify-between mb-2">
              <label
                htmlFor="bg-opacity-range"
                className="text-xs font-semibold text-slate-300"
              >
                Pencere Arka Plan Opaklığı
              </label>
              <span className="text-xs font-mono tabular-nums text-amber-400">
                %{settings.bgOpacity}
              </span>
            </div>
            <input
              id="bg-opacity-range"
              type="range"
              min={0}
              max={95}
              step={5}
              value={settings.bgOpacity}
              onChange={(e) =>
                onUpdateSettings({ bgOpacity: Number(e.target.value) })
              }
              className="w-full accent-amber-500 cursor-pointer"
            />
          </div>

          {/* Line Count & Toggles */}
          <div className="pt-2 border-t border-slate-800/80 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-slate-300">
                Yüzen Pencerede Cümle Sayısı
              </span>
              <div className="flex items-center gap-1 bg-[#090C12] p-1 rounded-lg border border-slate-800">
                {([1, 2, 3] as const).map((cnt) => (
                  <button
                    key={cnt}
                    type="button"
                    onClick={() => onUpdateSettings({ maxLines: cnt })}
                    className={`w-7 h-7 rounded text-xs font-mono tabular-nums font-semibold transition-colors cursor-pointer ${
                      settings.maxLines === cnt
                        ? "bg-amber-500 text-slate-950"
                        : "text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {cnt}
                  </button>
                ))}
              </div>
            </div>

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <span className="text-xs text-slate-300">
                Orijinal konuşmayı üstte göster
              </span>
              <input
                type="checkbox"
                checked={settings.showOriginal}
                onChange={(e) =>
                  onUpdateSettings({ showOriginal: e.target.checked })
                }
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
            </label>

            <label className="flex items-center justify-between gap-3 py-1 cursor-pointer">
              <span className="text-xs text-slate-300">
                Kontrast kenarlık / gölge ekle
              </span>
              <input
                type="checkbox"
                checked={settings.textShadow}
                onChange={(e) =>
                  onUpdateSettings({ textShadow: e.target.checked })
                }
                className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
              />
            </label>
          </div>

          {/* Dubbing Voice */}
          <div className="pt-2 border-t border-slate-800/80">
            <label
              htmlFor="dub-voice-select"
              className="block text-xs font-semibold text-slate-300 mb-1.5"
            >
              Sesli Çeviri (Dublaj) Sesi
            </label>
            <select
              id="dub-voice-select"
              value={selectedVoice}
              disabled={isLive}
              onChange={(e) => onSelectVoice(e.target.value)}
              className="w-full bg-[#090C12] border border-slate-700/80 rounded-lg px-3 py-2 text-xs text-slate-100 focus:outline-none focus:border-amber-500 disabled:opacity-50"
            >
              {voices.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.display_name}
                </option>
              ))}
            </select>
            <p className="text-[11px] text-slate-500 mt-1.5">
              Alt yazı okurken dublajı kapatabilir veya üst çubuktan sesini açabilirsiniz.
            </p>
          </div>
        </div>
      ) : (
        <div className="p-5 space-y-4 overflow-y-auto">
          {/* Sport Profile Selector */}
          <div>
            <span className="block text-xs font-semibold text-slate-300 mb-2">
              Spor Dalı & Jargon Profili
            </span>
            <div className="grid grid-cols-2 gap-1.5">
              {(Object.keys(SPORT_PROFILES) as SportProfileId[]).map((id) => {
                const prof = SPORT_PROFILES[id];
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onChangeSportProfile(id)}
                    className={`px-3 py-2 rounded-lg text-xs font-semibold border text-left transition-colors cursor-pointer ${
                      sportProfileId === id
                        ? "bg-amber-500/15 border-amber-500 text-amber-300"
                        : "bg-[#090C12] border-slate-800 text-slate-400 hover:text-slate-200"
                    }`}
                  >
                    {prof.shortLabel}
                  </button>
                );
              })}
            </div>
            <p className="text-xs text-slate-400 mt-2 leading-relaxed">
              {activeProfile.description}
            </p>
          </div>

          <label className="flex items-center justify-between gap-3 py-2 border-y border-slate-800/80 cursor-pointer">
            <div>
              <span className="block text-xs font-semibold text-slate-200">
                Terim Sözlüğünü Çeviriye Uygula
              </span>
              <span className="block text-[11px] text-slate-500">
                {isLive
                  ? "Değişiklik bir sonraki dinleme oturumunda aktif olur"
                  : "Spor terimleri gerçek Türkçe karşılıklarıyla çevrilir"}
              </span>
            </div>
            <input
              type="checkbox"
              checked={glossaryEnabled}
              onChange={(e) => onToggleGlossary(e.target.checked)}
              className="w-4 h-4 accent-amber-500 rounded cursor-pointer"
            />
          </label>

          {/* Add Custom Term */}
          <form onSubmit={handleAddTerm} className="space-y-2">
            <span className="block text-xs font-semibold text-slate-300">
              Özel Terim / Oyuncu Adı Ekle
            </span>
            <div className="grid grid-cols-2 gap-2">
              <input
                type="text"
                placeholder="Örn: green release"
                value={newSource}
                onChange={(e) => setNewSource(e.target.value)}
                className="bg-[#090C12] border border-slate-700/80 rounded-lg px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                placeholder="Örn: yeşil zamanlama"
                value={newTarget}
                onChange={(e) => setNewTarget(e.target.value)}
                className="bg-[#090C12] border border-slate-700/80 rounded-lg px-2.5 py-2 text-xs text-slate-100 placeholder:text-slate-600 focus:outline-none focus:border-amber-500"
              />
            </div>
            <button
              type="submit"
              className="w-full inline-flex items-center justify-center gap-1.5 py-2 px-3 rounded-lg bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-100 transition-colors cursor-pointer"
            >
              <Plus className="w-3.5 h-3.5" />
              Sözlüğe Ekle
            </button>
          </form>

          {/* Term List */}
          <div className="border border-slate-800/90 rounded-lg overflow-hidden bg-[#090C12]">
            <div className="grid grid-cols-[1fr_1fr_auto] gap-2 px-3 py-2 text-[11px] font-semibold text-slate-400 border-b border-slate-800/80 bg-[#0D111A]">
              <span>Kaynak Terim</span>
              <span>Türkçe Karşılığı</span>
              <span className="sr-only">İşlem</span>
            </div>
            <div className="max-h-64 overflow-y-auto divide-y divide-slate-800/60">
              {customTerms.map((term) => (
                <div
                  key={term.id}
                  className="grid grid-cols-[1fr_1fr_auto] items-center gap-2 px-3 py-2 text-xs"
                >
                  <span className="text-amber-300 font-medium truncate">
                    {term.source}
                  </span>
                  <span className="text-slate-200 truncate">{term.target}</span>
                  <button
                    type="button"
                    onClick={() => onRemoveCustomTerm(term.id)}
                    className="p-1 text-slate-500 hover:text-red-400 transition-colors cursor-pointer"
                    title="Terimi sil"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
              {activeProfile.terms.map((term) => (
                <div
                  key={term.id}
                  className="grid grid-cols-[1fr_1fr] items-center gap-2 px-3 py-2 text-xs"
                >
                  <span className="text-slate-300 truncate">{term.source}</span>
                  <span className="text-slate-400 truncate">{term.target}</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </aside>
  );
}
