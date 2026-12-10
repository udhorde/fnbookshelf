// 内置客户端安装包：把随包发布的 APK 装进数据目录，前端与 APP 自更新直接可用
// 1.9.11：以前 APK 要管理员手动在后台「APP 安装包」里上传，安装完应用等于还没有客户端。
// 现在两个 APK 随 fpk 一起发布（server/bundled-apps/），首次启动自动部署。
// 关键约束：管理员手动上传的更新（版本号更高）优先，不能被内置的旧包覆盖回去。
'use strict';
const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const zlib = require('zlib');

const KINDS = { phone: '手机 / 平板版', tv: 'TV 版' };

// 从 APK 里取出（解压后的）AndroidManifest.xml 二进制。
function extractManifest(buf) {
  const eocd = findEocd(buf);
  if (eocd < 0) return null;
  const cdCount = buf.readUInt16LE(eocd + 10);
  let p = buf.readUInt32LE(eocd + 16);
  for (let i = 0; i < cdCount; i++) {
    if (p + 46 > buf.length || buf.readUInt32LE(p) !== 0x02014b50) break;
    const nameLen = buf.readUInt16LE(p + 28);
    const extraLen = buf.readUInt16LE(p + 30);
    const cmtLen = buf.readUInt16LE(p + 32);
    const method = buf.readUInt16LE(p + 10);
    const csize = buf.readUInt32LE(p + 20);
    const localOff = buf.readUInt32LE(p + 42);
    const name = buf.slice(p + 46, p + 46 + nameLen).toString('latin1');
    if (name === 'AndroidManifest.xml') {
      const lhName = buf.readUInt16LE(localOff + 26);
      const lhExtra = buf.readUInt16LE(localOff + 28);
      const start = localOff + 30 + lhName + lhExtra;
      const raw = buf.slice(start, start + csize);
      return method === 0 ? raw : zlib.inflateRawSync(raw);
    }
    p += 46 + nameLen + extraLen + cmtLen;
  }
  return null;
}

function findEocd(buf) {
  const min = Math.max(0, buf.length - 66000);
  for (let i = buf.length - 22; i >= min; i--) {
    if (buf.readUInt32LE(i) === 0x06054b50) return i;
  }
  return -1;
}

// Android 二进制 XML（AXML）解析：只取 manifest 元素的 versionName / versionCode。
// 结构：文件头(8) → 字符串池 → (资源映射) → 若干 START/END 元素节点。
// 关键点：字符串池的偏移表紧跟在自己的 header 之后（chunkStart+headerSize），
// 字符串数据从（chunkStart+stringsStart）开始，用偏移表里的相对偏移寻址。
function parseAxmlVersion(axml) {
  try {
    if (!axml || axml.length < 32 || axml.readUInt16LE(0) !== 0x0003) return null;
    const cs = 8; // 跳过文件头（8 字节）
    const spHeaderSize = axml.readUInt16LE(cs + 2);
    const spSize = axml.readUInt32LE(cs + 4);
    const strCount = axml.readUInt32LE(cs + 8);
    const flags = axml.readUInt32LE(cs + 16);
    const stringsStart = axml.readUInt32LE(cs + 20);
    const utf8 = (flags & 0x100) !== 0;
    const offTable = cs + spHeaderSize;
    const dataBase = cs + stringsStart;
    const strings = [];
    for (let i = 0; i < strCount; i++) {
      const off = axml.readUInt32LE(offTable + i * 4);
      let q = dataBase + off;
      try {
        if (utf8) {
          let n = axml[q];
          if (n & 0x80) { n = ((n & 0x7f) << 8) | axml[q + 1]; q += 2; } else q += 1;
          strings.push(axml.slice(q, q + n).toString('utf8'));
        } else {
          let n = axml.readUInt16LE(q); q += 2;
          if (n & 0x8000) { n = ((n & 0x7fff) << 16) | axml.readUInt16LE(q); q += 2; }
          strings.push(axml.slice(q, q + n * 2).toString('utf16le'));
        }
      } catch (_) { strings.push(''); }
    }

    const resMap = {}; // 属性名索引 → 资源 id（0x0101021b=versionCode, 0x0101021c=versionName）
    let p = cs + spSize;
    let versionName = '';
    let versionCode = 0;
    while (p + 8 <= axml.length) {
      const type = axml.readUInt16LE(p);
      const hsz = axml.readUInt16LE(p + 2);
      const size = axml.readUInt32LE(p + 4);
      if (!size) break;
      if (type === 0x0180) { // RESOURCE_MAP
        const n = (size - hsz) / 4;
        for (let i = 0; i < n; i++) resMap[i] = axml.readUInt32LE(p + hsz + i * 4);
        p += size; continue;
      }
      if (type === 0x0102) { // START_ELEMENT
        const nameIdx = axml.readUInt32LE(p + hsz + 4);
        const attrStart = axml.readUInt16LE(p + hsz + 8);
        const attrSize = axml.readUInt16LE(p + hsz + 10);
        const attrCount = axml.readUInt16LE(p + hsz + 12);
        const elName = strings[nameIdx] || '';
        if (elName === 'manifest') {
          for (let i = 0; i < attrCount; i++) {
            const a = p + hsz + attrStart + i * attrSize;
            const aNameIdx = axml.readUInt32LE(a + 4);
            const rawIdx = axml.readUInt32LE(a + 8);
            const data = axml.readUInt32LE(a + 16);
            const resId = resMap[aNameIdx] || 0;
            const nm = strings[aNameIdx] || '';
            if (resId === 0x0101021c || nm === 'versionName') {
              versionName = rawIdx !== 0xffffffff ? (strings[rawIdx] || '') : versionName;
            }
            if (resId === 0x0101021b || nm === 'versionCode') {
              versionCode = data || versionCode;
            }
          }
          break;
        }
      }
      p += size;
    }
    return (versionName || versionCode) ? { ver: versionName, code: versionCode } : null;
  } catch (_) { return null; }
}

