import type { GlossaryTerm, SportProfile, SportProfileId } from "../types/subtitle";

export const SPORT_PROFILES: Record<SportProfileId, SportProfile> = {
  nba: {
    id: "nba",
    label: "NBA & Basketbol Röportajları",
    shortLabel: "NBA",
    description:
      "Maç sonu soyunma odası röportajları, koç açıklamaları ve basketbol taktik terimleri.",
    terms: [
      { id: "nba-1", source: "pick and roll", target: "ikili oyun (pick and roll)" },
      { id: "nba-2", source: "turnover", target: "top kaybı" },
      { id: "nba-3", source: "step-back", target: "geri adım şutu (step-back)" },
      { id: "nba-4", source: "paint / in the paint", target: "boyalı alan" },
      { id: "nba-5", source: "rim protector", target: "çember savunucusu" },
      { id: "nba-6", source: "clutch time", target: "kritik anlar / maç sonu" },
      { id: "nba-7", source: "double-double / triple-double", target: "double-double / triple-double" },
      { id: "nba-8", source: "buzzer-beater", target: "son saniye basketi" },
      { id: "nba-9", source: "foul trouble", target: "faul problemi" },
      { id: "nba-10", source: "locker room", target: "soyunma odası" },
      { id: "nba-11", source: "isolation / iso", target: "bire bir hücum (iso)" },
      { id: "nba-12", source: "rebound / box out", target: "ribaund / rakibi kutulama" },
    ],
  },
  nba2k: {
    id: "nba2k",
    label: "NBA 2K & Basketbol Esporu",
    shortLabel: "NBA 2K",
    description:
      "MyCAREER, Park, Pro-Am yayınları, build rehberleri ve 2K topluluk jargonu.",
    terms: [
      { id: "2k-1", source: "green release / greening", target: "yeşil zamanlama / kusursuz şut" },
      { id: "2k-2", source: "badge", target: "rozet (badge)" },
      { id: "2k-3", source: "takeover", target: "devralma modu (takeover)" },
      { id: "2k-4", source: "build", target: "oyuncu yapısı (build)" },
      { id: "2k-5", source: "ankle breaker", target: "bilek kıran çalım" },
      { id: "2k-6", source: "contact dunk", target: "temaslı smaç" },
      { id: "2k-7", source: "shot meter off", target: "şut göstergesi kapalı" },
      { id: "2k-8", source: "attribute / cap", target: "oyuncu özelliği / üst sınır" },
      { id: "2k-9", source: "patch / nerf / buff", target: "yama / zayıflatma / güçlendirme" },
      { id: "2k-10", source: "dribble moves / sigs", target: "dribling hareketleri / özel animasyonlar" },
      { id: "2k-11", source: "park / rec / pro-am", target: "Park / Rec / Pro-Am" },
      { id: "2k-12", source: "latency / delay", target: "gecikme" },
    ],
  },
  football: {
    id: "football",
    label: "Futbol Oyuncu & Teknik Direktör Röportajları",
    shortLabel: "Futbol",
    description:
      "Premier League, Şampiyonlar Ligi ve maç sonrası saha kenarı röportajları.",
    terms: [
      { id: "fb-1", source: "clean sheet", target: "gol yemeden bitirmek" },
      { id: "fb-2", source: "pressing / high press", target: "ön alan baskısı / pres" },
      { id: "fb-3", source: "counter-attack / transition", target: "kontratak / geçiş oyunu" },
      { id: "fb-4", source: "buildup play", target: "geriden oyun kurma" },
      { id: "fb-5", source: "box-to-box", target: "iki yönlü orta saha" },
      { id: "fb-6", source: "offside trap", target: "ofsayt tuzağı" },
      { id: "fb-7", source: "clinical finish", target: "net bitiricilik" },
      { id: "fb-8", source: "gaffer / manager", target: "teknik direktör / hoca" },
      { id: "fb-9", source: "dressing room", target: "soyunma odası" },
      { id: "fb-10", source: "stoppage time", target: "uzatma dakikaları" },
      { id: "fb-11", source: "set piece", target: "duran top" },
      { id: "fb-12", source: "expected goals / xG", target: "gol beklentisi (xG)" },
    ],
  },
  general: {
    id: "general",
    label: "Genel Spor & Podcast",
    shortLabel: "Genel",
    description:
      "Spor belgeselleri, karma spor programları ve atlet röportajları.",
    terms: [
      { id: "gen-1", source: "playoffs / postseason", target: "play-off aşaması" },
      { id: "gen-2", source: "momentum", target: "ivme / momentum" },
      { id: "gen-3", source: "chemistry", target: "takım uyumu" },
      { id: "gen-4", source: "underdog", target: "sürpriz adayı / favori olmayan" },
      { id: "gen-5", source: "comeback", target: "geri dönüş" },
      { id: "gen-6", source: "rookie", target: "çaylak oyuncu" },
      { id: "gen-7", source: "veteran", target: "tecrübeli oyuncu" },
      { id: "gen-8", source: "halftime", target: "devre arası" },
    ],
  },
};

export function buildGlossaryPrompt(
  profileId: SportProfileId,
  customTerms: GlossaryTerm[],
  enabled: boolean
): string {
  if (!enabled) return "";
  const profile = SPORT_PROFILES[profileId];
  const combined = [...customTerms, ...profile.terms].slice(0, 18);
  return combined.map((t) => `${t.source}=${t.target}`).join(", ");
}
