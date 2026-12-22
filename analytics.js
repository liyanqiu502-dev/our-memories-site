(() => {
  const id = window.LOVE_SITE_CONFIG && window.LOVE_SITE_CONFIG.umamiWebsiteId;
  if (id && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
    document.getElementById('analytics-notice').hidden = false;
    const pages = { feed: '空间', write: '写记录', album: '相册', trips: '旅行足迹', anniversaries: '纪念日', wishes: '心愿清单', treasures: '我们的珍藏', letters: '悄悄话' };
    const script = document.createElement('script');
    script.src = 'https://cloud.umami.is/script.js';
    script.defer = true;
    script.dataset.websiteId = id;
    script.dataset.autoPageview = 'false';
    script.dataset.domains = 'liyanqiu502-dev.github.io';
    script.dataset.doNotTrack = 'true';
    script.dataset.excludeSearch = 'true';
    script.dataset.excludeHash = 'true';
    let current = 'feed';
    const track = () => {
      if (!window.umami || !window.umami.track) return;
      const name = pages[current];
      if (name) window.umami.track({ website: id, url: '/our-memories-site/' + current, title: name, referrer: '' });
    };
    script.onload = track;
    document.addEventListener('love-view-change', e => { current = e.detail; track(); });
    document.head.append(script);
  }
})();