function readApkVersion(buf) {
  try {
    const axml = extractManifest(buf);
    if (!axml) return null;
    return parseAxmlVersion(axml);
  } catch (_) { return null; }
}

function md5(buf) { return crypto.createHash('md5').update(buf).digest('hex'); }

// 文件名兜底：phone-1.9.8.apk / fnbookshelf-android-tv-1.9.8.apk → 1.9.8
function verFromName(name) {
  const m = String(name || '').match(/(\d+\.\d+(?:\.\d+)?)/);
  return m ? m[1] : '';
}
function codeFromVer(ver) {
  const m = String(ver || '').match(/^(\d+)\.(\d+)\.(\d+)/);
  return m ? (Number(m[1]) * 10000 + Number(m[2]) * 100 + Number(m[3])) : 0;
}

// 部署内置包到 dataDir/app，并按需登记到 settings.app
// 返回 { deployed: [...], skipped: [...] }
function deployBundledApps({ store, log, appDir, bundledDir }) {
  const out = { deployed: [], skipped: [] };
  const src = bundledDir || path.join(__dirname, '..', 'bundled-apps');
  let files = [];
  try { files = fs.readdirSync(src); } catch (_) { return out; }
  const s = store.data.settings;
  if (!s.app || typeof s.app !== 'object') s.app = { basePath: '/fnbookshelf', phone: null, tv: null };
  let changed = false;

  for (const kind of Object.keys(KINDS)) {
    const f = files.find(x => new RegExp(`^${kind}-.*\\.apk$`, 'i').test(x));
    if (!f) continue;
    const full = path.join(src, f);
    let buf;
    try { buf = fs.readFileSync(full); } catch (_) { continue; }
    if (buf.length < 8192 || buf.slice(0, 2).toString('latin1') !== 'PK') continue;

    const meta = readApkVersion(buf) || {};
    let ver = String(meta.ver || '').replace(/[^\d.]/g, '').slice(0, 20);
    if (!ver) ver = verFromName(f);
    if (!ver) ver = '0.0.0';
    let code = Number(meta.code) || 0;
    if (!code) code = codeFromVer(ver);
    const cur = s.app[kind];

    // 已登记且版本更高（管理员上传过更新）→ 不动
    if (cur && cur.code && code && cur.code > code) {
      out.skipped.push({ kind, reason: '已有更新版本 ' + cur.ver, curCode: cur.code, bundleCode: code });
      continue;
    }
    const target = path.join(appDir, f);
    const exists = fs.existsSync(target);
    if (!exists) {
      try {
        fs.mkdirSync(appDir, { recursive: true });
        fs.writeFileSync(target, buf);
      } catch (e) {
        if (log) log.warn('app', `内置 ${KINDS[kind]} 安装包写入失败：${e.message}`);
        out.skipped.push({ kind, reason: '写入失败：' + e.message });
        continue;
      }
    }
    const prevAt = cur && cur.at && cur.file === f ? cur.at : Date.now();
    s.app[kind] = { ver, code, size: buf.length, at: prevAt, file: f, name: f, md5: md5(buf), bundled: true };
    // 管理员上传的旧文件清掉，免得数据目录堆 APK
    if (cur && cur.file && cur.file !== f) {
      try { fs.unlinkSync(path.join(appDir, cur.file)); } catch (_) {}
    }
    changed = true;
    out.deployed.push({ kind, ver, code, size: buf.length, file: f });
    if (log) log.info('app', `已内置 ${KINDS[kind]} 安装包 v${ver}（${code}）`);
  }
  if (changed && store.save) store.save();
  return out;
}

module.exports = { deployBundledApps, readApkVersion, extractManifest, parseAxmlVersion, KINDS };
