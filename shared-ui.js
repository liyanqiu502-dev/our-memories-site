(() => {
  const repo = 'liyanqiu502-dev/our-memories-site';
  const data = window.LoveSharedData;
  const byId = id => document.getElementById(id);
  const treasures = [
    { title: '手写生日信', text: '写满生日祝福和心意的手写信。', image: 'letter-birthday-1.jpg' },
    { title: '100天长卷', text: '恋爱第100天收到的手写长卷。', image: 'gift-100-days.jpg' },
    { title: '情侣手串', text: '第100天收到的情侣手串。', image: 'couple-bracelet.jpg' }
  ].map((item, i) => ({ ...item, sharedId: 'seed-' + i }));
  const memories = [...seed, ...moreTrips].map((item, i) => ({ ...item, sharedId: 'seed-' + i }));
  const defaultWishes = ['一起看一次海边日出', '拍一张我们的合照', '认真庆祝每一个纪念日']
    .map((title, i) => ({ title, text: '', done: false, sharedId: 'wish-' + i }));
  const seeds = { treasure: treasures, memory: memories, wish: defaultWishes };
  let shared = data.reduceIssues([], seeds);
  let loading = false;
  let lastAttempt = 0;
  let editor = null;
  const dialog = document.createElement('dialog');
  dialog.className = 'shared-dialog';
  dialog.innerHTML = '<form class="form" id="shared-edit-form"><h3 id="shared-edit-heading"></h3><label>标题<input id="shared-edit-title" maxlength="80" required></label><label id="shared-edit-text-label">内容<textarea id="shared-edit-text" rows="5" maxlength="1500"></textarea></label><label id="shared-edit-done-label"><span><input type="checkbox" id="shared-edit-done"> 已完成</span></label><p class="notice">提交后内容会公开在 GitHub。要添加照片，请在 GitHub 编辑框中上传。已有照片会保留。原有内容由仓库协作者修改，自己创建的内容也可自行修改。</p><button class="btn" type="submit">前往 GitHub 提交</button><button class="btn subtle" type="button" id="shared-remove">从网站移除</button><button class="btn subtle" type="button" id="shared-cancel">取消</button></form>';
  document.body.append(dialog);
  const longTextDialog = document.createElement('dialog');
  longTextDialog.className = 'shared-dialog';
  longTextDialog.innerHTML = '<div class="form"><h3>复制较长的内容</h3><p class="notice">请复制下面的内容，打开 GitHub 后粘贴到标记下方，再提交。</p><textarea id="shared-copy-text" rows="6"></textarea><button class="btn" id="shared-copy">复制内容</button><a class="btn" id="shared-open-github" target="_blank" rel="noopener noreferrer">打开 GitHub</a><button class="btn subtle" id="shared-copy-close">关闭</button></div>';
  document.body.append(longTextDialog);
  byId('shared-copy-close').onclick = () => longTextDialog.close();
  byId('shared-copy').onclick = async () => {
    const field = byId('shared-copy-text');
    try { await navigator.clipboard.writeText(field.value); show('内容已复制'); }
    catch { field.focus(); field.select(); show('请手动复制选中的内容'); }
  };
  function publish(kind, action, values) {
    if (!String(values.title || '').trim()) return;
    const url = data.issueUrl(repo, kind, action, values);
    if (url.length > 6000 && values.text) {
      byId('shared-copy-text').value = values.text;
      byId('shared-open-github').href = data.issueUrl(repo, kind, action, { ...values, text: '' });
      if (dialog.open) dialog.close();
      longTextDialog.showModal();
      return;
    }
    const link = document.createElement('a');
    link.href = url;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    document.body.append(link);
    link.click();
    link.remove();
    show('请在 GitHub 登录并提交，之后所有设备均可同步');
  }
  function edit(kind, item, action = 'update') {
    editor = { kind, item, action };
    byId('shared-edit-heading').textContent = action === 'create' ? '发布到共享空间' : '修改共享内容';
    byId('shared-edit-title').value = item.title || '';
    byId('shared-edit-text').value = item.text || '';
    byId('shared-edit-done').checked = !!item.done;
    byId('shared-edit-text-label').hidden = kind === 'wish';
    byId('shared-edit-done-label').hidden = kind !== 'wish';
    byId('shared-remove').hidden = action === 'create';
    dialog.showModal();
  }
  byId('shared-cancel').onclick = () => dialog.close();
  byId('shared-edit-form').onsubmit = e => {
    e.preventDefault();
    const { kind, item, action } = editor;
    publish(kind, action, { ...item, title: byId('shared-edit-title').value.trim(), text: byId('shared-edit-text').value.trim(), done: byId('shared-edit-done').checked });
    dialog.close();
  };
  byId('shared-remove').onclick = () => {
    const { kind, item } = editor;
    if (!window.confirm('从网站展示中移除此项？GitHub 中的原始记录仍会保留。')) return;
    publish(kind, 'remove', { sharedId: item.sharedId, title: item.title });
    dialog.close();
  };
  function editButton(kind, item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn subtle shared-edit';
    button.textContent = '修改';
    button.onclick = () => edit(kind, item);
    return button;
  }
  function imageFor(item, className) {
    if (!item.image) return null;
    const img = document.createElement('img');
    img.className = className;
    img.src = item.image;
    img.alt = item.title || '照片';
    img.loading = 'lazy';
    img.onclick = () => openPhoto(img.src);
    return img;
  }
  function cardFor(kind, item) {
    const card = document.createElement('article');
    card.className = 'card';
    const heading = document.createElement('div');
    heading.className = 'record-head';
    const info = document.createElement('div');
    const date = document.createElement('div');
    date.className = 'date';
    date.textContent = item.date ? (item.fixed ? item.date : new Date(item.date).toLocaleDateString('zh-CN')) : '';
    const title = document.createElement('h3');
    title.textContent = item.title;
    info.append(date, title);
    heading.append(info, editButton(kind, item));
    card.append(heading);
    if (item.text) {
      const p = document.createElement('p');
      p.textContent = item.text;
      p.style.whiteSpace = 'pre-wrap';
      card.append(p);
    }
    const image = imageFor(item, 'memory-img');
    if (image) card.append(image);
    return card;
  }
  function tileFor(kind, item, editable) {
    const tile = document.createElement('article');
    tile.className = 'album-item';
    const img = imageFor(item, '');
    if (img) tile.append(img);
    const label = document.createElement('span');
    label.textContent = item.title;
    tile.append(label);
    if (kind === 'treasure' && item.text) {
      const p = document.createElement('p');
      p.className = 'muted';
      p.textContent = item.text;
      tile.append(p);
    }
    if (editable) tile.append(editButton(kind, item));
    return tile;
  }
  function newestFirst(items) {
    return [...items].sort((a, b) => {
      const aNew = a.sharedId.startsWith('issue-'), bNew = b.sharedId.startsWith('issue-');
      return Number(bNew) - Number(aNew) || (aNew && bNew ? String(b.date).localeCompare(String(a.date)) : 0);
    });
  }
  function paint() {
    const memories = newestFirst(shared.memory);
    const feed = byId('feed-list');
    feed.replaceChildren();
    memories.filter(item => !item.travel && (!String(item.image).startsWith('dinner-') || item.image === 'dinner-5.jpg'))
      .forEach(item => feed.append(cardFor('memory', item)));
    if (!feed.childElementCount) feed.innerHTML = '<div class="card empty">还没有共享记录。</div>';
    const album = byId('album-grid');
    album.replaceChildren();
    memories.filter(item => item.image).forEach(item => album.append(tileFor('memory', item, true)));
    for (const [id, city] of [['qingdao-grid', 'Q'], ['tianjin-grid', 'T']]) {
      const grid = byId(id);
      grid.replaceChildren();
      memories.filter(item => item.travel && item.travelCity === city).forEach(item => grid.append(tileFor('memory', item, true)));
    }
    const grid = byId('treasure-grid'), preview = byId('treasure-preview');
    grid.replaceChildren();
    preview.replaceChildren();
    newestFirst(shared.treasure).forEach((item, i) => {
      grid.append(tileFor('treasure', item, true));
      if (i < 5) {
        const row = document.createElement('div');
        row.className = 'mini-row';
        const label = document.createElement('span');
        label.textContent = item.title;
        row.append(label);
        preview.append(row);
      }
    });
    const wishes = byId('wish-list');
    wishes.replaceChildren();
    newestFirst(shared.wish).forEach(item => {
      const row = document.createElement('div');
      row.className = 'wish' + (item.done ? ' done' : '');
      const checkbox = document.createElement('input');
      checkbox.type = 'checkbox';
      checkbox.checked = !!item.done;
      checkbox.setAttribute('aria-label', item.title);
      checkbox.onchange = () => {
        const done = checkbox.checked;
        checkbox.checked = !!item.done;
        if (window.confirm('前往 GitHub 提交心愿状态？')) publish('wish', 'update', { ...item, done });
      };
      const label = document.createElement('span');
      label.textContent = item.title;
      row.append(checkbox, label, editButton('wish', item));
      wishes.append(row);
    });
    paintLocal();
  }
  function readLocal(key) {
    try {
      const value = JSON.parse(localStorage.getItem(key) || '[]');
      return Array.isArray(value) ? value : [];
    } catch { return []; }
  }
  function paintLocal() {
    for (const [id, key, kind] of [
      ['old-memories', STORE, 'memory'], ['old-wishes', WISH, 'wish']
    ]) {
      const box = byId(id);
      box.replaceChildren();
      for (const local of readLocal(key)) {
        const title = kind === 'wish' ? local.text : local.title;
        if (!title) continue;
        const matches = shared[kind].some(item => item.title === title && (kind === 'wish' ? !!item.done === !!local.done : item.text === (local.text || '')));
        if (matches) continue;
        const row = document.createElement('div');
        row.className = 'mini-row';
        const label = document.createElement('span');
        label.textContent = title + ' · 仅本机';
        const button = document.createElement('button');
        button.className = 'btn subtle';
        button.textContent = '发布';
        button.onclick = () => {
          const matchingWish = kind === 'wish' && shared.wish.find(item => item.title === title);
          edit(kind, matchingWish ? { ...matchingWish, done: !!local.done } : { title, text: kind === 'wish' ? '' : local.text || '', done: !!local.done }, matchingWish ? 'update' : 'create');
        };
        row.append(label, button);
        if (kind === 'memory' && /^data:image\/(?:jpeg|png|webp);base64,/.test(local.image || '')) {
          const photo = document.createElement('a');
          photo.href = local.image;
          photo.download = '回忆照片.' + (local.image.startsWith('data:image/png') ? 'png' : local.image.startsWith('data:image/webp') ? 'webp' : 'jpg');
          photo.textContent = '保存照片';
          row.append(photo);
        }
        box.append(row);
      }
      box.hidden = !box.childElementCount;
    }
  }
  async function load(force = false) {
    if (loading || (!force && Date.now() - lastAttempt < 30000)) return;
    loading = true;
    lastAttempt = Date.now();
    const status = byId('treasure-status');
    status.textContent = '正在同步共享内容…';
    byId('sync-status').textContent = '正在同步…';
    try {
      const issues = [];
      let page = 1;
      for (;;) {
        const response = await fetch('https://api.github.com/repos/' + repo + '/issues?state=all&sort=created&direction=asc&per_page=100&page=' + page);
        if (!response.ok) throw new Error('GitHub unavailable');
        const batch = await response.json();
        issues.push(...batch);
        if (!response.headers.get('Link')?.includes('rel="next"')) break;
        page++;
      }
      shared = data.reduceIssues(issues, seeds);
      paint();
      status.textContent = '共享内容已同步';
      byId('sync-status').textContent = '已同步 · ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' });
    } catch {
      status.textContent = '暂时无法读取 GitHub，保留上次显示的内容。请稍后重试。';
      byId('sync-status').textContent = '同步暂时失败，可重试';
    } finally { loading = false; }
  }
  byId('memory-form').onsubmit = e => {
    e.preventDefault();
    publish('memory', 'create', { title: byId('memory-title').value.trim(), text: byId('memory-text').value.trim() });
  };
  byId('wish-form').onsubmit = e => {
    e.preventDefault();
    publish('wish', 'create', { title: byId('wish-input').value.trim() });
  };
  byId('open-treasure-form').onclick = () => { byId('treasure-form-card').hidden = false; byId('treasure-title').focus(); };
  byId('cancel-treasure-form').onclick = () => { byId('treasure-form-card').hidden = true; };
  byId('treasure-form').onsubmit = e => {
    e.preventDefault();
    publish('treasure', 'create', { title: byId('treasure-title').value.trim(), text: byId('treasure-text').value.trim() });
  };
  byId('sync-now').onclick = () => load(true);
  document.addEventListener('love-view-change', () => load());
  document.addEventListener('visibilitychange', () => { if (!document.hidden) load(); });
  window.addEventListener('focus', () => load());
  setInterval(() => { if (!document.hidden) load(); }, 300000);
  paint();
  load();
})();
