(function (global) {
  'use strict';

  const ChatStudio = (global.ChatStudio = global.ChatStudio || {});

  function slugifyFileName(title) {
    const trMap = {
      'ç': 'c', 'Ç': 'c',
      'ğ': 'g', 'Ğ': 'g',
      'ı': 'i', 'İ': 'i',
      'ö': 'o', 'Ö': 'o',
      'ş': 's', 'Ş': 's',
      'ü': 'u', 'Ü': 'u'
    };
    const ascii = String(title || 'chat-story')
      .split('')
      .map((ch) => trMap[ch] || ch)
      .join('')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '');
    return `${ascii || 'chat-story'}-1080x1920-60fps.webm`;
  }

  class VideoRecorder {
    constructor(canvas, audioEngine) {
      this.canvas = canvas;
      this.audioEngine = audioEngine;
      this.mediaRecorder = null;
      this.chunks = [];
      this.isRecording = false;
      this.canvasStream = null;
      this.mimeType = this.pickMimeType();
      this._canceled = false;
      this._onComplete = null;
      this._onError = null;
    }

    isSupported() {
      return (
        typeof global.MediaRecorder !== 'undefined' &&
        typeof this.canvas.captureStream === 'function'
      );
    }

    pickMimeType() {
      if (typeof global.MediaRecorder === 'undefined') return '';
      const candidates = [
        'video/webm;codecs=vp9,opus',
        'video/webm;codecs=vp8,opus',
        'video/webm;codecs=vp9',
        'video/webm;codecs=vp8',
        'video/webm'
      ];
      for (const mime of candidates) {
        if (global.MediaRecorder.isTypeSupported && global.MediaRecorder.isTypeSupported(mime)) {
          return mime;
        }
      }
      return '';
    }

    getCodecLabel() {
      if (!this.isSupported()) return 'MediaRecorder desteklenmiyor';
      if (this.mimeType.includes('vp9')) return 'VP9 · Opus hazır';
      if (this.mimeType.includes('vp8')) return 'VP8 · Opus hazır';
      return 'WebM hazır';
    }

    start(storyTitle, callbacks = {}) {
      if (!this.isSupported()) {
        throw new Error('Bu tarayıcı 60 FPS video kaydını (MediaRecorder) desteklemiyor.');
      }
      if (this.isRecording) return;

      this.chunks = [];
      this._canceled = false;
      this._onComplete = callbacks.onComplete || null;
      this._onError = callbacks.onError || null;

      // 60 FPS canvas akışı + Web Audio API mikslenmiş ses akışı
      this.canvasStream = this.canvas.captureStream(60);
      const tracks = [...this.canvasStream.getVideoTracks()];

      try {
        const audioStream = this.audioEngine.getOutputStream();
        if (audioStream) {
          audioStream.getAudioTracks().forEach((t) => tracks.push(t));
        }
      } catch (err) {
        console.warn('Ses akışı eklenemedi, sessiz kayıt yapılacak:', err);
      }

      const combinedStream = new MediaStream(tracks);
      const options = {
        videoBitsPerSecond: 12_000_000,
        audioBitsPerSecond: 192_000
      };
      if (this.mimeType) {
        options.mimeType = this.mimeType;
      }

      this.mediaRecorder = new MediaRecorder(combinedStream, options);

      this.mediaRecorder.ondataavailable = (ev) => {
        if (ev.data && ev.data.size > 0) {
          this.chunks.push(ev.data);
        }
      };

      this.mediaRecorder.onerror = (ev) => {
        this._cleanupTracks();
        this.isRecording = false;
        if (this._onError) {
          this._onError(ev.error || new Error('Video kaydı sırasında hata oluştu.'));
        }
      };

      this.mediaRecorder.onstop = () => {
        const canceled = this._canceled;
        const mime = this.mimeType || 'video/webm';
        const blob = new Blob(this.chunks, { type: mime });
        this.chunks = [];
        this._cleanupTracks();
        this.isRecording = false;

        if (!canceled && blob.size > 0) {
          const filename = slugifyFileName(storyTitle);
          this._triggerDownload(blob, filename);
          if (this._onComplete) {
            this._onComplete({ filename, sizeBytes: blob.size });
          }
        } else if (this._onComplete) {
          this._onComplete({ canceled: true });
        }
      };

      this.mediaRecorder.start(250);
      this.isRecording = true;
    }

    stop(cancel = false) {
      if (!this.isRecording || !this.mediaRecorder) return;
      this._canceled = Boolean(cancel);
      if (this.mediaRecorder.state !== 'inactive') {
        this.mediaRecorder.stop();
      }
    }

    _cleanupTracks() {
      // Yalnızca canvasCapture track'lerini durdur; AudioEngine destination korunur
      if (this.canvasStream) {
        this.canvasStream.getTracks().forEach((t) => {
          try { t.stop(); } catch (_) {}
        });
        this.canvasStream = null;
      }
    }

    _triggerDownload(blob, filename) {
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 4000);
    }
  }

  ChatStudio.VideoRecorder = VideoRecorder;
})(window);
