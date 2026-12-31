(function (global) {
  'use strict';

  const ChatStudio = (global.ChatStudio = global.ChatStudio || {});

  const THEMES = {
    whatsapp: {
      id: 'whatsapp',
      label: 'WhatsApp Dark',
      bgBase: '#0b141a',
      useDoodle: true,
      doodleStroke: 'rgba(233, 237, 239, 0.042)',
      statusBarBg: '#1f2c34',
      headerBg: '#1f2c34',
      headerBorder: 'rgba(255, 255, 255, 0.06)',
      headerText: '#e9edef',
      headerSub: '#8696a0',
      headerTyping: '#00a884',
      headerIcon: '#aebac1',
      accent: '#00a884',

      datePillBg: 'rgba(24, 34, 41, 0.92)',
      datePillText: '#9aa8b1',
      datePillBorder: 'rgba(255, 255, 255, 0.05)',

      bubbleInBg: '#202c33',
      bubbleInText: '#e9edef',
      bubbleInMeta: '#8696a0',
      bubbleInShadow: 'rgba(0, 0, 0, 0.24)',

      bubbleOutBg: '#005c4b',
      bubbleOutBgBottom: '#005243',
      bubbleOutText: '#e9edef',
      bubbleOutMeta: 'rgba(233, 237, 239, 0.66)',
      bubbleOutTickRead: '#53bdeb',
      bubbleOutShadow: 'rgba(0, 0, 0, 0.28)',

      typingBg: '#202c33',
      typingDot: '#8696a0',
      typingDotActive: '#00a884',

      composerBg: '#0b141a',
      composerPillBg: '#2a3942',
      composerText: '#8696a0',
      composerIcon: '#8696a0',
      composerSendBg: '#00a884',
      composerSendIcon: '#ffffff',

      bubbleRadius: 24,
      bubblePadX: 28,
      bubblePadY: 18,
      bubbleMaxWidthRatio: 0.76,
      tailStyle: 'top-whatsapp',
      fontFamily: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      statusFont: '"Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif'
    },

    imessage: {
      id: 'imessage',
      label: 'iMessage Dark',
      bgBase: '#000000',
      useDoodle: false,
      doodleStroke: 'transparent',
      statusBarBg: 'rgba(18, 18, 20, 0.88)',
      headerBg: 'rgba(18, 18, 20, 0.88)',
      headerBorder: 'rgba(255, 255, 255, 0.1)',
      headerText: '#ffffff',
      headerSub: '#98989f',
      headerTyping: '#0a84ff',
      headerIcon: '#0a84ff',
      accent: '#0a84ff',

      datePillBg: 'transparent',
      datePillText: '#8e8e93',
      datePillBorder: 'transparent',

      bubbleInBg: '#262629',
      bubbleInText: '#ffffff',
      bubbleInMeta: '#8e8e93',
      bubbleInShadow: 'rgba(0, 0, 0, 0.0)',

      bubbleOutBg: '#128bff',
      bubbleOutBgBottom: '#0070e0',
      bubbleOutText: '#ffffff',
      bubbleOutMeta: '#8e8e93',
      bubbleOutTickRead: '#0a84ff',
      bubbleOutShadow: 'rgba(10, 132, 255, 0.14)',

      typingBg: '#262629',
      typingDot: '#8e8e93',
      typingDotActive: '#e5e5ea',

      composerBg: '#0a0a0c',
      composerPillBg: '#000000',
      composerBorder: '#3a3a3c',
      composerText: '#6e6e73',
      composerIcon: '#8e8e93',
      composerSendBg: '#0a84ff',
      composerSendIcon: '#ffffff',

      bubbleRadius: 42,
      bubblePadX: 34,
      bubblePadY: 22,
      bubbleMaxWidthRatio: 0.74,
      tailStyle: 'bottom-imessage',
      fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "Inter", "Segoe UI", sans-serif',
      statusFont: '-apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", sans-serif'
    }
  };

  ChatStudio.THEMES = THEMES;
})(window);
