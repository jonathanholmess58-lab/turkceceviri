export function BrowserGuide() {
  return (
    <div className="max-w-4xl mx-auto space-y-6">
      <div className="border-b border-slate-800/80 pb-4">
        <h2 className="font-display text-2xl font-bold text-slate-100">
          Firefox ve Chrome ile Video Pencerelerine Entegrasyon Rehberi
        </h2>
        <p className="text-sm text-slate-400 mt-1">
          İzlediğiniz NBA, NBA 2K veya futbol yayınlarının sesini sıfıra yakın gecikmeyle yakalayıp alt yazıyı videonun üzerine yerleştirme yöntemleri.
        </p>
      </div>

      <div className="grid md:grid-cols-2 gap-6">
        <section className="bg-[#111722] border border-slate-800/90 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between text-xs text-amber-400 font-semibold">
            <span>Önerilen En Pratik Yöntem</span>
            <span>Chrome / Edge</span>
          </div>
          <h3 className="font-display text-lg font-bold text-slate-100">
            01. Tek Tıkla Sekme Sesi + Her Zaman Üstte Pencere
          </h3>
          <ol className="text-sm text-slate-300 space-y-2.5 list-decimal list-inside leading-relaxed">
            <li>
              Videonuzu (YouTube, Twitch, NBA League Pass) başka bir Chrome sekmesinde açın.
            </li>
            <li>
              SahaAltı stüdyosunda kaynak olarak{" "}
              <strong className="text-slate-100">Sekme / Ekran Sesi</strong> seçin ve{" "}
              <strong className="text-slate-100">Dinlemeyi Başlat</strong> butonuna tıklayın.
            </li>
            <li>
              Açılan tarayıcı penceresinden videonun olduğu sekmeyi seçip{" "}
              <strong className="text-amber-300">Sekme sesini paylaş</strong> kutucuğunu işaretleyin.
            </li>
            <li>
              <strong className="text-slate-100">Her Zaman Üstte Pencere</strong> butonuna basarak alt yazı kutusunu videonuzun (hatta tam ekran videonun) üzerine sürükleyin.
            </li>
          </ol>
        </section>

        <section className="bg-[#111722] border border-slate-800/90 rounded-xl p-6 space-y-3">
          <div className="flex items-center justify-between text-xs text-slate-400 font-semibold">
            <span>Firefox Kullanıcıları İçin</span>
            <span>Firefox</span>
          </div>
          <h3 className="font-display text-lg font-bold text-slate-100">
            02. Firefox Video PiP + Sistem Sesi Yönlendirme
          </h3>
          <ol className="text-sm text-slate-300 space-y-2.5 list-decimal list-inside leading-relaxed">
            <li>
              Firefox tarayıcı sekmelerinden doğrudan ses yakalamayı kısıtladığı için kaynak olarak{" "}
              <strong className="text-slate-100">Mikrofon / Sanal Ses Kablosu</strong> modunu seçin.
            </li>
            <li>
              Bilgisayar hoparlöründen gelen sesi mikrofonla yakalayabilir ya da temiz dijital aktarım için ücretsiz bir sanal ses kablosu (Windows: <em>VB-Cable / Stereo Karışımı</em>, macOS: <em>BlackHole</em>, Linux: <em>PulseAudio Monitor</em>) seçebilirsiniz.
            </li>
            <li>
              Alt yazıyı Firefox’ta yüzen pencere yapmak için{" "}
              <strong className="text-amber-300">Video PiP (Firefox & Evrensel)</strong> kutusunun üzerine gelip Firefox’un kendi{" "}
              <strong className="text-slate-100">Pencere İçinde Pencere</strong> simgesine tıklayın.
            </li>
          </ol>
        </section>
      </div>

      <section className="bg-[#111722] border border-slate-800/90 rounded-xl p-6 space-y-2">
        <h3 className="font-display text-base font-bold text-slate-100">
          03. Cümle Bitişi ve Terim Doğruluğu İpuçları
        </h3>
        <p className="text-sm text-slate-300 leading-relaxed">
          Konuşmacı nefes aldığında veya cümleyi bitirdiğinde çeviri anında alttaki akışa sabitlenir; cümle devam ederken ise kelimeler canlı olarak akmaya devam eder. NBA 2K yayınlarında <em>green release</em>, <em>takeover</em> veya futbol yayınlarında <em>clean sheet</em> gibi ifadelerin yanlış çevrilmesini önlemek için sağdaki{" "}
          <strong className="text-slate-100">Spor Terimleri</strong> sekmesinden ilgili branşı seçebilir veya kendi özel terimlerinizi ekleyebilirsiniz.
        </p>
      </section>
    </div>
  );
}
