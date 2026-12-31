(function (global) {
  'use strict';

  const ChatStudio = (global.ChatStudio = global.ChatStudio || {});

  const WIDTH = 1080;
  const HEIGHT = 1920;

  function clamp(val, min, max) {
    return val < min ? min : val > max ? max : val;
  }

  function lerp(a, b, t) {
    return a + (b - a) * t;
  }

  function easeOutCubic(t) {
    const p = clamp(t, 0, 1);
    return 1 - Math.pow(1 - p, 3);
  }

  // Akıcı, hafif yaylı (overshoot minimal) spring-easing
  function springEase(t) {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    const decay = Math.exp(-8.2 * t);
    return 1 - decay * Math.cos(7.8 * t);
  }

  function graphemeSplit(text) {
    if (typeof Intl !== 'undefined' && Intl.Segmenter) {
      const seg = new Intl.Segmenter('tr', { granularity: 'grapheme' });
      return Array.from(seg.segment(text), (s) => s.segment);
    }
    return Array.from(text);
  }

  function normalizeEffects(effect) {
    if (!effect) return [];
    const list = Array.isArray(effect)
      ? effect
      : String(effect).split(/[,\s|]+/);
    return list
      .map((s) => String(s).trim().toLowerCase())
      .filter((s) => s === 'shake' || s === 'glitch' || s === 'red_vignette');
  }

  function roundedRectPath(ctx, x, y, w, h, r) {
    const rad = Math.min(r, w / 2, h / 2);
    ctx.beginPath();
    ctx.moveTo(x + rad, y);
    ctx.arcTo(x + w, y, x + w, y + h, rad);
    ctx.arcTo(x + w, y + h, x, y + h, rad);
    ctx.arcTo(x, y + h, x, y, rad);
    ctx.arcTo(x, y, x + w, y, rad);
    ctx.closePath();
  }

  function drawWhatsAppBubblePath(ctx, x, y, w, h, r, isOut, hasTail) {
    const rad = Math.min(r, w / 2, h / 2);
    const tail = hasTail ? 16 : 0;
    ctx.beginPath();
    if (!isOut && hasTail) {
      ctx.moveTo(x - tail, y);
      ctx.lineTo(x + w - rad, y);
      ctx.arcTo(x + w, y, x + w, y + h, rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.lineTo(x, y + 22);
      ctx.quadraticCurveTo(x - 2, y + 8, x - tail, y + 2);
      ctx.quadraticCurveTo(x - tail - 2, y, x - tail, y);
    } else if (isOut && hasTail) {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w + tail, y);
      ctx.quadraticCurveTo(x + w + tail + 2, y, x + w + tail, y + 2);
      ctx.quadraticCurveTo(x + w + 2, y + 8, x + w, y + 22);
      ctx.lineTo(x + w, y + h - rad);
      ctx.arcTo(x + w, y + h, x, y + h, rad);
      ctx.arcTo(x, y + h, x, y, rad);
      ctx.arcTo(x, y, x + w, y, rad);
    } else {
      roundedRectPath(ctx, x, y, w, h, rad);
      return;
    }
    ctx.closePath();
  }

  function drawIMessageBubblePath(ctx, x, y, w, h, r, isOut, hasTail) {
    const rad = Math.min(r, w / 2, h / 2);
    if (!hasTail) {
      roundedRectPath(ctx, x, y, w, h, rad);
      return;
    }
    ctx.beginPath();
    if (isOut) {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.arcTo(x + w, y, x + w, y + rad, rad);
      ctx.lineTo(x + w, y + h - 28);
      ctx.quadraticCurveTo(x + w, y + h - 6, x + w + 15, y + h + 2);
      ctx.quadraticCurveTo(x + w - 4, y + h + 5, x + w - 22, y + h - 5);
      ctx.quadraticCurveTo(x + w - 28, y + h, x + w - 40, y + h);
      ctx.lineTo(x + rad, y + h);
      ctx.arcTo(x, y + h, x, y + h - rad, rad);
      ctx.lineTo(x, y + rad);
      ctx.arcTo(x, y, x + rad, y, rad);
    } else {
      ctx.moveTo(x + rad, y);
      ctx.lineTo(x + w - rad, y);
      ctx.arcTo(x + w, y, x + w, y + rad, rad);
      ctx.lineTo(x + w, y + h - rad);
      ctx.arcTo(x + w, y + h, x + w - rad, y + h, rad);
      ctx.lineTo(x + 40, y + h);
      ctx.quadraticCurveTo(x + 28, y + h, x + 22, y + h - 5);
      ctx.quadraticCurveTo(x + 4, y + h + 5, x - 15, y + h + 2);
      ctx.quadraticCurveTo(x, y + h - 6, x, y + h - 28);
      ctx.lineTo(x, y + rad);
      ctx.arcTo(x, y, x + rad, y, rad);
    }
    ctx.closePath();
  }

  class CanvasRenderer {
    constructor(canvas) {
      this.canvas = canvas;
      // Gerçek çözünürlük kesinlikle 1080×1920
      this.canvas.width = WIDTH;
      this.canvas.height = HEIGHT;
      this.ctx = canvas.getContext('2d', { alpha: false });

      this.width = WIDTH;
      this.height = HEIGHT;

      // Offscreen önbellekler
      this.doodleCanvas = this._buildWhatsAppDoodleCanvas();
      this.grainCanvas = this._buildGrainTileCanvas();
      this.grainPattern = this.ctx.createPattern(this.grainCanvas, 'repeat');
      this.darkVignetteCanvas = this._buildRadialVignetteCanvas([
        [0, 'rgba(0,0,0,0)'],
        [0.65, 'rgba(0,0,0,0.20)'],
        [1, 'rgba(0,0,0,0.84)']
      ], WIDTH * 0.28, HEIGHT * 0.62);
      this.redVignetteCanvas = this._buildRadialVignetteCanvas([
        [0, 'rgba(180,0,24,0)'],
        [0.55, 'rgba(185,10,32,0.22)'],
        [1, 'rgba(220,12,38,0.88)']
      ], WIDTH * 0.16, HEIGHT * 0.62);

      this.sceneBuffer = document.createElement('canvas');
      this.sceneBuffer.width = WIDTH;
      this.sceneBuffer.height = HEIGHT;
      this.sceneCtx = this.sceneBuffer.getContext('2d', { alpha: false });

      // RGB glitch ara buffer'ları
      this.tintRedCanvas = document.createElement('canvas');
      this.tintRedCanvas.width = WIDTH;
      this.tintRedCanvas.height = HEIGHT;
      this.tintRedCtx = this.tintRedCanvas.getContext('2d');

      this.tintCyanCanvas = document.createElement('canvas');
      this.tintCyanCanvas.width = WIDTH;
      this.tintCyanCanvas.height = HEIGHT;
      this.tintCyanCtx = this.tintCyanCanvas.getContext('2d');

      // Dinamik kaydırma durumu
      this.currentScrollY = 0;
      this.lastRenderTime = 0;
      this.frameCounter = 0;
      this.manualFx = []; // Önizleme butonlarıyla tetiklenen efektler
    }

    _buildWhatsAppDoodleCanvas() {
      const c = document.createElement('canvas');
      c.width = WIDTH;
      c.height = HEIGHT;
      const g = c.getContext('2d');

      g.fillStyle = '#0b141a';
      g.fillRect(0, 0, WIDTH, HEIGHT);

      g.strokeStyle = 'rgba(233, 237, 239, 0.044)';
      g.fillStyle = 'rgba(233, 237, 239, 0.025)';
      g.lineWidth = 2.4;
      g.lineCap = 'round';
      g.lineJoin = 'round';

      // Deterministik doodle ızgarası
      const cols = 7;
      const rows = 12;
      const cellW = WIDTH / cols;
      const cellH = HEIGHT / rows;
      let seed = 4217;
      const rand = () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };

      for (let r = 0; r < rows; r++) {
        for (let col = 0; col < cols; col++) {
          const cx = col * cellW + cellW * (0.28 + rand() * 0.44);
          const cy = r * cellH + cellH * (0.28 + rand() * 0.44);
          const rot = (rand() - 0.5) * 0.85;
          const shape = Math.floor(rand() * 8);

          g.save();
          g.translate(cx, cy);
          g.rotate(rot);
          g.scale(0.85 + rand() * 0.45, 0.85 + rand() * 0.45);

          if (shape === 0) {
            // Sohbet balonu
            roundedRectPath(g, -22, -16, 44, 28, 10);
            g.stroke();
            g.beginPath();
            g.moveTo(-10, 12);
            g.lineTo(-16, 22);
            g.lineTo(-2, 12);
            g.stroke();
          } else if (shape === 1) {
            // Hilal
            g.beginPath();
            g.arc(0, 0, 18, 0.5, Math.PI * 1.85);
            g.quadraticCurveTo(-4, 0, 15, 9);
            g.stroke();
          } else if (shape === 2) {
            // Saat
            g.beginPath();
            g.arc(0, 0, 18, 0, Math.PI * 2);
            g.stroke();
            g.beginPath();
            g.moveTo(0, -10);
            g.lineTo(0, 0);
            g.lineTo(8, 5);
            g.stroke();
          } else if (shape === 3) {
            // Yıldız / parıltı
            g.beginPath();
            g.moveTo(0, -18);
            g.lineTo(5, -5);
            g.lineTo(18, 0);
            g.lineTo(5, 5);
            g.lineTo(0, 18);
            g.lineTo(-5, 5);
            g.lineTo(-18, 0);
            g.lineTo(-5, -5);
            g.closePath();
            g.stroke();
          } else if (shape === 4) {
            // Kamera
            roundedRectPath(g, -20, -13, 40, 26, 6);
            g.stroke();
            g.beginPath();
            g.arc(0, 0, 8, 0, Math.PI * 2);
            g.stroke();
          } else if (shape === 5) {
            // Mikrofon
            roundedRectPath(g, -8, -20, 16, 26, 8);
            g.stroke();
            g.beginPath();
            g.arc(0, 2, 14, 0, Math.PI);
            g.moveTo(0, 16);
            g.lineTo(0, 22);
            g.stroke();
          } else if (shape === 6) {
            // Konum pini
            g.beginPath();
            g.arc(0, -5, 11, Math.PI, 0);
            g.bezierCurveTo(11, 8, 0, 20, 0, 20);
            g.bezierCurveTo(0, 20, -11, 8, -11, -5);
            g.stroke();
            g.beginPath();
            g.arc(0, -5, 4, 0, Math.PI * 2);
            g.stroke();
          } else {
            // Kilit
            roundedRectPath(g, -15, -4, 30, 22, 5);
            g.stroke();
            g.beginPath();
            g.arc(0, -4, 9, Math.PI, 0);
            g.stroke();
          }

          g.restore();
        }
      }

      // Çok hafif üstten alta derinlik gradyanı
      const shade = g.createLinearGradient(0, 0, 0, HEIGHT);
      shade.addColorStop(0, 'rgba(6, 12, 16, 0.25)');
      shade.addColorStop(0.5, 'rgba(6, 12, 16, 0.04)');
      shade.addColorStop(1, 'rgba(4, 8, 12, 0.34)');
      g.fillStyle = shade;
      g.fillRect(0, 0, WIDTH, HEIGHT);

      return c;
    }

    _buildGrainTileCanvas() {
      const size = 256;
      const c = document.createElement('canvas');
      c.width = size;
      c.height = size;
      const g = c.getContext('2d');
      const img = g.createImageData(size, size);
      const data = img.data;
      for (let i = 0; i < data.length; i += 4) {
        const v = Math.floor(Math.random() * 255);
        data[i] = v;
        data[i + 1] = v;
        data[i + 2] = v;
        data[i + 3] = 255;
      }
      g.putImageData(img, 0, 0);
      return c;
    }

    _buildRadialVignetteCanvas(stops, innerR, outerR) {
      const c = document.createElement('canvas');
      c.width = WIDTH;
      c.height = HEIGHT;
      const g = c.getContext('2d');
      const grad = g.createRadialGradient(
        WIDTH / 2,
        HEIGHT / 2,
        innerR,
        WIDTH / 2,
        HEIGHT / 2,
        outerR
      );
      for (const [offset, color] of stops) {
        grad.addColorStop(offset, color);
      }
      g.fillStyle = grad;
      g.fillRect(0, 0, WIDTH, HEIGHT);
      return c;
    }

    triggerManualEffect(effectType, nowMs) {
      this.manualFx.push({
        type: effectType,
        startMs: nowMs,
        durationMs: effectType === 'red_vignette' ? 2800 : effectType === 'glitch' ? 880 : 760
      });
    }

    resetScroll() {
      this.currentScrollY = 0;
    }

    /**
     * Kusursuz Türkçe karakter ve emoji destekli word-wrap
     */
    wrapText(ctx, text, maxWidth) {
      const rawParagraphs = String(text || '').replace(/\r\n/g, '\n').split('\n');
      const lines = [];

      for (const para of rawParagraphs) {
        if (para === '') {
          lines.push('');
          continue;
        }
        const words = para.split(/(\s+)/);
        let current = '';

        for (const token of words) {
          if (token === '') continue;
          const candidate = current + token;

          if (ctx.measureText(candidate).width <= maxWidth) {
            current = candidate;
            continue;
          }

          // Satır başındaki gereksiz boşluğu atla
          if (token.trim() === '') {
            if (current.trim().length > 0) {
              lines.push(current.trimEnd());
            }
            current = '';
            continue;
          }

          // Mevcut satır doluysa önce onu kapat
          if (current.trim().length > 0) {
            lines.push(current.trimEnd());
            current = '';
          }

          // Tek kelime maxWidth'ten uzunsa grafem bazlı böl (İ, Ş, Ğ, Ü, Ö, Ç & emoji güvenli)
          if (ctx.measureText(token).width > maxWidth) {
            const chars = graphemeSplit(token);
            let piece = '';
            for (const ch of chars) {
              if (piece && ctx.measureText(piece + ch).width > maxWidth) {
                lines.push(piece);
                piece = ch;
              } else {
                piece += ch;
              }
            }
            current = piece;
          } else {
            current = token;
          }
        }

        if (current.length > 0) {
          lines.push(current.trimEnd());
        }
      }

      return lines.length > 0 ? lines : [''];
    }

    /**
     * Tüm görünür mesajları ve yazıyor... balonunu ölçer
     */
    _computeLayout(ctx, theme, messages, showTyping, options) {
      const scale = clamp((options.fontScale || 100) / 100, 0.85, 1.2);
      const isWA = theme.id === 'whatsapp';
      const fontSize = Math.round((isWA ? 34 : 36) * scale);
      const lineHeight = Math.round((isWA ? 46 : 47) * scale);
      const timeFontSize = Math.round(22 * scale);

      const sideMargin = isWA ? 44 : 42;
      const maxBubbleW = Math.round(WIDTH * theme.bubbleMaxWidthRatio);
      const padX = Math.round(theme.bubblePadX * scale);
      const padY = Math.round(theme.bubblePadY * scale);
      const maxTextW = maxBubbleW - padX * 2;

      const datePillHeight = 64;
      const datePillGap = 34;
      let y = 32 + datePillHeight + datePillGap;

      const items = [];
      ctx.font = `400 ${fontSize}px ${theme.fontFamily}`;

      for (let i = 0; i < messages.length; i++) {
        const m = messages[i];
        const prev = i > 0 ? messages[i - 1] : null;
        const next = i < messages.length - 1 ? messages[i + 1] : null;

        const isOut = m.from === 'out';
        const isFirstInGroup = !prev || prev.from !== m.from;
        const isLastInGroup = !next || next.from !== m.from;

        if (i > 0) {
          y += isFirstInGroup ? 28 : 10;
        }

        ctx.font = `400 ${fontSize}px ${theme.fontFamily}`;
        const lines = this.wrapText(ctx, m.text, maxTextW);

        let maxLineW = 0;
        for (const ln of lines) {
          const w = ctx.measureText(ln).width;
          if (w > maxLineW) maxLineW = w;
        }

        let extraLineForMeta = false;
        let metaW = 0;
        if (isWA) {
          ctx.font = `400 ${timeFontSize}px ${theme.fontFamily}`;
          const tWidth = ctx.measureText(m.time || options.statusTime || '03:14').width;
          metaW = tWidth + (isOut ? 44 : 18);
          ctx.font = `400 ${fontSize}px ${theme.fontFamily}`;
          const finalW = ctx.measureText(lines[lines.length - 1]).width;
          if (finalW + metaW + 18 <= maxTextW) {
            maxLineW = Math.max(maxLineW, finalW + metaW + 18);
          } else {
            extraLineForMeta = true;
            maxLineW = Math.max(maxLineW, metaW + 12);
          }
        }

        const bubbleW = clamp(Math.ceil(maxLineW + padX * 2), isWA ? 168 : 104, maxBubbleW);
        const textBlockH = lines.length * lineHeight + (extraLineForMeta ? Math.round(timeFontSize * 1.15) : 0);
        const bubbleH = Math.ceil(textBlockH + padY * 2 - 4);
        const bubbleX = isOut ? WIDTH - sideMargin - bubbleW : sideMargin;

        const hasTail = isWA ? isFirstInGroup : isLastInGroup && !(showTyping && next === null && !isOut);

        items.push({
          type: 'msg',
          msg: m,
          index: i,
          isOut,
          hasTail,
          lines,
          x: bubbleX,
          y,
          w: bubbleW,
          h: bubbleH,
          padX,
          padY,
          fontSize,
          lineHeight,
          timeFontSize,
          extraLineForMeta
        });

        y += bubbleH;

        // iMessage giden son mesaj altı "Okundu" etiketi
        if (!isWA && isOut && !next && !showTyping) {
          y += 34;
        }
      }

      if (showTyping) {
        const prev = messages.length > 0 ? messages[messages.length - 1] : null;
        y += prev ? (prev.from === 'in' ? 12 : 28) : 0;
        const tw = isWA ? 156 : 148;
        const th = isWA ? 78 : 80;
        items.push({
          type: 'typing',
          x: sideMargin,
          y,
          w: tw,
          h: th,
          isOut: false,
          hasTail: true
        });
        y += th;
      }

      return {
        items,
        totalHeight: y + 48,
        fontSize,
        lineHeight,
        timeFontSize,
        datePillHeight
      };
    }

    /**
     * Ana render fonksiyonu — her karede tam 1080×1920 çizer
     */
    render(state, nowMs, dtSec) {
      this.frameCounter++;
      const theme = ChatStudio.THEMES[state.themeId] || ChatStudio.THEMES.whatsapp;
      const isWA = theme.id === 'whatsapp';
      const options = state.options || {};
      const story = state.story || { messages: [], contact: {}, statusBar: {} };

      const headerBottom = isWA ? 228 : 274;
      const composerTop = isWA ? 1756 : 1752;
      const chatHeight = composerTop - headerBottom;

      // Aktif ters köşe efektlerini topla (timeline mesajları + manuel testler)
      let shakeAmp = 0;
      let glitchAmp = 0;
      let redVigAmp = 0;

      for (const m of state.visibleMessages) {
        const ageMs = nowMs - (m._appearPerfMs ?? nowMs);
        if (ageMs < 0) continue;
        const effects = m._effects || normalizeEffects(m.effect);
        for (const fx of effects) {
          if (fx === 'shake' && ageMs < 780) {
            const p = 1 - ageMs / 780;
            shakeAmp = Math.max(shakeAmp, Math.pow(p, 1.45));
          } else if (fx === 'glitch' && ageMs < 920) {
            const p = 1 - ageMs / 920;
            glitchAmp = Math.max(glitchAmp, Math.pow(p, 1.15));
          } else if (fx === 'red_vignette' && ageMs < 3600) {
            const env = ageMs < 180 ? ageMs / 180 : Math.pow(1 - (ageMs - 180) / 3420, 1.1);
            const pulse = 0.72 + 0.28 * Math.sin(ageMs * 0.011);
            redVigAmp = Math.max(redVigAmp, env * pulse);
          }
        }
      }

      // Manuel önizleme efektleri
      this.manualFx = this.manualFx.filter((fx) => nowMs - fx.startMs < fx.durationMs);
      for (const fx of this.manualFx) {
        const ageMs = nowMs - fx.startMs;
        if (fx.type === 'shake') {
          shakeAmp = Math.max(shakeAmp, Math.pow(1 - ageMs / fx.durationMs, 1.4));
        } else if (fx.type === 'glitch') {
          glitchAmp = Math.max(glitchAmp, Math.pow(1 - ageMs / fx.durationMs, 1.1));
        } else if (fx.type === 'red_vignette') {
          const env = ageMs < 140 ? ageMs / 140 : Math.pow(1 - (ageMs - 140) / (fx.durationMs - 140), 1.05);
          redVigAmp = Math.max(redVigAmp, env * (0.72 + 0.28 * Math.sin(ageMs * 0.012)));
        }
      }

      const targetCtx = glitchAmp > 0.01 ? this.sceneCtx : this.ctx;
      const ctx = targetCtx;

      ctx.save();
      ctx.fillStyle = theme.bgBase;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);

      // Shake kamera sarsıntısı (kenar boşluğu görünmemesi için küçük overscan zoom)
      if (shakeAmp > 0.005 || glitchAmp > 0.05) {
        const combined = Math.max(shakeAmp, glitchAmp * 0.45);
        const sx = (Math.sin(nowMs * 0.089) * 20 + Math.cos(nowMs * 0.143) * 14) * combined;
        const sy = (Math.cos(nowMs * 0.076) * 16 + Math.sin(nowMs * 0.121) * 10) * combined;
        const rot = Math.sin(nowMs * 0.064) * 0.013 * combined;
        const zoom = 1 + 0.036 * combined;

        ctx.translate(WIDTH / 2 + sx, HEIGHT / 2 + sy);
        ctx.rotate(rot);
        ctx.scale(zoom, zoom);
        ctx.translate(-WIDTH / 2, -HEIGHT / 2);
      }

      // 1. Arka Plan
      if (theme.useDoodle) {
        ctx.drawImage(this.doodleCanvas, 0, 0);
      } else {
        ctx.fillStyle = theme.bgBase;
        ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }

      // 2. Mesaj Layout ve Yumuşak Auto-Scroll
      const layout = this._computeLayout(ctx, theme, state.visibleMessages, state.isTyping, options);
      const targetScrollY = Math.max(0, layout.totalHeight - chatHeight);

      if (state.snapScroll) {
        this.currentScrollY = targetScrollY;
      } else {
        const safeDt = clamp(dtSec || 0.016, 0.001, 0.1);
        const damp = 1 - Math.exp(-9.5 * safeDt);
        this.currentScrollY = lerp(this.currentScrollY, targetScrollY, damp);
        if (Math.abs(targetScrollY - this.currentScrollY) < 0.35) {
          this.currentScrollY = targetScrollY;
        }
      }

      // 3. Sohbet Alanı (kırpılmış)
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, headerBottom, WIDTH, chatHeight);
      ctx.clip();

      const offsetY = headerBottom - this.currentScrollY;

      // Tarih etiketi
      this._drawDatePill(ctx, theme, options.datePill || story.datePill || 'BUGÜN', offsetY + 32, story.statusBar?.time || '03:14');

      // Mesaj balonları & yazıyor...
      for (let i = 0; i < layout.items.length; i++) {
        const item = layout.items[i];
        const drawY = item.y + offsetY;
        if (drawY + item.h < headerBottom - 120 || drawY > composerTop + 120) continue;

        if (item.type === 'typing') {
          const tAge = (nowMs - (state.typingStartPerfMs || nowMs)) / 1000;
          const enter = easeOutCubic(clamp(tAge / 0.24, 0, 1));
          this._drawTypingBubble(ctx, theme, item.x, drawY, item.w, item.h, nowMs, enter);
        } else {
          const msgAgeSec = state.snapScroll ? 10 : Math.max(0, (nowMs - (item.msg._appearPerfMs ?? nowMs)) / 1000);
          const prog = msgAgeSec < 0.55 ? springEase(msgAgeSec / 0.42) : 1;
          const alpha = msgAgeSec < 0.25 ? easeOutCubic(msgAgeSec / 0.16) : 1;
          const isLatestOut = !isWA && item.isOut && i === layout.items.length - 1 && !state.isTyping;
          this._drawMessageBubble(ctx, theme, item, drawY, prog, alpha, options, story, isLatestOut);
        }
      }

      // iMessage üst/alt yumuşak kararma geçişi
      if (!isWA) {
        const topFade = ctx.createLinearGradient(0, headerBottom, 0, headerBottom + 44);
        topFade.addColorStop(0, 'rgba(0,0,0,0.68)');
        topFade.addColorStop(1, 'rgba(0,0,0,0)');
        ctx.fillStyle = topFade;
        ctx.fillRect(0, headerBottom, WIDTH, 44);

        const botFade = ctx.createLinearGradient(0, composerTop - 40, 0, composerTop);
        botFade.addColorStop(0, 'rgba(0,0,0,0)');
        botFade.addColorStop(1, 'rgba(0,0,0,0.8)');
        ctx.fillStyle = botFade;
        ctx.fillRect(0, composerTop - 40, WIDTH, 40);
      }

      ctx.restore();

      // 4. Telefon Üst Bar & Kişi Başlığı
      this._drawStatusBar(ctx, theme, story.statusBar || {}, options);
      this._drawContactHeader(ctx, theme, story.contact || {}, options, state.isTyping);

      // 5. Alt Yazma Çubuğu
      this._drawComposerBar(ctx, theme);

      ctx.restore();

      // 6. RGB Glitch Post-Process
      if (glitchAmp > 0.01) {
        this._applyGlitchEffect(this.ctx, this.sceneBuffer, glitchAmp, nowMs);
      }

      // 7. Shake anlık mikro beyaz flaş
      if (shakeAmp > 0.72) {
        const flashAlpha = (shakeAmp - 0.72) * 0.34;
        this.ctx.fillStyle = `rgba(255, 255, 255, ${flashAlpha.toFixed(3)})`;
        this.ctx.fillRect(0, 0, WIDTH, HEIGHT);
      }

      // 8. Global Sinematik Vinyet
      if (options.vignetteEnabled !== false) {
        const vStrength = clamp((options.vignetteIntensity ?? 38) / 100, 0, 1);
        if (vStrength > 0.01) {
          this._drawVignette(this.ctx, vStrength, 'rgba(0,0,0,');
        }
      }

      // 9. Kırmızı Gerilim Vinyeti ("red_vignette")
      if (redVigAmp > 0.01) {
        this._drawRedTensionVignette(this.ctx, redVigAmp);
      }

      // 10. Film Greni (En üst katman)
      if (options.grainEnabled !== false) {
        const gStrength = clamp((options.grainIntensity ?? 28) / 100, 0, 1);
        if (gStrength > 0.01) {
          this._drawFilmGrain(this.ctx, gStrength);
        }
      }
    }

    _drawDatePill(ctx, theme, label, y, timeText) {
      const isWA = theme.id === 'whatsapp';
      const text = isWA ? String(label || 'BUGÜN').toUpperCase() : `${label || 'Bugün'} ${timeText || ''}`.trim();
      ctx.save();
      ctx.font = `600 ${isWA ? 22 : 23}px ${theme.fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';

      const tw = ctx.measureText(text).width;
      const pw = tw + 46;
      const ph = 48;
      const px = WIDTH / 2 - pw / 2;

      if (isWA) {
        roundedRectPath(ctx, px, y, pw, ph, 16);
        ctx.fillStyle = theme.datePillBg;
        ctx.fill();
        ctx.strokeStyle = theme.datePillBorder;
        ctx.lineWidth = 1.5;
        ctx.stroke();
      }

      ctx.fillStyle = theme.datePillText;
      ctx.fillText(text, WIDTH / 2, y + ph / 2 + 1);
      ctx.restore();
    }

    _drawMessageBubble(ctx, theme, item, drawY, prog, alpha, options, story, isLatestOut) {
      const isWA = theme.id === 'whatsapp';
      const { x, y: _unused, w, h, isOut, hasTail, lines, padX, padY, fontSize, lineHeight, timeFontSize, msg } = item;
      void _unused;

      const translateY = (1 - prog) * 34;
      const scale = lerp(0.91, 1, prog);
      const anchorX = isOut ? x + w : x;
      const anchorY = isWA ? drawY : drawY + h;

      ctx.save();
      ctx.globalAlpha = clamp(alpha, 0, 1);
      ctx.translate(anchorX, anchorY + translateY);
      ctx.scale(scale, scale);
      ctx.translate(-anchorX, -anchorY);

      // Balon gölgesi
      ctx.save();
      if (isWA || isOut) {
        ctx.shadowColor = isOut ? theme.bubbleOutShadow : theme.bubbleInShadow;
        ctx.shadowBlur = isWA ? 12 : 16;
        ctx.shadowOffsetY = 4;
      }

      if (isWA) {
        drawWhatsAppBubblePath(ctx, x, drawY, w, h, theme.bubbleRadius, isOut, hasTail);
      } else {
        drawIMessageBubblePath(ctx, x, drawY, w, h, theme.bubbleRadius, isOut, hasTail);
      }

      if (isOut) {
        const grad = ctx.createLinearGradient(x, drawY, x, drawY + h);
        grad.addColorStop(0, theme.bubbleOutBg);
        grad.addColorStop(1, theme.bubbleOutBgBottom || theme.bubbleOutBg);
        ctx.fillStyle = grad;
      } else {
        ctx.fillStyle = theme.bubbleInBg;
      }
      ctx.fill();
      ctx.restore();

      // Balon metni
      ctx.fillStyle = isOut ? theme.bubbleOutText : theme.bubbleInText;
      ctx.font = `400 ${fontSize}px ${theme.fontFamily}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'top';

      const textStartX = x + padX;
      const textStartY = drawY + padY - 2;
      for (let i = 0; i < lines.length; i++) {
        ctx.fillText(lines[i], textStartX, textStartY + i * lineHeight);
      }

      // WhatsApp zaman damgası & mavi çift tik
      if (isWA) {
        const timeStr = msg.time || story.statusBar?.time || '03:14';
        ctx.font = `400 ${timeFontSize}px ${theme.fontFamily}`;
        ctx.fillStyle = isOut ? theme.bubbleOutMeta : theme.bubbleInMeta;
        ctx.textAlign = 'right';
        ctx.textBaseline = 'bottom';
        const metaRightX = isOut ? x + w - 58 : x + w - 20;
        const metaY = drawY + h - 13;
        ctx.fillText(timeStr, metaRightX, metaY);

        if (isOut) {
          this._drawDoubleCheck(ctx, x + w - 50, metaY - 19, theme.bubbleOutTickRead);
        }
      }

      // iMessage son giden mesaj altı "Okundu"
      if (isLatestOut) {
        ctx.font = `500 21px ${theme.fontFamily}`;
        ctx.fillStyle = '#8e8e93';
        ctx.textAlign = 'right';
        ctx.textBaseline = 'top';
        ctx.fillText(`Okundu ${msg.time || story.statusBar?.time || ''}`.trim(), x + w - 10, drawY + h + 8);
      }

      ctx.restore();
    }

    _drawDoubleCheck(ctx, x, y, color) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.1;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';

      // Sol tik
      ctx.beginPath();
      ctx.moveTo(x, y + 10);
      ctx.lineTo(x + 7, y + 17);
      ctx.lineTo(x + 19, y + 3);
      ctx.stroke();

      // Sağ tik
      ctx.beginPath();
      ctx.moveTo(x + 10, y + 14);
      ctx.lineTo(x + 14, y + 17);
      ctx.lineTo(x + 27, y + 3);
      ctx.stroke();
      ctx.restore();
    }

    _drawTypingBubble(ctx, theme, x, y, w, h, nowMs, enter) {
      const isWA = theme.id === 'whatsapp';
      ctx.save();
      ctx.globalAlpha = enter;
      ctx.translate(x, y + h);
      ctx.scale(lerp(0.85, 1, enter), lerp(0.85, 1, enter));
      ctx.translate(-x, -(y + h));

      if (isWA) {
        drawWhatsAppBubblePath(ctx, x, y, w, h, 26, false, true);
        ctx.fillStyle = theme.typingBg;
        ctx.fill();
      } else {
        // iMessage düşünce balonu (2 küçük daire + ana kapsül)
        ctx.fillStyle = theme.typingBg;
        ctx.beginPath();
        ctx.arc(x - 10, y + h + 2, 7.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(x + 6, y + h - 8, 13, 0, Math.PI * 2);
        ctx.fill();
        roundedRectPath(ctx, x, y, w, h, 40);
        ctx.fill();
      }

      // 3 zıplayan nokta
      const dotSpacing = 28;
      const startX = x + w / 2 - dotSpacing;
      const baseY = y + h / 2;
      const phase = nowMs * 0.0072;

      for (let i = 0; i < 3; i++) {
        const wave = Math.sin(phase - i * 0.92);
        const lift = Math.max(0, wave) * 11;
        const alpha = 0.42 + Math.max(0, wave) * 0.58;
        const r = 8.4 + Math.max(0, wave) * 1.4;

        ctx.beginPath();
        ctx.arc(startX + i * dotSpacing, baseY - lift + 3, r, 0, Math.PI * 2);
        ctx.fillStyle = wave > 0.25 ? theme.typingDotActive : theme.typingDot;
        ctx.globalAlpha = enter * alpha;
        ctx.fill();
      }

      ctx.restore();
    }

    _drawStatusBar(ctx, theme, statusBar, options) {
      const isWA = theme.id === 'whatsapp';
      const barH = 84;
      const timeStr = statusBar.time || options.statusTime || '03:14';
      const network = statusBar.network || '5G';
      const battery = clamp(Math.round(Number(statusBar.battery ?? 14)), 1, 100);
      const signal = clamp(Math.round(Number(statusBar.signal ?? 3)), 1, 4);

      ctx.save();
      ctx.fillStyle = theme.statusBarBg;
      ctx.fillRect(0, 0, WIDTH, barH);

      // Saat
      ctx.fillStyle = '#f8fafc';
      ctx.font = `650 31px ${theme.statusFont}`;
      ctx.textAlign = 'left';
      ctx.textBaseline = 'middle';
      ctx.fillText(timeStr, 68, barH / 2 + 2);

      // iMessage için Dynamic Island
      if (!isWA) {
        const diW = 286;
        const diH = 60;
        const diX = WIDTH / 2 - diW / 2;
        const diY = 13;
        roundedRectPath(ctx, diX, diY, diW, diH, 30);
        ctx.fillStyle = '#000000';
        ctx.fill();
        ctx.strokeStyle = 'rgba(255,255,255,0.09)';
        ctx.lineWidth = 1.4;
        ctx.stroke();

        // Küçük lens yansıması
        ctx.beginPath();
        ctx.arc(diX + diW - 36, diY + diH / 2, 11, 0, Math.PI * 2);
        ctx.fillStyle = '#0d1522';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(diX + diW - 39, diY + diH / 2 - 3, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = 'rgba(110, 175, 255, 0.45)';
        ctx.fill();
      }

      // Sağ ikon kümesi
      const rightY = barH / 2 + 2;

      // Pil simgesi
      const batW = 54;
      const batH = 26;
      const batX = WIDTH - 64 - batW;
      const batY = rightY - batH / 2;

      roundedRectPath(ctx, batX, batY, batW, batH, 7);
      ctx.strokeStyle = 'rgba(255,255,255,0.52)';
      ctx.lineWidth = 2.6;
      ctx.stroke();

      // Pil ucu
      ctx.fillStyle = 'rgba(255,255,255,0.52)';
      ctx.fillRect(batX + batW + 3, batY + 7, 4, 12);

      // Pil doluluk rengi (%15 altı kırmızı, %25 altı amber)
      const innerPad = 4;
      const maxFillW = batW - innerPad * 2;
      const fillW = Math.max(5, (maxFillW * battery) / 100);
      ctx.fillStyle = battery <= 15 ? '#ef4444' : battery <= 25 ? '#f59e0b' : '#f8fafc';
      roundedRectPath(ctx, batX + innerPad, batY + innerPad, fillW, batH - innerPad * 2, 4);
      ctx.fill();

      // Pil yüzdesi metni
      ctx.fillStyle = '#e2e8f0';
      ctx.font = `600 22px ${theme.statusFont}`;
      ctx.textAlign = 'right';
      ctx.fillText(`%${battery}`, batX - 12, rightY + 1);

      // Ağ etiketi (5G / 4.5G / LTE / Wi-Fi)
      const netX = batX - 82;
      if (network === 'Wi-Fi') {
        ctx.strokeStyle = '#f8fafc';
        ctx.lineWidth = 3.2;
        ctx.lineCap = 'round';
        for (let r = 0; r < 3; r++) {
          ctx.beginPath();
          ctx.arc(netX - 18, rightY + 9, 8 + r * 8, Math.PI * 1.22, Math.PI * 1.78);
          ctx.stroke();
        }
        ctx.fillStyle = '#f8fafc';
        ctx.beginPath();
        ctx.arc(netX - 18, rightY + 9, 2.8, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = '#f8fafc';
        ctx.font = `650 23px ${theme.statusFont}`;
        ctx.textAlign = 'right';
        ctx.fillText(network, netX, rightY + 1);
      }

      // Sinyal çubukları (4 bar)
      const sigRightX = network === 'Wi-Fi' ? netX - 48 : netX - (network.length > 2 ? 64 : 46);
      for (let i = 0; i < 4; i++) {
        const bw = 6.5;
        const bh = 9 + i * 5.2;
        const bx = sigRightX - (3 - i) * 11;
        const by = rightY + 10 - bh;
        ctx.fillStyle = i < signal ? '#f8fafc' : 'rgba(255,255,255,0.28)';
        roundedRectPath(ctx, bx, by, bw, bh, 2.5);
        ctx.fill();
      }

      ctx.restore();
    }

    _drawContactHeader(ctx, theme, contact, options, isTyping) {
      const isWA = theme.id === 'whatsapp';
      const top = 84;
      const h = isWA ? 144 : 190;
      const name = contact.name || 'Defne';
      const initials = (contact.initials || name.slice(0, 2)).toUpperCase().slice(0, 3);
      const avatarColor = contact.avatarColor || '#246c64';
      const subtitle = isTyping ? 'yazıyor...' : contact.subtitle || 'Çevrimiçi';

      ctx.save();
      ctx.fillStyle = theme.headerBg;
      ctx.fillRect(0, top, WIDTH, h);

      // Alt ince ayırıcı çizgi
      ctx.fillStyle = theme.headerBorder;
      ctx.fillRect(0, top + h - 2, WIDTH, 2);

      if (isWA) {
        const cy = top + h / 2;

        // Geri oku
        ctx.strokeStyle = theme.headerText;
        ctx.lineWidth = 4.6;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(58, cy);
        ctx.lineTo(34, cy);
        ctx.moveTo(46, cy - 13);
        ctx.lineTo(32, cy);
        ctx.lineTo(46, cy + 13);
        ctx.stroke();

        // Avatar
        this._drawAvatar(ctx, 128, cy, 44, initials, avatarColor, theme.fontFamily);

        // İsim ve durum
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = theme.headerText;
        ctx.font = `650 36px ${theme.fontFamily}`;
        ctx.fillText(name, 194, cy - 18);

        ctx.fillStyle = isTyping ? theme.headerTyping : theme.headerSub;
        ctx.font = `${isTyping ? 600 : 400} 25px ${theme.fontFamily}`;
        ctx.fillText(subtitle, 194, cy + 22);

        // Sağ ikonlar: Video, Telefon, Menü
        this._drawVideoIcon(ctx, WIDTH - 208, cy, theme.headerText, 30);
        this._drawPhoneIcon(ctx, WIDTH - 122, cy, theme.headerText);
        // 3 nokta
        ctx.fillStyle = theme.headerText;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.arc(WIDTH - 48, cy + i * 13, 3.8, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        // iMessage Dark üst bar
        const midY = top + 72;

        // Sol geri chevron + okunmamış rozet
        ctx.strokeStyle = theme.headerIcon;
        ctx.lineWidth = 5;
        ctx.lineCap = 'round';
        ctx.lineJoin = 'round';
        ctx.beginPath();
        ctx.moveTo(52, midY - 22);
        ctx.lineTo(32, midY);
        ctx.lineTo(52, midY + 22);
        ctx.stroke();

        roundedRectPath(ctx, 64, midY - 20, 44, 40, 20);
        ctx.fillStyle = theme.headerIcon;
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = `650 23px ${theme.statusFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('1', 86, midY + 1);

        // Sağ FaceTime video ikonu
        this._drawVideoIcon(ctx, WIDTH - 70, midY, theme.headerIcon, 34);

        // Ortalanmış Avatar
        this._drawAvatar(ctx, WIDTH / 2, top + 64, 48, initials, avatarColor, theme.statusFont);

        // İsim
        ctx.fillStyle = theme.headerText;
        ctx.font = `650 29px ${theme.statusFont}`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(name, WIDTH / 2, top + 134);

        // Durum alt satırı
        ctx.fillStyle = isTyping ? theme.headerTyping : theme.headerSub;
        ctx.font = `${isTyping ? 600 : 400} 21px ${theme.statusFont}`;
        ctx.fillText(subtitle, WIDTH / 2, top + 166);
      }

      ctx.restore();
    }

    _drawAvatar(ctx, cx, cy, r, initials, color, fontFamily) {
      ctx.save();
      const grad = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
      grad.addColorStop(0, this._lightenHex(color, 0.22));
      grad.addColorStop(1, color);

      ctx.beginPath();
      ctx.arc(cx, cy, r, 0, Math.PI * 2);
      ctx.fillStyle = grad;
      ctx.fill();

      ctx.strokeStyle = 'rgba(255,255,255,0.16)';
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.fillStyle = '#ffffff';
      ctx.font = `700 ${Math.round(r * 0.78)}px ${fontFamily}`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(initials, cx, cy + 2);
      ctx.restore();
    }

    _lightenHex(hex, amount) {
      const m = /^#?([a-f\d]{2})([a-f\d]{2})([a-f\d]{2})$/i.exec(hex || '');
      if (!m) return '#4b6b66';
      const r = Math.min(255, Math.round(parseInt(m[1], 16) + 255 * amount));
      const g = Math.min(255, Math.round(parseInt(m[2], 16) + 255 * amount));
      const b = Math.min(255, Math.round(parseInt(m[3], 16) + 255 * amount));
      return `rgb(${r},${g},${b})`;
    }

    _drawVideoIcon(ctx, cx, cy, color, size) {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.8;
      ctx.lineJoin = 'round';
      const w = size * 1.15;
      const h = size * 0.85;
      roundedRectPath(ctx, cx - w * 0.65, cy - h / 2, w, h, 7);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx + w * 0.35, cy - h * 0.2);
      ctx.lineTo(cx + w * 0.78, cy - h * 0.42);
      ctx.lineTo(cx + w * 0.78, cy + h * 0.42);
      ctx.lineTo(cx + w * 0.35, cy + h * 0.2);
      ctx.closePath();
      ctx.stroke();
      ctx.restore();
    }

    _drawPhoneIcon(ctx, cx, cy, color) {
      ctx.save();
      ctx.translate(cx, cy);
      ctx.strokeStyle = color;
      ctx.lineWidth = 3.8;
      ctx.lineCap = 'round';
      ctx.lineJoin = 'round';
      ctx.beginPath();
      ctx.moveTo(-14, -14);
      ctx.lineTo(-6, -16);
      ctx.lineTo(-1, -6);
      ctx.lineTo(-6, -1);
      ctx.quadraticCurveTo(0, 7, 7, 11);
      ctx.lineTo(12, 6);
      ctx.lineTo(19, 11);
      ctx.lineTo(17, 18);
      ctx.quadraticCurveTo(-2, 18, -14, -14);
      ctx.stroke();
      ctx.restore();
    }

    _drawComposerBar(ctx, theme) {
      const isWA = theme.id === 'whatsapp';
      const top = isWA ? 1756 : 1752;
      ctx.save();

      ctx.fillStyle = theme.composerBg;
      ctx.fillRect(0, top, WIDTH, HEIGHT - top);

      if (isWA) {
        const pillX = 24;
        const pillY = top + 24;
        const pillW = WIDTH - 148;
        const pillH = 92;
        roundedRectPath(ctx, pillX, pillY, pillW, pillH, 46);
        ctx.fillStyle = theme.composerPillBg;
        ctx.fill();

        // Gülen yüz ikonu
        ctx.strokeStyle = theme.composerIcon;
        ctx.lineWidth = 3.6;
        ctx.beginPath();
        ctx.arc(pillX + 50, pillY + pillH / 2, 21, 0, Math.PI * 2);
        ctx.stroke();
        ctx.fillStyle = theme.composerIcon;
        ctx.beginPath();
        ctx.arc(pillX + 43, pillY + pillH / 2 - 5, 2.8, 0, Math.PI * 2);
        ctx.arc(pillX + 57, pillY + pillH / 2 - 5, 2.8, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.arc(pillX + 50, pillY + pillH / 2 + 2, 10, 0.2, Math.PI - 0.2);
        ctx.stroke();

        // Placeholder
        ctx.fillStyle = theme.composerText;
        ctx.font = `400 34px ${theme.fontFamily}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('Mesaj', pillX + 94, pillY + pillH / 2 + 1);

        // Kamera ikonu
        ctx.strokeStyle = theme.composerIcon;
        ctx.lineWidth = 3.4;
        roundedRectPath(ctx, pillX + pillW - 76, pillY + pillH / 2 - 15, 42, 30, 7);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(pillX + pillW - 55, pillY + pillH / 2, 7.5, 0, Math.PI * 2);
        ctx.stroke();

        // Ataş çizgisi
        ctx.beginPath();
        ctx.arc(pillX + pillW - 126, pillY + pillH / 2 + 6, 11, 0, Math.PI);
        ctx.lineTo(pillX + pillW - 137, pillY + pillH / 2 - 12);
        ctx.arc(pillX + pillW - 130, pillY + pillH / 2 - 12, 7, Math.PI, 0);
        ctx.lineTo(pillX + pillW - 123, pillY + pillH / 2 + 5);
        ctx.stroke();

        // Yeşil mikrofon butonu
        const mcX = WIDTH - 68;
        const mcY = pillY + pillH / 2;
        ctx.beginPath();
        ctx.arc(mcX, mcY, 46, 0, Math.PI * 2);
        ctx.fillStyle = theme.composerSendBg;
        ctx.fill();

        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 4.2;
        roundedRectPath(ctx, mcX - 9, mcY - 21, 18, 28, 9);
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(mcX, mcY + 1, 16, 0, Math.PI);
        ctx.moveTo(mcX, mcY + 17);
        ctx.lineTo(mcX, mcY + 25);
        ctx.stroke();
      } else {
        // iMessage alt çubuk
        ctx.strokeStyle = 'rgba(255,255,255,0.08)';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.moveTo(0, top + 1);
        ctx.lineTo(WIDTH, top + 1);
        ctx.stroke();

        const cy = top + 72;

        // + butonu
        ctx.beginPath();
        ctx.arc(68, cy, 34, 0, Math.PI * 2);
        ctx.fillStyle = '#262629';
        ctx.fill();
        ctx.strokeStyle = '#98989f';
        ctx.lineWidth = 4.4;
        ctx.lineCap = 'round';
        ctx.beginPath();
        ctx.moveTo(54, cy);
        ctx.lineTo(82, cy);
        ctx.moveTo(68, cy - 14);
        ctx.lineTo(68, cy + 14);
        ctx.stroke();

        // Kapsül input
        const pillX = 122;
        const pillW = WIDTH - 156;
        const pillH = 74;
        roundedRectPath(ctx, pillX, cy - pillH / 2, pillW, pillH, 37);
        ctx.fillStyle = theme.composerPillBg;
        ctx.fill();
        ctx.strokeStyle = theme.composerBorder;
        ctx.lineWidth = 2.4;
        ctx.stroke();

        ctx.fillStyle = theme.composerText;
        ctx.font = `400 32px ${theme.statusFont}`;
        ctx.textAlign = 'left';
        ctx.textBaseline = 'middle';
        ctx.fillText('iMessage', pillX + 34, cy + 1);

        // Sağ ses dalgası / mikrofon simgesi
        const wx = pillX + pillW - 44;
        ctx.strokeStyle = '#8e8e93';
        ctx.lineWidth = 4;
        const bars = [10, 22, 30, 18, 10];
        bars.forEach((bh, idx) => {
          const bx = wx - 24 + idx * 9;
          ctx.beginPath();
          ctx.moveTo(bx, cy - bh / 2);
          ctx.lineTo(bx, cy + bh / 2);
          ctx.stroke();
        });
      }

      // Alt Home Indicator çizgisi
      roundedRectPath(ctx, WIDTH / 2 - 190, HEIGHT - 34, 380, 10, 5);
      ctx.fillStyle = 'rgba(255,255,255,0.34)';
      ctx.fill();

      ctx.restore();
    }

    _applyGlitchEffect(destCtx, srcCanvas, amp, nowMs) {
      const w = WIDTH;
      const h = HEIGHT;

      // Arka temiz kare
      destCtx.save();
      destCtx.globalCompositeOperation = 'source-over';
      destCtx.fillStyle = '#000';
      destCtx.fillRect(0, 0, w, h);
      destCtx.drawImage(srcCanvas, 0, 0);

      // RGB renk kanalı ayrışması
      const shift = Math.round((12 + Math.sin(nowMs * 0.14) * 14) * amp);

      // Kırmızı hayalet
      this.tintRedCtx.globalCompositeOperation = 'source-over';
      this.tintRedCtx.clearRect(0, 0, w, h);
      this.tintRedCtx.drawImage(srcCanvas, 0, 0);
      this.tintRedCtx.globalCompositeOperation = 'multiply';
      this.tintRedCtx.fillStyle = '#ff2045';
      this.tintRedCtx.fillRect(0, 0, w, h);

      // Camgöbeği hayalet
      this.tintCyanCtx.globalCompositeOperation = 'source-over';
      this.tintCyanCtx.clearRect(0, 0, w, h);
      this.tintCyanCtx.drawImage(srcCanvas, 0, 0);
      this.tintCyanCtx.globalCompositeOperation = 'multiply';
      this.tintCyanCtx.fillStyle = '#00f2ff';
      this.tintCyanCtx.fillRect(0, 0, w, h);

      destCtx.globalCompositeOperation = 'screen';
      destCtx.globalAlpha = clamp(0.68 * amp, 0, 0.72);
      destCtx.drawImage(this.tintRedCanvas, shift, 0);
      destCtx.drawImage(this.tintCyanCanvas, -shift, 0);
      destCtx.globalCompositeOperation = 'source-over';
      destCtx.globalAlpha = 1;

      // Yatay dilim kaydırma (scan slices)
      const sliceCount = Math.floor(6 + 10 * amp);
      for (let i = 0; i < sliceCount; i++) {
        const sy = Math.floor(Math.random() * h);
        const sh = Math.floor(14 + Math.random() * (95 * amp + 12));
        const dx = Math.floor((Math.random() - 0.5) * 120 * amp);
        destCtx.drawImage(srcCanvas, 0, sy, w, sh, dx, sy, w, sh);
      }

      // İnce CRT scanline şeritleri
      destCtx.fillStyle = `rgba(0, 0, 0, ${(0.22 * amp).toFixed(3)})`;
      for (let y = 0; y < h; y += 8) {
        destCtx.fillRect(0, y, w, 3);
      }

      // Anlık yatay sinyal bandı
      if (Math.random() < 0.75 * amp) {
        const by = Math.floor(Math.random() * h);
        destCtx.fillStyle = `rgba(255, 255, 255, ${(0.12 * amp).toFixed(3)})`;
        destCtx.fillRect(0, by, w, Math.floor(6 + Math.random() * 18));
      }

      destCtx.restore();
    }

    _drawVignette(ctx, strength) {
      ctx.save();
      ctx.globalAlpha = clamp(strength, 0, 1);
      ctx.drawImage(this.darkVignetteCanvas, 0, 0);
      ctx.restore();
    }

    _drawRedTensionVignette(ctx, amp) {
      ctx.save();
      const a = clamp(amp, 0, 1);
      ctx.globalAlpha = a;
      ctx.drawImage(this.redVignetteCanvas, 0, 0);

      // Çok hafif genel gerilim kırmızısı
      ctx.globalAlpha = 1;
      ctx.fillStyle = `rgba(160, 0, 18, ${(0.09 * a).toFixed(3)})`;
      ctx.fillRect(0, 0, WIDTH, HEIGHT);
      ctx.restore();
    }

    _drawFilmGrain(ctx, strength) {
      if (!this.grainPattern) return;
      ctx.save();
      const ox = -Math.floor((this.frameCounter * 73 + Math.random() * 128) % 256);
      const oy = -Math.floor((this.frameCounter * 41 + Math.random() * 128) % 256);
      ctx.globalAlpha = 0.08 * strength;
      ctx.globalCompositeOperation = 'overlay';
      ctx.translate(ox, oy);
      ctx.fillStyle = this.grainPattern;
      ctx.fillRect(-ox, -oy, WIDTH, HEIGHT);
      ctx.restore();
    }
  }

  ChatStudio.CanvasRenderer = CanvasRenderer;
  ChatStudio.normalizeEffects = normalizeEffects;
})(window);
