// Shared photo service. Run with Node.js 20 or newer.
const http = require('node:http');
const fs = require('node:fs/promises');
const path = require('node:path');
const { randomUUID } = require('node:crypto');

const root = path.resolve(__dirname, '..');
const storagePath = process.env.MEMORY_DATA_DIR || process.env.RAILWAY_VOLUME_MOUNT_PATH;
const dataDir = path.resolve(storagePath || path.join(__dirname, 'data'));
const imageDir = path.join(dataDir, 'photos');
const indexFile = path.join(dataDir, 'entries.jsonl');
const maxPhoto = 12 * 1024 * 1024;
const types = new Map([
  ['image/jpeg', 'jpg'], ['image/png', 'png'], ['image/webp', 'webp'],
  ['image/gif', 'gif'], ['image/heic', 'heic'], ['image/heif', 'heif']
]);
const mime = new Map([...types].map(([type, ext]) => [ext, type]));
const staticTypes = new Map([
  ['.html', 'text/html; charset=utf-8'], ['.js', 'text/javascript; charset=utf-8'],
  ['.css', 'text/css; charset=utf-8'], ['.jpg', 'image/jpeg'], ['.jpeg', 'image/jpeg'],
  ['.png', 'image/png'], ['.webp', 'image/webp'], ['.gif', 'image/gif']
]);
let entries = [];
let writes = Promise.resolve();
let staticFiles = new Map();
function json(res, status, value) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}
function change(task) {
  const operation = writes.then(task);
  writes = operation.catch(() => {});
  return operation;
}
async function saveIndex(next) {
  await fs.appendFile(indexFile, JSON.stringify(next[next.length - 1]) + '\n', 'utf8');
  entries = next;
}
async function readBody(req, limit) {
  const chunks = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > limit) throw Object.assign(new Error('文件过大'), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function matchesImage(bytes, type) {
  if (type === 'image/jpeg') return bytes.length > 3 && bytes[0] === 255 && bytes[1] === 216 && bytes[2] === 255;
  if (type === 'image/png') return bytes.subarray(0, 8).equals(Buffer.from([137,80,78,71,13,10,26,10]));
  if (type === 'image/gif') return /^GIF8[79]a/.test(bytes.subarray(0, 6).toString('ascii'));
  if (type === 'image/webp') return bytes.subarray(0, 4).toString('ascii') === 'RIFF' && bytes.subarray(8, 12).toString('ascii') === 'WEBP';
  if (type === 'image/heic' || type === 'image/heif') return bytes.subarray(4, 8).toString('ascii') === 'ftyp' && /^(heic|heix|hevc|hevx|mif1|msf1|heif)$/.test(bytes.subarray(8, 12).toString('ascii'));
  return false;
}
async function handle(req, res) {
  const url = new URL(req.url, 'http://localhost');
  const pathname = url.pathname;
  if (req.method === 'GET' && pathname === '/api/info') return json(res, 200, { service: 'our-memories-photos', version: 1 });
  if (req.method === 'GET' && pathname === '/api/entries') return json(res, 200, [...entries].reverse());
  if (req.method === 'GET' && pathname === '/api/photos') return json(res, 200, [...entries].reverse().filter(entry => entry.ext));
  if (req.method === 'POST' && pathname === '/api/entries') {
    const input = JSON.parse((await readBody(req, 16384)).toString('utf8'));
    if (!['memory', 'treasure', 'wish', 'edit'].includes(input.kind) ||
        typeof input.title !== 'string' || !input.title.trim()) return json(res, 400, { error: '请填写标题' });
    if (input.kind === 'edit' && (!['memory', 'treasure', 'wish'].includes(input.targetKind) ||
        !/^(seed|wish|issue|photo|entry)-[a-z0-9-]+$/.test(String(input.target || ''))))
      return json(res, 400, { error: '找不到要修改的内容' });
    const item = {
      id: randomUUID(), kind: input.kind, title: input.title.trim().slice(0, 80),
      text: String(input.text || '').trim().slice(0, 2000), done: !!input.done,
      target: input.kind === 'edit' ? input.target : undefined,
      targetKind: input.kind === 'edit' ? input.targetKind : undefined,
      removed: input.kind === 'edit' && !!input.removed,
      createdAt: new Date().toISOString()
    };
    await change(() => saveIndex([...entries, item]));
    return json(res, 201, item);
  }
  if (req.method === 'POST' && pathname === '/api/photos') {
    const contentType = req.headers['content-type'] || '';
    if (!contentType.startsWith('multipart/form-data;')) return json(res, 400, { error: '请选择照片' });
    const body = await readBody(req, maxPhoto + 65536);
    const form = await new Request('http://localhost/api/photos', { method: 'POST', headers: { 'content-type': contentType }, body }).formData();
    const file = form.get('photo');
    if (!file || typeof file.arrayBuffer !== 'function' || file.size > maxPhoto || !types.has(file.type)) return json(res, 400, { error: '请选择不超过 12 MB 的图片' });
    const bytes = Buffer.from(await file.arrayBuffer());
    if (!matchesImage(bytes, file.type)) return json(res, 400, { error: '无法识别图片格式' });
    const id = randomUUID(), ext = types.get(file.type);
    const item = {
      id, kind: form.get('kind') === 'memory' ? 'memory' : 'treasure',
      title: String(form.get('title') || file.name || '新照片').trim().slice(0, 80),
      text: String(form.get('text') || '').trim().slice(0, 2000),
      createdAt: new Date().toISOString(), ext
    };
    await change(async () => {
      await fs.writeFile(path.join(imageDir, id + '.' + ext), bytes);
      await saveIndex([...entries, item]);
    });
    return json(res, 201, item);
  }
  const photo = /^\/api\/photos\/([a-f0-9-]{36})(\/image)?$/.exec(pathname);
  if (photo) {
    const item = entries.find(entry => entry.id === photo[1]);
    if (!item) return json(res, 404, { error: '照片不存在' });
    if (req.method === 'GET' && photo[2]) {
      const bytes = await fs.readFile(path.join(imageDir, item.id + '.' + item.ext));
      res.writeHead(200, { 'Content-Type': mime.get(item.ext), 'Cache-Control': 'public, max-age=86400' });
      return res.end(bytes);
    }
  }
  if (pathname.startsWith('/api/')) return json(res, 404, { error: '未找到' });
  if (req.method === 'GET' || req.method === 'HEAD') {
    if (pathname === '/direct-upload.js') {
      const bytes = await fs.readFile(path.join(__dirname, 'direct-upload.js'));
      res.writeHead(200, { 'Content-Type': 'text/javascript; charset=utf-8' });
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    }
    const name = pathname === '/' ? 'index.html' : decodeURIComponent(pathname.slice(1));
    if (staticFiles.has(name)) {
      const file = staticFiles.get(name);
      let bytes = await fs.readFile(path.join(root, name));
      if (name === 'index.html') {
        bytes = Buffer.from(bytes.toString('utf8')
          .replace('<script src="shared-ui.js"></script>', '<script src="direct-upload.js"></script>')
          .replace('记录、珍藏和心愿通过 GitHub 共享。提交后其他设备也能看到。内容公开，照片需在 GitHub 页面附上。', '直接选择照片并发布，其他设备刷新后即可看到。')
          .replace('请在 GitHub 登录并提交。提交后会同步到所有设备，内容公开可见。', '选择照片并发布，内容保存在共享服务器。')
          .replace('照片可在下一步的 GitHub 页面附上。', '可直接选择手机照片。')
          .replaceAll('前往 GitHub 发布', '发布')
          .replace('修改心愿状态后，请在 GitHub 提交。共同修改原有内容需要仓库协作者身份。', '心愿状态会同步到共享服务器。')
          .replace('管理珍藏和查看访问统计', '查看共享内容和访问统计')
          .replace('GitHub 珍藏管理 ↗', '历史 GitHub 记录 ↗')
          .replace('共享内容公开可见。修改原有内容需要仓库协作者身份，自己发布的内容也可自行修改。', '共享内容保存在服务器。')
          .replace('下一步会打开 GitHub。你可以在那里附上照片并提交。提交后内容公开，通常稍后即可在这里看到。', '选择照片后发布，即可在其他设备查看。')
          , 'utf8');
      }
      res.writeHead(200, { 'Content-Type': file });
      return res.end(req.method === 'HEAD' ? undefined : bytes);
    }
  }
  json(res, 404, { error: '未找到' });
}
async function start() {
  const onRailway = process.env.RAILWAY_PROJECT_ID || process.env.RAILWAY_SERVICE_ID ||
    process.env.RAILWAY_ENVIRONMENT_ID || process.env.RAILWAY_ENVIRONMENT_NAME || process.env.RAILWAY_ENVIRONMENT;
  if (onRailway && !storagePath) {
    throw new Error('请先为服务挂载持久卷，或设置 MEMORY_DATA_DIR 指向持久目录');
  }
  await fs.mkdir(imageDir, { recursive: true });
  try { entries = (await fs.readFile(indexFile, 'utf8')).split('\n').filter(Boolean).map(line => JSON.parse(line)); }
  catch (error) { if (error.code !== 'ENOENT') throw error; }
  for (const name of await fs.readdir(root)) {
    const type = staticTypes.get(path.extname(name).toLowerCase());
    if (type) staticFiles.set(name, type);
  }
  const server = http.createServer((req, res) => {
    handle(req, res).catch(error => {
      console.error(error);
      if (!res.headersSent) json(res, error.status || 500, { error: error.status ? error.message : '操作失败，请稍后重试' });
      else res.end();
    });
  });
  server.listen(Number(process.env.PORT || 3000), process.env.HOST || '0.0.0.0', () => {
    const address = server.address();
    console.log('Photo site listening on port ' + address.port);
  });
  return server;
}
if (require.main === module) start().catch(error => { console.error(error.message); process.exitCode = 1; });
module.exports = { start };
