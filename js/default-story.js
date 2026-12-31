(function (global) {
  'use strict';

  const ChatStudio = (global.ChatStudio = global.ChatStudio || {});

  const STORIES = {
    elevator: {
      title: 'Asansör (4. Kat)',
      datePill: 'BUGÜN',
      contact: {
        name: 'Defne',
        initials: 'DK',
        subtitle: 'Çevrimiçi',
        avatarColor: '#246c64'
      },
      statusBar: {
        time: '03:14',
        network: '5G',
        battery: 14,
        signal: 3
      },
      messages: [
        {
          from: 'in',
          text: 'Kanka hâlâ uyanık mısın? Apartmanın asansörü 4. katta takılı kaldı.',
          time: '03:14',
          delay: 450
        },
        {
          from: 'out',
          text: 'Ne?! Şaka yapıyorsun değil mi, 112’yi ya da güvenliği aradın mı?',
          time: '03:14',
          delay: 680
        },
        {
          from: 'in',
          text: 'Çağrı butonu çalışmıyor. Işıklar da arada bir titreyip sönüyor, şarjım %14.',
          time: '03:14',
          delay: 750
        },
        {
          from: 'out',
          text: 'Sakin ol, şimdi aşağı iniyorum. 4. katın kapısının önüne geleceğim, bana yazmaya devam et.',
          time: '03:15',
          delay: 820
        },
        {
          from: 'in',
          text: 'Dur... kapının arkasından çok hafif bir tıkırtı geliyor. Sen misin?',
          time: '03:15',
          delay: 950
        },
        {
          from: 'out',
          text: 'Hayır, daha yeni ayakkabımı giydim. Sakın kapıya yaklaşma!',
          time: '03:15',
          delay: 720
        },
        {
          from: 'in',
          text: 'İyi de... bu binada 4. kat yok ki.',
          time: '03:16',
          delay: 900,
          typingDuration: 1900,
          effect: 'shake'
        },
        {
          from: 'out',
          text: 'Nasıl yani? 3’ten direkt 5’e geçiyor numaratör. Hangi düğmeye bastın?',
          time: '03:16',
          delay: 820
        },
        {
          from: 'in',
          text: 'Hiçbirine basmadım. Dışarıdaki düğmeye basan biri oldu...',
          time: '03:16',
          delay: 950,
          typingDuration: 2100,
          effect: 'glitch'
        },
        {
          from: 'in',
          text: 'Kapı açılıyor. İçerideki aynada benden başka biri daha gülümsüyor.',
          time: '03:17',
          delay: 1100,
          typingDuration: 2250,
          effect: 'red_vignette'
        },
        {
          from: 'out',
          text: 'Defne? Orada mısın? Cevap ver!',
          time: '03:17',
          delay: 900
        },
        {
          from: 'in',
          text: 'Evet, buradayım. ŞİMDİ 5. KATA ÇIKIYORUM. KAPIYI AÇ.',
          time: '03:17',
          delay: 1150,
          typingDuration: 1700,
          effect: 'shake'
        }
      ]
    },

    unknown: {
      title: 'Bilinmeyen Numara',
      datePill: 'GECE 02:19',
      contact: {
        name: '+90 532 *** 48 19',
        initials: '?',
        subtitle: 'Son görülme gizli',
        avatarColor: '#475569'
      },
      statusBar: {
        time: '02:19',
        network: '4.5G',
        battery: 27,
        signal: 2
      },
      messages: [
        {
          from: 'in',
          text: 'Mutfak ışığını açık unutmuşsun.',
          time: '02:19',
          delay: 500
        },
        {
          from: 'out',
          text: 'Kimsiniz? Yanlış numara olmalı.',
          time: '02:19',
          delay: 750
        },
        {
          from: 'in',
          text: 'Yanlış değil. Şu an sol elinle telefonunu tutuyorsun, pencerenin önünde durma.',
          time: '02:20',
          delay: 850,
          effect: 'shake'
        },
        {
          from: 'out',
          text: 'Polisi arıyorum, şaka yapmayın!',
          time: '02:20',
          delay: 750
        },
        {
          from: 'in',
          text: 'Dışarıdan bakmıyorum ki.',
          time: '02:20',
          delay: 950,
          typingDuration: 1850,
          effect: 'glitch'
        },
        {
          from: 'in',
          text: 'Koridordaki aynanın içindeyim. Arkana dönme.',
          time: '02:21',
          delay: 1050,
          typingDuration: 2050,
          effect: 'red_vignette'
        }
      ]
    },

    intercom: {
      title: 'Diyafon (02:47)',
      datePill: 'BUGÜN',
      contact: {
        name: 'Güvenlik (Ahmet)',
        initials: 'GA',
        subtitle: 'Çevrimiçi',
        avatarColor: '#375a7f'
      },
      statusBar: {
        time: '02:47',
        network: '5G',
        battery: 42,
        signal: 4
      },
      messages: [
        {
          from: 'in',
          text: 'Daire 8, iyi geceler. Az önce diyafona basıp “Kapıyı aç, anahtarım içeride” diyen siz miydiniz?',
          time: '02:47',
          delay: 480
        },
        {
          from: 'out',
          text: 'Hayır Ahmet Bey, ben evdeyim. Misafirim de yok, kimmiş?',
          time: '02:47',
          delay: 750
        },
        {
          from: 'in',
          text: 'Tuhaf... kamerada birebir sizin montunuz var. Sesi de tıpkı sizin sesiniz.',
          time: '02:48',
          delay: 900,
          effect: 'shake'
        },
        {
          from: 'out',
          text: 'Saçmalamayın, sakın kapıyı açmayın! Kilitli kalsın.',
          time: '02:48',
          delay: 720
        },
        {
          from: 'in',
          text: 'Geç kaldınız... 2 dakika önce kendiniz yukarı çıktınız dediler.',
          time: '02:48',
          delay: 950,
          typingDuration: 2100,
          effect: 'glitch'
        },
        {
          from: 'in',
          text: 'Kamerada şu an kapınızın önünde bekliyor. Üstelik telefonunda bu sohbet açık.',
          time: '02:49',
          delay: 1100,
          typingDuration: 2200,
          effect: 'red_vignette'
        }
      ]
    }
  };

  ChatStudio.STORIES = STORIES;
  ChatStudio.DEFAULT_STORY_KEY = 'elevator';

  ChatStudio.cloneStory = function cloneStory(key) {
    const src = STORIES[key] || STORIES.elevator;
    return JSON.parse(JSON.stringify(src));
  };
})(window);
