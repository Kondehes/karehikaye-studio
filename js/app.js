(function (global) {
  'use strict';

  const ChatStudio = (global.ChatStudio = global.ChatStudio || {});

  const OUTRO_HOLD_MS = 1800;

  function clamp(v, min, max) {
    return v < min ? min : v > max ? max : v;
  }

  function formatMMSS(ms) {
    const totalSec = Math.max(0, Math.floor(ms / 1000));
    const m = String(Math.floor(totalSec / 60)).padStart(2, '0');
    const s = String(totalSec % 60).padStart(2, '0');
    return `${m}:${s}`;
  }

  function normalizeSender(fromVal) {
    const s = String(fromVal || 'in').trim().toLowerCase();
    if (s === 'out' || s === 'me' || s === 'ben' || s === 'right' || s === 'self') return 'out';
    return 'in';
  }

  function validateStoryObject(parsed) {
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      throw new Error('Kök JSON bir nesne ({ ... }) olmalıdır.');
    }
    if (!Array.isArray(parsed.messages) || parsed.messages.length === 0) {
      throw new Error('"messages" alanı en az 1 mesaj içeren bir dizi olmalıdır.');
    }

    const sanitizedMessages = parsed.messages.map((m, idx) => {
      if (!m || typeof m !== 'object') {
        throw new Error(`${idx + 1}. mesaj geçerli bir nesne değil.`);
      }
      if (typeof m.text !== 'string' || m.text.trim().length === 0) {
        throw new Error(`${idx + 1}. mesajda metin ("text") boş olamaz.`);
      }
      return {
        from: normalizeSender(m.from),
        text: m.text,
        time: typeof m.time === 'string' ? m.time : undefined,
        delay: Number.isFinite(Number(m.delay)) ? Math.max(0, Number(m.delay)) : undefined,
        typingDuration: Number.isFinite(Number(m.typingDuration))
          ? Math.max(200, Number(m.typingDuration))
          : undefined,
        effect: m.effect || undefined,
        _effects: ChatStudio.normalizeEffects(m.effect)
      };
    });

    const contact = parsed.contact && typeof parsed.contact === 'object' ? parsed.contact : {};
    const statusBar = parsed.statusBar && typeof parsed.statusBar === 'object' ? parsed.statusBar : {};

    return {
      title: typeof parsed.title === 'string' && parsed.title.trim() ? parsed.title.trim() : 'Chat Story',
      datePill: typeof parsed.datePill === 'string' ? parsed.datePill : 'BUGÜN',
      contact: {
        name: typeof contact.name === 'string' && contact.name.trim() ? contact.name.trim() : 'Defne',
        initials: typeof contact.initials === 'string' && contact.initials.trim()
          ? contact.initials.trim().slice(0, 3)
          : '',
        subtitle: typeof contact.subtitle === 'string' ? contact.subtitle : 'Çevrimiçi',
        avatarColor: typeof contact.avatarColor === 'string' && /^#[0-9a-f]{6}$/i.test(contact.avatarColor)
          ? contact.avatarColor
          : '#246c64'
      },
      statusBar: {
        time: typeof statusBar.time === 'string' && statusBar.time.trim() ? statusBar.time.trim() : '03:14',
        network: typeof statusBar.network === 'string' ? statusBar.network : '5G',
        battery: Number.isFinite(Number(statusBar.battery)) ? clamp(Math.round(Number(statusBar.battery)), 1, 100) : 14,
        signal: Number.isFinite(Number(statusBar.signal)) ? clamp(Math.round(Number(statusBar.signal)), 1, 4) : 3
      },
      messages: sanitizedMessages
    };
  }

  class StudioApp {
    constructor() {
      this.canvas = document.getElementById('renderCanvas');
      this.audio = new ChatStudio.AudioEngine();
      this.renderer = new ChatStudio.CanvasRenderer(this.canvas);
      this.recorder = new ChatStudio.VideoRecorder(this.canvas, this.audio);

      this.themeId = 'whatsapp';
      this.story = validateStoryObject(ChatStudio.cloneStory(ChatStudio.DEFAULT_STORY_KEY));
      this.options = {
        typingSpeed: 1.0,
        delayScale: 1.0,
        fontScale: 100,
        datePill: this.story.datePill,
        grainEnabled: true,
        grainIntensity: 28,
        vignetteEnabled: true,
        vignetteIntensity: 38
      };

      this.timeline = [];
      this.totalDurationMs = 0;

      // Oynatma durumu
      this.isPlaying = false;
      this.isRecordingMode = false;
      this.isInitialPreview = true;
      this.playheadMs = 0;
      this.lastTickPerfMs = 0;
      this.lastTriggeredIndex = -1;
      this.activeTypingIndex = -1;
      this.typingStartPerfMs = 0;
      this.visibleMessages = [];
      this.snapScrollOnce = true;
      this.fadeStartedForExport = false;

      this._toastTimer = null;
      this._rafId = null;

      this._bindElements();
      this._bindEvents();
      this._rebuildTimeline();
      this._syncControlsFromStory();
      this._writeJsonEditor(ChatStudio.cloneStory(ChatStudio.DEFAULT_STORY_KEY));
      this._renderSceneList();
      this._renderTimelineMarkers();

      // İlk açılışta sahneyi boş değil, ilk 4 mesajla zengin bir önizleme olarak göster
      this._showInitialPreviewSnapshot();
      this._updateExportSupportText();

      // Google Font yüklenince yeniden çiz
      if (document.fonts && document.fonts.ready) {
        document.fonts.ready.then(() => {
          this.snapScrollOnce = true;
          this._renderCurrentFrame(performance.now(), 0.016);
        }).catch(() => {});
      }

      this._startLoop();
    }

    _bindElements() {
      this.el = {
        // Üst bar
        topThemeWA: document.getElementById('topThemeWhatsApp'),
        topThemeIM: document.getElementById('topThemeIMessage'),
        cardThemeWA: document.getElementById('cardThemeWhatsApp'),
        cardThemeIM: document.getElementById('cardThemeIMessage'),
        statusChip: document.getElementById('globalStatusChip'),
        statusText: document.getElementById('globalStatusText'),

        // Sekmeler
        tabBtns: Array.from(document.querySelectorAll('.tab-btn')),
        tabPanes: Array.from(document.querySelectorAll('.tab-pane')),

        // Senaryo
        templateSelect: document.getElementById('templateSelect'),
        jsonEditor: document.getElementById('jsonEditor'),
        jsonEditorWrap: document.querySelector('.json-editor-wrap'),
        jsonLineInfo: document.getElementById('jsonLineInfo'),
        jsonValidBadge: document.getElementById('jsonValidBadge'),
        jsonError: document.getElementById('jsonError'),
        btnFormatJson: document.getElementById('btnFormatJson'),
        btnResetJson: document.getElementById('btnResetJson'),
        btnApplyPlay: document.getElementById('btnApplyPlay'),
        sceneList: document.getElementById('sceneList'),
        sceneCountMeta: document.getElementById('sceneCountMeta'),

        // Görünüm
        inputContactName: document.getElementById('inputContactName'),
        inputContactInitials: document.getElementById('inputContactInitials'),
        inputContactSubtitle: document.getElementById('inputContactSubtitle'),
        inputAvatarColor: document.getElementById('inputAvatarColor'),
        avatarColorHex: document.getElementById('avatarColorHex'),
        inputStatusTime: document.getElementById('inputStatusTime'),
        selectNetwork: document.getElementById('selectNetwork'),
        rangeBattery: document.getElementById('rangeBattery'),
        valBattery: document.getElementById('valBattery'),
        rangeSignal: document.getElementById('rangeSignal'),
        valSignal: document.getElementById('valSignal'),
        inputDatePill: document.getElementById('inputDatePill'),
        rangeTypingSpeed: document.getElementById('rangeTypingSpeed'),
        valTypingSpeed: document.getElementById('valTypingSpeed'),
        rangeDelayScale: document.getElementById('rangeDelayScale'),
        valDelayScale: document.getElementById('valDelayScale'),
        rangeFontScale: document.getElementById('rangeFontScale'),
        valFontScale: document.getElementById('valFontScale'),
        toggleGrain: document.getElementById('toggleGrain'),
        rangeGrain: document.getElementById('rangeGrain'),
        valGrain: document.getElementById('valGrain'),
        toggleVignette: document.getElementById('toggleVignette'),
        rangeVignette: document.getElementById('rangeVignette'),
        valVignette: document.getElementById('valVignette'),

        // Ses & Efekt
        toggleSfx: document.getElementById('toggleSfx'),
        rangeSfxVol: document.getElementById('rangeSfxVol'),
        valSfxVol: document.getElementById('valSfxVol'),
        btnTestIncoming: document.getElementById('btnTestIncoming'),
        btnTestOutgoing: document.getElementById('btnTestOutgoing'),
        btnTestTwist: document.getElementById('btnTestTwist'),
        bgmDropzone: document.getElementById('bgmDropzone'),
        bgmFileInput: document.getElementById('bgmFileInput'),
        bgmFileLabel: document.getElementById('bgmFileLabel'),
        bgmFileMeta: document.getElementById('bgmFileMeta'),
        bgmActiveRow: document.getElementById('bgmActiveRow'),
        bgmDurationText: document.getElementById('bgmDurationText'),
        btnRemoveBgm: document.getElementById('btnRemoveBgm'),
        rangeBgmVol: document.getElementById('rangeBgmVol'),
        valBgmVol: document.getElementById('valBgmVol'),
        toggleDrone: document.getElementById('toggleDrone'),
        btnFxShake: document.getElementById('btnFxShake'),
        btnFxGlitch: document.getElementById('btnFxGlitch'),
        btnFxVignette: document.getElementById('btnFxVignette'),

        // Export
        btnExportVideo: document.getElementById('btnExportVideo'),
        exportBtnLabel: document.getElementById('exportBtnLabel'),
        exportSupportLabel: document.getElementById('exportSupportLabel'),
        recordingProgress: document.getElementById('recordingProgress'),
        recPhaseText: document.getElementById('recPhaseText'),
        recTimerText: document.getElementById('recTimerText'),
        recProgressFill: document.getElementById('recProgressFill'),

        // Önizleme kontrolleri
        btnToggleSafeZone: document.getElementById('btnToggleSafeZone'),
        safeZoneOverlay: document.getElementById('safeZoneOverlay'),
        btnQuickAudio: document.getElementById('btnQuickAudio'),
        btnQuickGrain: document.getElementById('btnQuickGrain'),
        btnRestart: document.getElementById('btnRestart'),
        btnPlayPause: document.getElementById('btnPlayPause'),
        playIcon: document.getElementById('playIcon'),
        pauseIcon: document.getElementById('pauseIcon'),
        timelineTrack: document.getElementById('timelineTrack'),
        timelineFill: document.getElementById('timelineFill'),
        timelineMarkers: document.getElementById('timelineMarkers'),
        timelineThumb: document.getElementById('timelineThumb'),
        timecodeDisplay: document.getElementById('timecodeDisplay'),
        fpsReadout: document.getElementById('fpsReadout'),
        toast: document.getElementById('studioToast')
      };
    }

    _bindEvents() {
      // Sekme geçişleri
      this.el.tabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
          const target = btn.dataset.tab;
          this.el.tabBtns.forEach((b) => {
            const active = b.dataset.tab === target;
            b.classList.toggle('is-active', active);
            b.setAttribute('aria-selected', String(active));
          });
          this.el.tabPanes.forEach((p) => {
            p.classList.toggle('is-active', p.id === `tab-${target}`);
          });
        });
      });

      // Tema butonları
      [this.el.topThemeWA, this.el.topThemeIM, this.el.cardThemeWA, this.el.cardThemeIM].forEach((btn) => {
        btn.addEventListener('click', () => this.setTheme(btn.dataset.theme));
      });

      // Şablon seçici
      this.el.templateSelect.addEventListener('change', () => {
        const key = this.el.templateSelect.value;
        const fresh = ChatStudio.cloneStory(key);
        this._writeJsonEditor(fresh);
        this.story = validateStoryObject(fresh);
        this.options.datePill = this.story.datePill;
        this._syncControlsFromStory();
        this._rebuildTimeline();
        this._renderSceneList();
        this._renderTimelineMarkers();
        this.restartAndPlay(false);
        this._showToast(`"${this.story.title}" yüklendi.`);
      });

      // Canlı JSON doğrulama
      this.el.jsonEditor.addEventListener('input', () => {
        this._validateEditorSilent();
      });

      this.el.btnFormatJson.addEventListener('click', () => {
        try {
          const parsed = JSON.parse(this.el.jsonEditor.value);
          this._writeJsonEditor(parsed);
          this._clearJsonError();
          this._showToast('JSON biçimlendirildi.');
        } catch (err) {
          this._showJsonError(err.message);
        }
      });

      this.el.btnResetJson.addEventListener('click', () => {
        const key = this.el.templateSelect.value || ChatStudio.DEFAULT_STORY_KEY;
        const fresh = ChatStudio.cloneStory(key);
        this._writeJsonEditor(fresh);
        this.story = validateStoryObject(fresh);
        this.options.datePill = this.story.datePill;
        this._syncControlsFromStory();
        this._rebuildTimeline();
        this._renderSceneList();
        this._renderTimelineMarkers();
        this._showInitialPreviewSnapshot();
        this._showToast('Senaryo varsayılana sıfırlandı.');
      });

      this.el.btnApplyPlay.addEventListener('click', () => {
        if (this.isRecordingMode) {
          this._showToast('Kayıt sırasında senaryo güncellenemez.', true);
          return;
        }
        try {
          const parsed = JSON.parse(this.el.jsonEditor.value);
          this.story = validateStoryObject(parsed);
          this.options.datePill = this.story.datePill;
          this._clearJsonError();
          this._syncControlsFromStory();
          this._rebuildTimeline();
          this._renderSceneList();
          this._renderTimelineMarkers();
          this.restartAndPlay(true);
          this._showToast(`"${this.story.title}" güncellendi ve oynatılıyor.`);
        } catch (err) {
          this._showJsonError(err.message);
          this._showToast('JSON hatası: lütfen mesajı kontrol edin.', true);
        }
      });

      // Görünüm kontrolleri
      const syncContact = () => {
        this.story.contact.name = this.el.inputContactName.value || 'Defne';
        this.story.contact.initials = (this.el.inputContactInitials.value || this.story.contact.name.slice(0, 2)).toUpperCase();
        this.story.contact.subtitle = this.el.inputContactSubtitle.value || 'Çevrimiçi';
        this.story.contact.avatarColor = this.el.inputAvatarColor.value;
        this.el.avatarColorHex.textContent = this.el.inputAvatarColor.value.toLowerCase();
      };
      this.el.inputContactName.addEventListener('input', syncContact);
      this.el.inputContactInitials.addEventListener('input', syncContact);
      this.el.inputContactSubtitle.addEventListener('input', syncContact);
      this.el.inputAvatarColor.addEventListener('input', syncContact);

      const syncStatusBar = () => {
        this.story.statusBar.time = this.el.inputStatusTime.value || '03:14';
        this.story.statusBar.network = this.el.selectNetwork.value;
        this.story.statusBar.battery = Number(this.el.rangeBattery.value);
        this.story.statusBar.signal = Number(this.el.rangeSignal.value);
        this.el.valBattery.textContent = `${this.story.statusBar.battery}%`;
        this.el.valSignal.textContent = `${this.story.statusBar.signal} / 4`;
      };
      this.el.inputStatusTime.addEventListener('input', syncStatusBar);
      this.el.selectNetwork.addEventListener('change', syncStatusBar);
      this.el.rangeBattery.addEventListener('input', syncStatusBar);
      this.el.rangeSignal.addEventListener('input', syncStatusBar);

      this.el.inputDatePill.addEventListener('input', () => {
        this.options.datePill = this.el.inputDatePill.value;
        this.story.datePill = this.options.datePill;
      });

      this.el.rangeTypingSpeed.addEventListener('input', () => {
        this.options.typingSpeed = Number(this.el.rangeTypingSpeed.value);
        this.el.valTypingSpeed.textContent = `${this.options.typingSpeed.toFixed(1)}×`;
        this._rebuildTimelinePreserveRatio();
      });

      this.el.rangeDelayScale.addEventListener('input', () => {
        this.options.delayScale = Number(this.el.rangeDelayScale.value);
        this.el.valDelayScale.textContent = `${this.options.delayScale.toFixed(1)}×`;
        this._rebuildTimelinePreserveRatio();
      });

      this.el.rangeFontScale.addEventListener('input', () => {
        this.options.fontScale = Number(this.el.rangeFontScale.value);
        this.el.valFontScale.textContent = `${this.options.fontScale}%`;
      });

      // Gren & Vinyet
      const syncGrain = (on) => {
        this.options.grainEnabled = on;
        this.el.toggleGrain.checked = on;
        this.el.btnQuickGrain.classList.toggle('is-active', on);
        this.el.btnQuickGrain.setAttribute('aria-pressed', String(on));
      };
      this.el.toggleGrain.addEventListener('change', () => syncGrain(this.el.toggleGrain.checked));
      this.el.btnQuickGrain.addEventListener('click', () => syncGrain(!this.options.grainEnabled));

      this.el.rangeGrain.addEventListener('input', () => {
        this.options.grainIntensity = Number(this.el.rangeGrain.value);
        this.el.valGrain.textContent = `${this.options.grainIntensity}%`;
      });

      this.el.toggleVignette.addEventListener('change', () => {
        this.options.vignetteEnabled = this.el.toggleVignette.checked;
      });
      this.el.rangeVignette.addEventListener('input', () => {
        this.options.vignetteIntensity = Number(this.el.rangeVignette.value);
        this.el.valVignette.textContent = `${this.options.vignetteIntensity}%`;
      });

      // Ses kontrolleri
      const syncAudioEnabled = (on) => {
        this.audio.setEnabled(on);
        this.el.toggleSfx.checked = on;
        this.el.btnQuickAudio.classList.toggle('is-active', on);
        this.el.btnQuickAudio.setAttribute('aria-pressed', String(on));
        this.el.btnQuickAudio.lastChild.textContent = on ? ' Ses Açık' : ' Sessiz';
      };
      this.el.toggleSfx.addEventListener('change', () => syncAudioEnabled(this.el.toggleSfx.checked));
      this.el.btnQuickAudio.addEventListener('click', () => syncAudioEnabled(!this.audio.enabled));

      this.el.rangeSfxVol.addEventListener('input', () => {
        const v = Number(this.el.rangeSfxVol.value);
        this.el.valSfxVol.textContent = `${v}%`;
        this.audio.setSfxVolume(v / 100);
      });

      this.el.rangeBgmVol.addEventListener('input', () => {
        const v = Number(this.el.rangeBgmVol.value);
        this.el.valBgmVol.textContent = `${v}%`;
        this.audio.setBgmVolume(v / 100);
      });

      this.el.toggleDrone.addEventListener('change', () => {
        this.audio.setDroneEnabled(this.el.toggleDrone.checked);
      });

      // SFX test butonları
      this.el.btnTestIncoming.addEventListener('click', () => {
        this.audio.playIncoming(this.themeId);
      });
      this.el.btnTestOutgoing.addEventListener('click', () => {
        this.audio.playOutgoing();
      });
      this.el.btnTestTwist.addEventListener('click', () => {
        this.audio.playTwist('shake');
      });

      // Efekt önizleme butonları
      this.el.btnFxShake.addEventListener('click', () => {
        this.renderer.triggerManualEffect('shake', performance.now());
        this.audio.playTwist('shake');
      });
      this.el.btnFxGlitch.addEventListener('click', () => {
        this.renderer.triggerManualEffect('glitch', performance.now());
        this.audio.playTwist('glitch');
      });
      this.el.btnFxVignette.addEventListener('click', () => {
        this.renderer.triggerManualEffect('red_vignette', performance.now());
        this.audio.playTwist('red_vignette');
      });

      // Fon müziği yükleme & sürükle-bırak
      this.el.bgmFileInput.addEventListener('change', (ev) => {
        const file = ev.target.files && ev.target.files[0];
        if (file) this._handleBgmUpload(file);
      });

      ['dragenter', 'dragover'].forEach((name) => {
        this.el.bgmDropzone.addEventListener(name, (ev) => {
          ev.preventDefault();
          this.el.bgmDropzone.classList.add('is-dragover');
        });
      });
      ['dragleave', 'drop'].forEach((name) => {
        this.el.bgmDropzone.addEventListener(name, (ev) => {
          ev.preventDefault();
          this.el.bgmDropzone.classList.remove('is-dragover');
        });
      });
      this.el.bgmDropzone.addEventListener('drop', (ev) => {
        const file = ev.dataTransfer && ev.dataTransfer.files && ev.dataTransfer.files[0];
        if (file) this._handleBgmUpload(file);
      });

      this.el.btnRemoveBgm.addEventListener('click', () => {
        this.audio.clearBgm();
        this.el.bgmFileInput.value = '';
        this.el.bgmFileLabel.textContent = 'MP3 / WAV dosyası seç veya bırak';
        this.el.bgmFileMeta.textContent = 'Kayıt sırasında videoya otomatik mikslenir';
        this.el.bgmActiveRow.hidden = true;
        this._showToast('Fon müziği kaldırıldı.');
      });

      // Safe Zone toggle
      this.el.btnToggleSafeZone.addEventListener('click', () => {
        const nextHidden = !this.el.safeZoneOverlay.hidden;
        this.el.safeZoneOverlay.hidden = nextHidden;
        this.el.btnToggleSafeZone.classList.toggle('is-active', !nextHidden);
        this.el.btnToggleSafeZone.setAttribute('aria-pressed', String(!nextHidden));
      });

      // Transport kontrolleri
      this.el.btnPlayPause.addEventListener('click', () => this.togglePlayPause());
      this.el.btnRestart.addEventListener('click', () => this.restartAndPlay(true));

      // Timeline scrubber
      let isScrubbing = false;
      const scrubToEvent = (ev) => {
        if (this.isRecordingMode) return;
        const rect = this.el.timelineTrack.getBoundingClientRect();
        const pct = clamp((ev.clientX - rect.left) / rect.width, 0, 1);
        this.seekTo(pct * this.totalDurationMs);
      };
      this.el.timelineTrack.addEventListener('pointerdown', (ev) => {
        if (this.isRecordingMode) return;
        isScrubbing = true;
        this.el.timelineTrack.setPointerCapture(ev.pointerId);
        scrubToEvent(ev);
      });
      this.el.timelineTrack.addEventListener('pointermove', (ev) => {
        if (!isScrubbing) return;
        scrubToEvent(ev);
      });
      this.el.timelineTrack.addEventListener('pointerup', () => {
        isScrubbing = false;
      });

      // Export butonu
      this.el.btnExportVideo.addEventListener('click', () => {
        if (this.isRecordingMode) {
          this.cancelRecording();
        } else {
          this.startRecordingExport();
        }
      });

      // Klavye kısayolları
      document.addEventListener('keydown', (ev) => {
        const tag = ev.target && ev.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
        if (ev.code === 'Space') {
          ev.preventDefault();
          if (!this.isRecordingMode) this.togglePlayPause();
        } else if (ev.key === 'r' || ev.key === 'R') {
          if (!this.isRecordingMode) this.restartAndPlay(true);
        }
      });
    }

    async _handleBgmUpload(file) {
      try {
        const info = await this.audio.loadBgmFile(file);
        this.el.bgmFileLabel.textContent = info.name;
        this.el.bgmFileMeta.textContent = 'Yüklendi · Oynatma ve kayda senkronize edilecek';
        this.el.bgmDurationText.textContent = `Süre: ${formatMMSS(info.duration * 1000)}`;
        this.el.bgmActiveRow.hidden = false;
        if (this.isPlaying) {
          this.audio.startBgm(this.playheadMs / 1000);
        }
        this._showToast(`Fon müziği hazır: ${info.name}`);
      } catch (err) {
        this._showToast('Ses dosyası çözümlenemedi. Geçerli MP3/WAV seçin.', true);
        console.error(err);
      }
    }

    setTheme(themeId) {
      if (!ChatStudio.THEMES[themeId]) return;
      this.themeId = themeId;
      const isWA = themeId === 'whatsapp';
      this.el.topThemeWA.classList.toggle('is-active', isWA);
      this.el.topThemeIM.classList.toggle('is-active', !isWA);
      this.el.cardThemeWA.classList.toggle('is-active', isWA);
      this.el.cardThemeIM.classList.toggle('is-active', !isWA);
      this.snapScrollOnce = true;
    }

    _writeJsonEditor(storyObj) {
      this.el.jsonEditor.value = JSON.stringify(storyObj, null, 2);
      this._validateEditorSilent();
    }

    _validateEditorSilent() {
      try {
        const parsed = JSON.parse(this.el.jsonEditor.value);
        const validated = validateStoryObject(parsed);
        const estSec = Math.round(this._estimateDurationFor(validated) / 1000);
        this.el.jsonLineInfo.textContent = `${validated.messages.length} mesaj · ~${estSec} sn`;
        this.el.jsonValidBadge.textContent = 'Geçerli JSON';
        this.el.jsonValidBadge.classList.remove('is-invalid');
        this.el.jsonEditorWrap.classList.remove('has-error');
        this.el.jsonError.hidden = true;
      } catch (err) {
        this.el.jsonValidBadge.textContent = 'Hatalı JSON';
        this.el.jsonValidBadge.classList.add('is-invalid');
        this.el.jsonEditorWrap.classList.add('has-error');
        this._showJsonError(err.message);
      }
    }

    _showJsonError(msg) {
      this.el.jsonError.textContent = `Hata: ${msg}`;
      this.el.jsonError.hidden = false;
    }

    _clearJsonError() {
      this.el.jsonError.hidden = true;
      this.el.jsonEditorWrap.classList.remove('has-error');
    }

    _syncControlsFromStory() {
      this.el.inputContactName.value = this.story.contact.name;
      this.el.inputContactInitials.value =
        this.story.contact.initials || this.story.contact.name.slice(0, 2).toUpperCase();
      this.el.inputContactSubtitle.value = this.story.contact.subtitle;
      this.el.inputAvatarColor.value = this.story.contact.avatarColor;
      this.el.avatarColorHex.textContent = this.story.contact.avatarColor.toLowerCase();

      this.el.inputStatusTime.value = this.story.statusBar.time;
      this.el.selectNetwork.value = this.story.statusBar.network;
      this.el.rangeBattery.value = this.story.statusBar.battery;
      this.el.valBattery.textContent = `${this.story.statusBar.battery}%`;
      this.el.rangeSignal.value = this.story.statusBar.signal;
      this.el.valSignal.textContent = `${this.story.statusBar.signal} / 4`;
      this.el.inputDatePill.value = this.options.datePill || this.story.datePill || 'BUGÜN';
    }

    _estimateDurationFor(storyObj) {
      let cursor = 350;
      for (const m of storyObj.messages) {
        const defaultDelay = m.from === 'in' ? 760 : 780;
        const delayMs = (m.delay ?? defaultDelay) * this.options.delayScale;
        cursor += delayMs;
        if (m.from === 'in') {
          const baseTyping = m.typingDuration ?? clamp(680 + m.text.length * 30, 820, 2900);
          cursor += baseTyping / this.options.typingSpeed;
        }
      }
      return cursor + OUTRO_HOLD_MS;
    }

    _rebuildTimeline() {
      const items = [];
      let cursor = 350;

      for (let i = 0; i < this.story.messages.length; i++) {
        const m = this.story.messages[i];
        const defaultDelay = m.from === 'in' ? 760 : 780;
        const delayMs = (m.delay ?? defaultDelay) * this.options.delayScale;
        cursor += delayMs;

        let typingStartMs = null;
        let typingDurationMs = 0;

        if (m.from === 'in') {
          const baseTyping = m.typingDuration ?? clamp(680 + m.text.length * 30, 820, 2900);
          typingDurationMs = Math.round(baseTyping / this.options.typingSpeed);
          typingStartMs = cursor;
          cursor += typingDurationMs;
        }

        items.push({
          index: i,
          msg: m,
          typingStartMs,
          typingDurationMs,
          appearMs: cursor
        });
      }

      this.timeline = items;
      this.totalDurationMs = cursor + OUTRO_HOLD_MS;
      this.el.timecodeDisplay.textContent = `${formatMMSS(this.playheadMs)} / ${formatMMSS(this.totalDurationMs)}`;
      this.el.jsonLineInfo.textContent = `${this.story.messages.length} mesaj · ~${Math.round(this.totalDurationMs / 1000)} sn`;
    }

    _rebuildTimelinePreserveRatio() {
      const ratio = this.totalDurationMs > 0 ? this.playheadMs / this.totalDurationMs : 0;
      this._rebuildTimeline();
      this._renderTimelineMarkers();
      this.seekTo(ratio * this.totalDurationMs, true);
    }

    _renderSceneList() {
      this.el.sceneCountMeta.textContent = `${this.story.messages.length} mesaj`;
      this.el.sceneList.innerHTML = '';

      this.timeline.forEach((entry) => {
        const m = entry.msg;
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'scene-item';
        btn.dataset.index = String(entry.index);

        const effects = m._effects || [];
        const fxBadges = effects.map((f) => `<span class="fx-pill">${f}</span>`).join('');
        btn.innerHTML = `
          <span class="scene-idx">${String(entry.index + 1).padStart(2, '0')}</span>
          <span class="scene-dir ${m.from === 'out' ? 'is-out' : 'is-in'}">${m.from === 'out' ? 'BEN' : 'KARŞI'}</span>
          <span class="scene-body">
            <span class="scene-text"></span>
            <span class="scene-tags">
              <span>${formatMMSS(entry.appearMs)}</span>
              ${fxBadges}
            </span>
          </span>
        `;
        btn.querySelector('.scene-text').textContent = m.text;

        btn.addEventListener('click', () => {
          if (this.isRecordingMode) return;
          this.seekTo(entry.appearMs + 20, false);
          if (m._effects && m._effects.length > 0) {
            this.audio.playTwist(m._effects);
          }
        });

        this.el.sceneList.appendChild(btn);
      });
    }

    _renderTimelineMarkers() {
      this.el.timelineMarkers.innerHTML = '';
      if (this.totalDurationMs <= 0) return;

      this.timeline.forEach((entry) => {
        const pct = (entry.appearMs / this.totalDurationMs) * 100;
        const mk = document.createElement('div');
        const isTwist = entry.msg._effects && entry.msg._effects.length > 0;
        mk.className = `tl-marker${isTwist ? ' is-twist' : ''}`;
        mk.style.left = `${clamp(pct, 0, 100)}%`;
        this.el.timelineMarkers.appendChild(mk);
      });
    }

    _showInitialPreviewSnapshot() {
      const previewCount = Math.min(4, this.timeline.length);
      if (previewCount === 0) return;
      const nowMs = performance.now();
      this.isPlaying = false;
      this.isInitialPreview = true;
      this.playheadMs = 0;
      this.visibleMessages = [];
      for (let i = 0; i < previewCount; i++) {
        const clone = Object.assign({}, this.timeline[i].msg, {
          _appearPerfMs: nowMs - 2000
        });
        this.visibleMessages.push(clone);
      }
      this.lastTriggeredIndex = -1;
      this.activeTypingIndex = -1;
      this.snapScrollOnce = true;
      this._updateTransportUI();
      this._updateStatusChip('Hazır', '');
    }

    restartAndPlay(autoPlay = true) {
      this.audio.ensureContext();
      this.isInitialPreview = false;
      this.playheadMs = 0;
      this.lastTriggeredIndex = -1;
      this.activeTypingIndex = -1;
      this.visibleMessages = [];
      this.renderer.resetScroll();
      this.snapScrollOnce = true;
      this.fadeStartedForExport = false;
      this.lastTickPerfMs = performance.now();
      this.isPlaying = Boolean(autoPlay);

      if (this.isPlaying) {
        this.audio.restoreMixLevels();
        this.audio.startBgm(0);
        if (this.audio.droneEnabled) this.audio.startDrone();
        this._updateStatusChip('Oynatılıyor', 'is-playing');
      } else {
        this.audio.stopBgm();
        this._updateStatusChip('Hazır', '');
      }
      this._updateTransportUI();
    }

    togglePlayPause() {
      this.audio.ensureContext();
      if (this.isInitialPreview || this.playheadMs >= this.totalDurationMs - 20) {
        this.restartAndPlay(true);
        return;
      }
      this.isPlaying = !this.isPlaying;
      this.lastTickPerfMs = performance.now();
      if (this.isPlaying) {
        this.audio.restoreMixLevels();
        this.audio.startBgm(this.playheadMs / 1000);
        this._updateStatusChip('Oynatılıyor', 'is-playing');
      } else {
        this.audio.stopBgm();
        this._updateStatusChip('Duraklatıldı', '');
      }
      this._updateTransportUI();
    }

    seekTo(targetMs, quiet = true) {
      const clamped = clamp(targetMs, 0, this.totalDurationMs);
      const nowMs = performance.now();
      this.isInitialPreview = false;
      this.playheadMs = clamped;
      this.visibleMessages = [];
      this.lastTriggeredIndex = -1;
      this.activeTypingIndex = -1;

      for (const entry of this.timeline) {
        if (entry.appearMs <= clamped) {
          const ageMs = clamped - entry.appearMs;
          const m = Object.assign({}, entry.msg, {
            _appearPerfMs: nowMs - ageMs
          });
          this.visibleMessages.push(m);
          this.lastTriggeredIndex = entry.index;
        } else if (entry.typingStartMs !== null && entry.typingStartMs <= clamped) {
          this.activeTypingIndex = entry.index;
          this.typingStartPerfMs = nowMs - (clamped - entry.typingStartMs);
        }
      }

      this.snapScrollOnce = true;
      if (this.isPlaying && !quiet) {
        this.audio.startBgm(clamped / 1000);
      }
      this._updateTransportUI();
    }

    startRecordingExport() {
      if (!this.recorder.isSupported()) {
        this._showToast('Tarayıcınız MediaRecorder video kaydını desteklemiyor.', true);
        return;
      }

      // Kullanıcı JSON'ı düzenlemiş ama "Güncelle" dememişse otomatik uygula
      try {
        const parsed = JSON.parse(this.el.jsonEditor.value);
        this.story = validateStoryObject(parsed);
        this.options.datePill = this.story.datePill;
        this._clearJsonError();
        this._syncControlsFromStory();
        this._rebuildTimeline();
        this._renderSceneList();
        this._renderTimelineMarkers();
      } catch (err) {
        this._showJsonError(err.message);
        this._showToast('Kayıttan önce JSON hatasını düzeltin.', true);
        return;
      }

      this.audio.ensureContext();
      this.audio.restoreMixLevels();

      // Başlangıç karesini çiz ki frame 0 siyah olmasın
      this.restartAndPlay(true);
      this._renderCurrentFrame(performance.now(), 0.016);

      try {
        this.recorder.start(this.story.title, {
          onComplete: (res) => {
            this.isRecordingMode = false;
            this.isPlaying = false;
            this.audio.stopBgm();
            this.audio.restoreMixLevels();
            this._updateExportUI(false);
            this._updateTransportUI();
            this._updateStatusChip('Hazır', '');

            if (res && res.canceled) {
              this._showToast('Video kaydı iptal edildi.');
            } else if (res && res.filename) {
              const mb = (res.sizeBytes / (1024 * 1024)).toFixed(1);
              this._showToast(`İndirildi: ${res.filename} (${mb} MB)`);
            }
          },
          onError: (err) => {
            this.isRecordingMode = false;
            this.isPlaying = false;
            this.audio.stopBgm();
            this.audio.restoreMixLevels();
            this._updateExportUI(false);
            this._updateTransportUI();
            this._updateStatusChip('Hata', '');
            this._showToast(`Kayıt hatası: ${err.message}`, true);
          }
        });

        this.isRecordingMode = true;
        this._updateExportUI(true);
        this._updateStatusChip('Kaydediliyor', 'is-recording');
        this._showToast('1080×1920 @ 60 FPS kayıt başladı. Hikaye bitince otomatik indirilecek.');
      } catch (err) {
        this.isRecordingMode = false;
        this._showToast(err.message, true);
      }
    }

    cancelRecording() {
      if (!this.isRecordingMode) return;
      this.recorder.stop(true);
    }

    _updateExportUI(recording) {
      this.el.btnExportVideo.classList.toggle('is-recording', recording);
      this.el.exportBtnLabel.textContent = recording
        ? 'Kaydı Durdur / İptal Et'
        : '1080×1920 Video Kaydet (60 FPS)';
      this.el.recordingProgress.hidden = !recording;
      if (recording) {
        this.el.recProgressFill.style.width = '0%';
        this.el.recPhaseText.textContent = 'Kaydediliyor…';
      }
    }

    _updateExportSupportText() {
      this.el.exportSupportLabel.textContent = this.recorder.getCodecLabel();
    }

    _updateStatusChip(text, modeClass) {
      this.el.statusText.textContent = text;
      this.el.statusChip.classList.remove('is-playing', 'is-recording');
      if (modeClass) this.el.statusChip.classList.add(modeClass);
    }

    _updateTransportUI() {
      this.el.playIcon.toggleAttribute('hidden', this.isPlaying);
      this.el.pauseIcon.toggleAttribute('hidden', !this.isPlaying);

      const pct = this.totalDurationMs > 0
        ? clamp((this.playheadMs / this.totalDurationMs) * 100, 0, 100)
        : 0;
      this.el.timelineFill.style.width = `${pct}%`;
      this.el.timelineThumb.style.left = `${pct}%`;
      this.el.timelineTrack.setAttribute('aria-valuenow', String(Math.round(pct)));
      this.el.timecodeDisplay.textContent = `${formatMMSS(this.playheadMs)} / ${formatMMSS(this.totalDurationMs)}`;

      if (this.isRecordingMode) {
        this.el.recProgressFill.style.width = `${pct}%`;
        this.el.recTimerText.textContent = `${formatMMSS(this.playheadMs)} / ${formatMMSS(this.totalDurationMs)}`;
      }

      // Aktif sahne vurgusu
      const activeIdx = this.lastTriggeredIndex;
      const items = this.el.sceneList.querySelectorAll('.scene-item');
      items.forEach((node) => {
        node.classList.toggle('is-active', Number(node.dataset.index) === activeIdx);
      });
    }

    _startLoop() {
      this.lastTickPerfMs = performance.now();
      let fpsSamples = 0;
      let fpsLastCheck = performance.now();

      const step = (nowMs) => {
        const dtMs = clamp(nowMs - this.lastTickPerfMs, 0, 120);
        this.lastTickPerfMs = nowMs;
        const dtSec = dtMs / 1000;

        if (this.isPlaying) {
          this.playheadMs += dtMs;
          this._advanceTimelineEvents(nowMs);

          // Export son 0.9 sn yumuşak ses kısma
          if (
            this.isRecordingMode &&
            !this.fadeStartedForExport &&
            this.totalDurationMs - this.playheadMs <= 950
          ) {
            this.fadeStartedForExport = true;
            this.audio.fadeBgmForExportEnd(0.9);
            this.el.recPhaseText.textContent = 'Tamamlanıyor…';
          }

          if (this.playheadMs >= this.totalDurationMs) {
            this.playheadMs = this.totalDurationMs;
            this.isPlaying = false;
            this.audio.stopBgm();

            if (this.isRecordingMode) {
              this._renderCurrentFrame(nowMs, dtSec);
              this._updateTransportUI();
              this.recorder.stop(false);
            } else {
              this._updateStatusChip('Tamamlandı', '');
            }
          }
          this._updateTransportUI();
        }

        this._renderCurrentFrame(nowMs, dtSec);

        // FPS ölçer
        fpsSamples++;
        if (nowMs - fpsLastCheck >= 900) {
          const fps = Math.round((fpsSamples * 1000) / (nowMs - fpsLastCheck));
          this.el.fpsReadout.textContent = `${fps} fps canlı`;
          fpsSamples = 0;
          fpsLastCheck = nowMs;
        }

        this._rafId = requestAnimationFrame(step);
      };

      this._rafId = requestAnimationFrame(step);
    }

    _advanceTimelineEvents(nowMs) {
      let nextTyping = -1;

      for (const entry of this.timeline) {
        if (entry.index > this.lastTriggeredIndex && entry.appearMs <= this.playheadMs) {
          const msgObj = Object.assign({}, entry.msg, {
            _appearPerfMs: nowMs
          });
          this.visibleMessages.push(msgObj);
          this.lastTriggeredIndex = entry.index;

          // Sesleri tetikle
          if (entry.msg.from === 'in') {
            this.audio.playIncoming(this.themeId);
          } else {
            this.audio.playOutgoing();
          }

          if (entry.msg._effects && entry.msg._effects.length > 0) {
            this.audio.playTwist(entry.msg._effects);
          }
        } else if (
          entry.index > this.lastTriggeredIndex &&
          entry.typingStartMs !== null &&
          entry.typingStartMs <= this.playheadMs &&
          entry.appearMs > this.playheadMs
        ) {
          nextTyping = entry.index;
        }
      }

      if (nextTyping !== -1 && nextTyping !== this.activeTypingIndex) {
        this.typingStartPerfMs = nowMs;
      }
      this.activeTypingIndex = nextTyping;
    }

    _renderCurrentFrame(nowMs, dtSec) {
      const snap = this.snapScrollOnce;
      this.snapScrollOnce = false;
      this.renderer.render(
        {
          themeId: this.themeId,
          story: this.story,
          options: this.options,
          visibleMessages: this.visibleMessages,
          isTyping: this.activeTypingIndex !== -1,
          typingStartPerfMs: this.typingStartPerfMs,
          snapScroll: snap
        },
        nowMs,
        dtSec
      );
    }

    _showToast(message, isError = false) {
      clearTimeout(this._toastTimer);
      this.el.toast.textContent = message;
      this.el.toast.classList.toggle('is-error', Boolean(isError));
      this.el.toast.hidden = false;
      this._toastTimer = setTimeout(() => {
        this.el.toast.hidden = true;
      }, 3400);
    }
  }

  document.addEventListener('DOMContentLoaded', () => {
    ChatStudio.app = new StudioApp();
  });
})(window);
