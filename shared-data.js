// Shared entries use GitHub issues. Changes appear after the issue is submitted.
((root) => {
  const prefixes = { treasure: '[共享珍藏]', memory: '[共享记录]', wish: '[共享心愿]' };
  const marker = /^<!-- love-share:(\{[^\n]*\}) -->\s*/;
  const owner = 'liyanqiu502-dev';
  function parseIssue(issue) {
    if (!issue || issue.pull_request) return null;
    const body = String(issue.body || '');
    const match = body.match(marker);
    if (!match) {
      if (issue.user?.login?.toLowerCase() !== owner || !/^\[珍藏\]\s*/.test(issue.title || '')) return null;
      return parseContent('treasure', 'create', null, false, String(issue.title).replace(/^\[珍藏\]\s*/, ''), body, issue);
    }
    let meta;
    try { meta = JSON.parse(match[1]); } catch { return null; }
    if (!Object.hasOwn(prefixes, meta.kind) || !['create', 'update', 'remove'].includes(meta.action)) return null;
    if (meta.action !== 'create' && !/^(seed|issue|wish)-[a-z0-9-]+$/.test(String(meta.target || ''))) return null;
    if (!String(issue.title || '').startsWith(prefixes[meta.kind])) return null;
    return parseContent(meta.kind, meta.action, meta.target, !!meta.done, String(issue.title).slice(prefixes[meta.kind].length).trim(), body.slice(match[0].length), issue);
  }
  function parseContent(kind, action, target, done, title, body, issue) {
    const images = [];
    function collect(url) {
      try {
        const parsed = new URL(url);
        if ((parsed.hostname === 'github.com' && parsed.pathname.startsWith('/user-attachments/assets/')) || parsed.hostname === 'user-images.githubusercontent.com') images.push(url);
      } catch { /* Ignore malformed image links. */ }
    }
    let text = body.replace(/!\[[^\]]*\]\((https:\/\/[^\s)]+)(?:\s+"[^"]*")?\)/g, (whole, url) => { collect(url); return ''; });
    text = text.replace(/<img\b[^>]*\bsrc=["'](https:\/\/[^"']+)["'][^>]*>/gi, (whole, url) => { collect(url); return ''; }).trim();
    return { kind, action, target, done, title, text, image: images[0] || '', number: issue.number, date: issue.created_at, author: String(issue.user?.login || '').toLowerCase(), association: issue.author_association || '' };
  }
  function reduceIssues(issues, seeds) {
    const result = { treasure: new Map(), memory: new Map(), wish: new Map() };
    for (const [kind, entries] of Object.entries(seeds)) {
      for (const entry of entries) result[kind].set(entry.sharedId, { ...entry, author: owner });
    }
    const ordered = [...issues].sort((a, b) => String(a.created_at).localeCompare(String(b.created_at)) || a.number - b.number);
    for (const raw of ordered) {
      const item = parseIssue(raw);
      if (!item || !item.author) continue;
      const list = result[item.kind];
      if (item.action === 'create') {
        if (item.title) list.set('issue-' + item.number, { ...item, sharedId: 'issue-' + item.number });
      } else if (list.has(item.target)) {
        const previous = list.get(item.target);
        if (item.author !== previous.author && !['OWNER', 'COLLABORATOR'].includes(item.association)) continue;
        if (item.action === 'remove') list.delete(item.target);
        else list.set(item.target, { ...previous, title: item.title || previous.title, text: item.text, image: item.image || previous.image, done: item.done, updated: item.date });
      }
    }
    return Object.fromEntries(Object.entries(result).map(([kind, entries]) => [kind, [...entries.values()]]));
  }
  function issueUrl(repo, kind, action, values) {
    const meta = { kind, action };
    if (action !== 'create') meta.target = values.sharedId;
    if (kind === 'wish') meta.done = !!values.done;
    const title = prefixes[kind] + ' ' + values.title;
    const body = '<!-- love-share:' + JSON.stringify(meta) + ' -->\n\n' + (values.text || '');
    return 'https://github.com/' + repo + '/issues/new?title=' + encodeURIComponent(title) + '&body=' + encodeURIComponent(body);
  }
  const api = { parseIssue, reduceIssues, issueUrl };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  else root.LoveSharedData = api;
})(typeof window === 'undefined' ? globalThis : window);
