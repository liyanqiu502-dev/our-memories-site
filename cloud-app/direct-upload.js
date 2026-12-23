// The directly hosted version uses the shared server for all new changes.
(() => {
  const byId = id => document.getElementById(id);
  let cloudEntries = [];
  let remoteIssues = [];
  let loading = false;
  const seeds = {
    memory: [...seed, ...moreTrips].map((item, i) => ({ ...item, sharedId: 'seed-' + i })),
    treasure: [
      { title: '手写生日信', text: '写满生日祝福和心意的手写信。', image: 'letter-birthday-1.jpg' },
      { title: '100天长卷', text: '恋爱第100天收到的手写长卷。', image: 'gift-100-days.jpg' },
      { title: '情侣手串', text: '第100天收到的情侣手串。', image: 'couple-bracelet.jpg' }
    ].map((item, i) => ({ ...item, sharedId: 'seed-' + i })),
    wish: ['一起看一次海边日出', '拍一张我们的合照', '认真庆祝每一个纪念日']
      .map((title, i) => ({ title, text: '', done: false, sharedId: 'wish-' + i }))
  };
  function state() {
    const result = LoveSharedData.reduceIssues(remoteIssues, seeds);
    const maps = Object.fromEntries(Object.entries(result).map(([kind, items]) =>
      [kind, new Map(items.map(item => [item.sharedId, item]))]));
    for (const entry of [...cloudEntries].reverse()) {
      if (entry.kind === 'edit') {
        const list = maps[entry.targetKind], old = list?.get(entry.target);
        if (!old) continue;
        if (entry.removed) list.delete(entry.target);
        else list.set(entry.target, { ...old, title: entry.title, text: entry.text, done: entry.done });
      } else if (maps[entry.kind]) {
        const sharedId = 'entry-' + entry.id;
        maps[entry.kind].set(sharedId, {
          ...entry, sharedId, date: entry.createdAt,
          image: entry.ext ? '/api/photos/' + entry.id + '/image' : ''
        });
      }
    }
    return Object.fromEntries(Object.entries(maps).map(([kind, map]) => [kind, [...map.values()]]));
  }
  function status(message) { byId('sync-status').textContent = message; }
  async function request(url, options) {
    const response = await fetch(url, options);
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || '操作失败');
    return data;
  }
  async function refresh() {
    if (loading) return;
    loading = true;
    try {
      const entries = await request('/api/entries');
      cloudEntries = entries;
      paint();
      status('已同步 · ' + new Date().toLocaleTimeString('zh-CN', { hour: '2-digit', minute: '2-digit' }));
    } catch { status('同步失败，请稍后重试'); }
    finally { loading = false; }
  }
  async function publish(kind, title, text, files = [], extra = {}) {
    if (!title.trim()) { show('请填写标题'); return false; }
    let uploaded = 0;
    status('正在上传…');
    try {
      if (files.length) {
        for (const file of files) {
          const photo = await preparePhoto(file);
          if (photo.size > 12 * 1024 * 1024) throw new Error('照片超过 12 MB，请选择较小的照片');
          const form = new FormData();
          form.append('photo', photo, photo.name || 'photo.jpg');
          form.append('kind', kind);
          form.append('title', title);
          form.append('text', text);
          await request('/api/photos', { method: 'POST', body: form });
          uploaded++;
          status('已上传 ' + uploaded + ' / ' + files.length);
        }
      } else {
        await request('/api/entries', {
          method: 'POST', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ kind, title, text, ...extra })
        });
      }
      await refresh();
      show('已发布到共享空间');
      return true;
    } catch (error) {
      show((uploaded ? '已上传 ' + uploaded + ' 张，其余请重新选择。' : '') + (error.message || '上传失败'));
      await refresh();
      return false;
    }
  }
  async function preparePhoto(file) {
    if (!file.type.startsWith('image/') || file.type === 'image/gif') return file;
    const needsConversion = /image\/hei[cf]/i.test(file.type);
    const url = URL.createObjectURL(file);
    try {
      const image = new Image();
      await new Promise((resolve, reject) => {
        image.onload = resolve;
        image.onerror = reject;
        image.src = url;
      });
      const scale = Math.min(1, 2400 / Math.max(image.naturalWidth, image.naturalHeight));
      if (!needsConversion && scale === 1 && file.size <= 6 * 1024 * 1024) return file;
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
      const context = canvas.getContext('2d');
      if (!context) return file;
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', 0.86));
      return blob && (needsConversion || blob.size < file.size) ? new File([blob], 'photo.jpg', { type: 'image/jpeg' }) : file;
    } catch {
      if (needsConversion) throw new Error('此设备无法预览 HEIC 照片，请选择 JPEG 或 PNG 版本');
      return file;
    }
    finally { URL.revokeObjectURL(url); }
  }
  // A single photo picker on the home page uploads directly to the shared server.
  const bar = document.querySelector('.sync-bar');
  const quick = document.createElement('div');
  quick.className = 'card';
  const picker = document.createElement('input');
  picker.type = 'file';
  picker.accept = 'image/*';
  picker.multiple = true;
  picker.hidden = true;
  const choose = document.createElement('button');
  choose.type = 'button';
  choose.className = 'btn';
  choose.textContent = '＋ 选择照片上传';
  const hint = document.createElement('p');
  hint.textContent = '选好后自动上传到我们的珍藏。共享服务器的访客可以查看和修改，请只上传愿意分享的照片。';
  quick.append(choose, picker, hint);
  bar.after(quick);
  choose.onclick = () => picker.click();
  picker.onchange = async () => {
    const files = [...picker.files];
    if (!files.length) return;
    choose.disabled = true;
    try {
      const title = '照片回忆 · ' + new Date().toLocaleDateString('zh-CN');
      await publish('treasure', title, '', files);
    } finally {
      picker.value = '';
      choose.disabled = false;
    }
  };
  const dialog = document.createElement('dialog');
  dialog.className = 'shared-dialog';
  dialog.innerHTML = '<form class="form"><h3>修改共享内容</h3><label>标题<input name="title" maxlength="80" required></label><label>内容<textarea name="text" rows="5" maxlength="2000"></textarea></label><label class="done-field"><span><input name="done" type="checkbox"> 已完成</span></label><button class="btn" type="submit">保存修改</button><button class="btn subtle remove-item" type="button">从网站移除</button><button class="btn subtle cancel-edit" type="button">取消</button></form>';
  document.body.append(dialog);
  let editing;
  const form = dialog.querySelector('form');
  function edit(kind, item) {
    editing = { kind, item };
    form.elements.title.value = item.title || '';
    form.elements.text.value = item.text || '';
    form.elements.done.checked = !!item.done;
    form.querySelector('.done-field').hidden = kind !== 'wish';
    dialog.showModal();
  }
  form.onsubmit = async event => {
    event.preventDefault();
    const { kind, item } = editing;
    if (await publish('edit', form.elements.title.value, form.elements.text.value, [], {
      target: item.sharedId, targetKind: kind, done: form.elements.done.checked
    })) dialog.close();
  };
  form.querySelector('.cancel-edit').onclick = () => dialog.close();
  form.querySelector('.remove-item').onclick = async () => {
    if (!window.confirm('从网站展示中移除此项？')) return;
    const { kind, item } = editing;
    if (await publish('edit', item.title, '', [], { target: item.sharedId, targetKind: kind, removed: true })) dialog.close();
  };
  function editButton(kind, item) {
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'btn subtle shared-edit';
    button.textContent = '修改';
    button.onclick = () => edit(kind, item);
    return button;
  }
  function tile(kind, item, feed = false) {
    const card = document.createElement('article');
    card.className = feed ? 'card' : 'album-item';
    const title = document.createElement(feed ? 'h3' : 'span');
    title.textContent = item.title;
    card.append(title);
    if (item.image) {
      const image = document.createElement('img');
      image.src = item.image;
      image.alt = item.title;
      image.loading = 'lazy';
      if (feed) image.className = 'memory-img';
      image.onclick = () => openPhoto(image.src);
      card.append(image);
    }
    if (item.text && (feed || kind === 'treasure')) {
      const p = document.createElement('p');
      p.textContent = item.text;
      card.append(p);
    }
    card.append(editButton(kind, item));
    return card;
  }
  function paint() {
    const all = state(), feed = byId('feed-list'), album = byId('album-grid');
    feed.replaceChildren();
    album.replaceChildren();
    [...all.memory].reverse().filter(item => !item.travel && (!String(item.image).startsWith('dinner-') || item.image === 'dinner-5.jpg'))
      .forEach(item => feed.append(tile('memory', item, true)));
    all.memory.filter(item => item.image).forEach(item => album.append(tile('memory', item)));
    for (const [id, city] of [['qingdao-grid', 'Q'], ['tianjin-grid', 'T']]) {
      const grid = byId(id);
      grid.replaceChildren();
      all.memory.filter(item => item.travel && item.travelCity === city).forEach(item => grid.append(tile('memory', item)));
    }
    const treasures = byId('treasure-grid'), preview = byId('treasure-preview');
    treasures.replaceChildren(); preview.replaceChildren();
    [...all.treasure].reverse().forEach((item, i) => {
      treasures.append(tile('treasure', item));
      if (i < 5) {
        const row = document.createElement('div');
        row.className = 'mini-row'; row.textContent = item.title; preview.append(row);
      }
    });
    const wishes = byId('wish-list');
    wishes.replaceChildren();
    all.wish.forEach(item => {
      const row = document.createElement('div');
      row.className = 'wish' + (item.done ? ' done' : '');
      const check = document.createElement('input');
      check.type = 'checkbox'; check.checked = !!item.done;
      check.setAttribute('aria-label', item.title);
      check.onchange = async () => {
        const done = check.checked;
        check.checked = !!item.done;
        await publish('edit', item.title, item.text || '', [], { target: item.sharedId, targetKind: 'wish', done });
      };
      const label = document.createElement('span');
      label.textContent = item.title;
      row.append(check, label, editButton('wish', item)); wishes.append(row);
    });
    byId('treasure-status').textContent = '';
  }
  function addPhotoField(formId) {
    const target = byId(formId);
    const label = document.createElement('label');
    label.textContent = '选择照片（可多选，每张最多 12 MB）';
    const input = document.createElement('input');
    input.type = 'file'; input.accept = 'image/*'; input.multiple = true;
    label.append(input);
    target.insertBefore(label, target.querySelector('button[type=submit]'));
    if (formId === 'memory-form') {
      byId('memory-title').required = false;
      byId('memory-text').required = false;
    }
    if (formId === 'treasure-form') byId('treasure-title').required = false;
    return input;
  }
  const memoryPhoto = addPhotoField('memory-form'), treasurePhoto = addPhotoField('treasure-form');
  for (const [formId, kind, titleId, textId, photo] of [
    ['memory-form', 'memory', 'memory-title', 'memory-text', memoryPhoto],
    ['treasure-form', 'treasure', 'treasure-title', 'treasure-text', treasurePhoto],
    ['wish-form', 'wish', 'wish-input', null, null]
  ]) {
    byId(formId).onsubmit = async event => {
      event.preventDefault();
      const form = event.currentTarget, button = form.querySelector('button[type=submit]');
      button.disabled = true;
      try {
        const files = photo ? [...photo.files] : [];
        const title = byId(titleId).value.trim() || (files.length ? '照片回忆 · ' + new Date().toLocaleDateString('zh-CN') : '');
        if (await publish(kind, title, textId ? byId(textId).value : '', files)) {
          form.reset();
          if (kind === 'treasure') byId('treasure-form-card').hidden = true;
        }
      } finally { button.disabled = false; }
    };
  }
  byId('open-treasure-form').onclick = () => { byId('treasure-form-card').hidden = false; byId('treasure-title').focus(); };
  byId('cancel-treasure-form').onclick = () => { byId('treasure-form-card').hidden = true; };
  byId('sync-now').onclick = refresh;
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });
  window.addEventListener('focus', refresh);
  setInterval(() => { if (!document.hidden) refresh(); }, 30000);
  paint();
  refresh();
  // Previously published GitHub entries remain visible in the hosted version.
  fetch('https://api.github.com/repos/liyanqiu502-dev/our-memories-site/issues?state=all&per_page=100')
    .then(response => response.ok ? response.json() : [])
    .then(issues => { remoteIssues = issues; paint(); }).catch(() => {});
})();
