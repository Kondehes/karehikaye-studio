# KareHikaye Studio

Reels ve Shorts için **1080×1920 (9:16)** dikey formatta sinematik **Chat Story (Mesajlaşma Hikayeleri)** videoları üreten, derleme gerektirmeyen (`index.html` + modüler JS/CSS) tarayıcı içi video stüdyosu.

## Özellikler

- **Gerçek 1080×1920 Çözünürlük:** Tüm arayüz (arka plan, durum çubuğu, mesaj balonları, `yazıyor...` animasyonu ve efektler) doğrudan `1080×1920` piksel `<canvas>` üzerine çizilir; ekranda yalnızca CSS ile ölçeklenir.
- **İki Hazır Tema:** Tek tıkla **WhatsApp Dark** (doodle desenli, mavi çift tikli) ve **iMessage Dark** (OLED siyah, Dynamic Island, kıvrımlı alt kuyruk) arasında geçiş.
- **Gerçekçi Detaylar:** Özelleştirilebilir saat (`03:14`), ağ (`5G`/`4.5G`/`LTE`/`Wi-Fi`), pil yüzdesi, sinyal gücü, kişi başlığı (`Çevrimiçi` / `yazıyor...`), metin uzunluğuna göre otomatik `yazıyor...` balonu, spring-easing girişler ve yumuşak otomatik kaydırma.
- **Kusursuz Türkçe Desteği:** `İ, Ş, Ğ, Ü, Ö, Ç, ı` ve emoji güvenli grafem bazlı `word-wrap` hesaplaması.
- **Sinematik Ters Köşe Efektleri:** Herhangi bir mesaja `"effect": "shake" | "glitch" | "red_vignette"` ekleyerek kamera sarsıntısı, RGB glitch veya nabız atan kırmızı gerilim vinyeti tetikleme; üst katmanda opsiyonel film greni ve vinyet.
- **Prosedürel Ses Tasarımı (Web Audio API):** Harici ses dosyası olmadan üretilen `Incoming Ping`, `Outgoing Pop`, `Twist Impact` (sub-bass darbesi), isteğe bağlı **Dahili Gerilim Ambiyansı** ve kendi MP3/WAV fon müziğini yükleme desteği.
- **60 FPS Video Kaydı:** `canvas.captureStream(60)` + Web Audio API çıkışı birleştirilerek `MediaRecorder` (**VP9/WebM, 12 Mbps, 192 kbps Opus**) ile senkronize indirme.
- **Reels/Shorts Safe Zone:** Videoya kaydedilmeyen, yalnızca önizleme üzerinde açılıp kapatılabilen güvenli alan rehberi.

## Kullanım

1. Bu depoyu indirin (**Code → Download ZIP**) veya `git clone` ile bilgisayarınıza alın.
2. `index.html` dosyasını modern bir tarayıcıda (Chrome veya Edge önerilir) doğrudan açın — derleme veya sunucu gerektirmez.
3. Varsayılan **“Asansör (4. Kat)”** hikayesini JSON editöründen düzenleyin ve **Güncelle & Oynat** butonuna basın.
4. Hazır olduğunuzda **1080×1920 Video Kaydet (60 FPS)** butonuna basarak videoyu otomatik oluşturup indirin.

## Kısayollar

- `Space` — Oynat / Duraklat
- `R` — Başa sar ve oynat

## Mesaj JSON Şeması

```json
{
  "from": "in",
  "text": "İyi de... bu binada 4. kat yok ki.",
  "time": "03:16",
  "delay": 900,
  "typingDuration": 1900,
  "effect": "shake"
}
```

Desteklenen `effect` değerleri: `"shake"`, `"glitch"`, `"red_vignette"` (virgülle veya dizi olarak birleştirilebilir).
