(() => {
  const repo = 'liyanqiu502-dev/our-memories-site';
  const owner = 'liyanqiu502-dev';
  const initial = [
    { title: '手写生日信', text: '写满生日祝福和心意的手写信。', image: 'letter-birthday-1.jpg' },
    { title: '100天长卷', text: '恋爱第100天收到的手写长卷。', image: 'gift-100-days.jpg' },
    { title: '情侣手串', text: '第100天收到的情侣手串。', image: 'couple-bracelet.jpg' }
  ];
  const grid = document.getElementById('treasure-grid');
  const preview = document.getElementById('treasure-preview');
  const status = document.getElementById('treasure-status');
  const formCard = document.getElementById('treasure-form-card');
  const form = document.getElementById('treasure-form');
  const openButton = document.getElementById('open-treasure-form');
  let lastLoaded = 0;
  let loading = false;

  function imageLinks(body) {
    const links = [];
    const markdown = /!\[[^\]]*\]\((https:\/\/[^\s)]+)(?:\s+"[^"]*")?\)/g;
    for (const match of String(body || '').matchAll(markdown)) {
      const url = new URL(match[1]);
      if ((url.hostname === 'github.com' && url.pathname.startsWith('/user-attachments/assets/')) ||
          url.hostname === 'user-images.githubusercontent.com') links.push(match[1]);
    }
    return links;
  }

  function paint(items) {
    grid.replaceChildren();
    preview.replaceChildren();
    items.forEach((item, index) => {
      const card = document.createElement('article');
      card.className = 'album-item';
      if (item.image) {
        const img = document.createElement('img');
        img.src = item.image;
        img.alt = item.title;
        img.loading = 'lazy';
        img.onclick = () => openPhoto(img.src);
        card.append(img);
      }
      const title = document.createElement('span');
      title.textContent = item.title;
      card.append(title);
      if (item.text) {
        const text = document.createElement('p');
        text.className = 'muted';
        text.style.padding = '0 4px 8px';
        text.textContent = item.text;
        card.append(text);
      }
      grid.append(card);
      if (index < 5) {
        const row = document.createElement('div');
        row.className = 'mini-row';
        const label = document.createElement('span');
        label.textContent = item.title;
        const heart = document.createElement('b');
        heart.textContent = '♡';
        row.append(label, heart);
        preview.append(row);
      }
    });
  }

  async function loadTreasures() {
    if (loading || Date.now() - lastLoaded < 60000) return;
    loading = true;
    status.textContent = '正在读取云端珍藏…';
    try {
      const response = await fetch('https://api.github.com/repos/' + repo + '/issues?state=all&creator=' + owner + '&per_page=100');
      if (!response.ok) throw new Error('GitHub unavailable');
      const issues = await response.json();
      const extra = issues.filter(i => !i.pull_request && i.user && i.user.login.toLowerCase() === owner && /^\[珍藏\]\s*/.test(i.title)).map(i => {
        const photos = imageLinks(i.body);
        const text = String(i.body || '').replace(/!\[[^\]]*\]\(https:\/\/[^\s)]+(?:\s+"[^"]*")?\)/g, '').trim();
        return { title: i.title.replace(/^\[珍藏\]\s*/, ''), text, image: photos[0] || '' };
      });
      paint([...extra, ...initial]);
      lastLoaded = Date.now();
      status.textContent = extra.length ? '已同步 ' + extra.length + ' 条新增珍藏' : '';
    } catch {
      status.textContent = '云端珍藏暂时无法读取，请稍后重新打开。';
    } finally { loading = false; }
  }

  openButton.onclick = () => { formCard.hidden = false; document.getElementById('treasure-title').focus(); };
  document.getElementById('cancel-treasure-form').onclick = () => { formCard.hidden = true; };
  form.onsubmit = event => {
    event.preventDefault();
    const title = document.getElementById('treasure-title').value.trim();
    const text = document.getElementById('treasure-text').value.trim();
    if (!title) return;
    const body = text;
    const url = 'https://github.com/' + repo + '/issues/new?title=' + encodeURIComponent('[珍藏] ' + title) + '&body=' + encodeURIComponent(body);
    window.open(url, '_blank', 'noopener,noreferrer');
    status.textContent = '请在 GitHub 登录后附上照片并提交。发布后重新打开本页即可同步。';
  };
  paint(initial);
  document.addEventListener('love-view-change', e => { if (e.detail === 'treasures') loadTreasures(); });
  loadTreasures();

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
