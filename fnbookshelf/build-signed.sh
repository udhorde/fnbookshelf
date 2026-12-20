#!/bin/bash
# 飞牛书屋 —— 用「飞牛开发者证书」签名打包（提交应用审核用）
#
# 前置：
#   1) 本地已有 developer.key（私钥，绝不能外泄）与 developer.csr（已上传平台）
#   2) 平台签发后下载到 developer.crt
#
# 用法：
#   bash build-signed.sh                 # 默认读 ./developer.crt
#   bash build-signed.sh path/to/dev.crt # 指定证书
#
# 产物：fnbookshelf_<ver>_x86.signed.fpk（已签名，可直接在开发者中心提交审核）
# 注意与 build.sh 的未签名包 fnbookshelf_<ver>_x86.fpk 分开命名，两者互不覆盖。
#
# 【签名版专属改名】开发者平台审核要求：应用主名称/display_name/桌面入口 title
# 不得包含官方品牌词「飞牛」。因此本脚本在打包前对「暂存副本」做一次品牌替换
# （飞牛书屋 → 汗牛书屋），只影响签名包；build.sh 的 GitHub 包与仓库源码不变。
#
# 说明：fnpack 需要「应用源码目录」布局（app/ 里含 server www ui node，外层放
# manifest / cmd / config / wizard / ICON），由它自己打 app.tgz 并签名。这里先把
# 与 build.sh 相同的裁剪后的运行时与应用文件铺进 build/fnpack-app/，再调 fnpack。
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
VERSION="$(sed -n 's/^VERSION="\(.*\)"/\1/p' "$ROOT/build.sh" | head -n1)"
[ -n "$VERSION" ] || VERSION="$(awk -F= '/^version=/{print $2}' "$ROOT/manifest")"
CERT="${1:-$ROOT/developer.crt}"
KEY="$ROOT/developer.key"
FN_PACK="${FN_PACK:-$ROOT/../.workbuddy/tmp/fnpack/f-1.3.4.exe}"

[ -f "$KEY" ]  || { echo "错误：缺少私钥 $KEY（应已在生成 CSR 时创建）" >&2; exit 1; }
[ -f "$CERT" ] || { echo "错误：缺少平台签发的证书 $CERT。请先上传 developer.csr，签发后下载 developer.crt" >&2; exit 1; }
[ -x "$FN_PACK" ] || { echo "错误：找不到 fnpack：$FN_PACK" >&2; exit 1; }
# fnpack 在 Windows 上需要 %AppData%（Git Bash 默认不导出）
export APPDATA="${APPDATA:-C:\\Users\\$USERNAME\\AppData\\Roaming}"
export LOCALAPPDATA="${LOCALAPPDATA:-C:\\Users\\$USERNAME\\AppData\\Local}"

BUILD="$ROOT/build"
STAGE="$BUILD/fnpack-app"
TARGET="$BUILD/target"
NODE_TAR="$ROOT/appsrc/node-runtime/node.tar.gz"

echo "[1/5] 清理构建目录"
rm -rf "$BUILD"
mkdir -p "$STAGE" "$TARGET" "$BUILD/node-extract"

# 签名版内置 APK 需为改名后的版本；缺失（如换机器、仓库未带产物）就先重建。
# signed-overlay 是构建产物、不进仓库，因此这里做一次自动补齐。
OVERLAY_APK="$ROOT/signed-overlay/bundled-apps"
if ! ls "$OVERLAY_APK"/phone-*.apk >/dev/null 2>&1 || ! ls "$OVERLAY_APK"/tv-*.apk >/dev/null 2>&1; then
  echo "  签名版内置 APK 缺失，先重建（汗牛书屋版）…"
  bash "$ROOT/rebuild-apk-hanniu.sh" >/dev/null || {
    echo "错误：重建内置 APK 失败，请手工运行 bash rebuild-apk-hanniu.sh 查看原因" >&2; exit 1; }
fi

echo "[2/5] 展开并裁剪 Node 运行时（剔除 npm/头文件/文档/断链软链接）"
tar -xf "$NODE_TAR" -C "$BUILD/node-extract" \
  --exclude='*/include' --exclude='*/include/*' \
  --exclude='*/lib/node_modules' --exclude='*/lib/node_modules/*' \
  --exclude='*/share/man' --exclude='*/share/man/*' \
  --exclude='*/share/doc' --exclude='*/share/doc/*' \
  --exclude='*/CHANGELOG.md' \
  --exclude='*/bin/npm' --exclude='*/bin/npx' --exclude='*/bin/corepack' \
  --exclude='*/bin/yarn' --exclude='*/bin/yarnpkg' --exclude='*/bin/pnpx'
mv "$BUILD/node-extract"/node-v*-linux-* "$TARGET/node"
while IFS= read -r _link; do
  [ -n "$_link" ] || continue
  [ -e "$_link" ] && continue
  rm -f "$_link"
done < <(find "$TARGET" -type l 2>/dev/null)

echo "[3/5] 铺应用文件 + 内置 APK 到 fnpack 源码布局"
cp -r "$ROOT/appsrc/server" "$TARGET/server"
cp -r "$ROOT/appsrc/www" "$TARGET/www"
rm -rf "$TARGET/server/data" "$TARGET/server/testdata"
cp -r "$ROOT/ui" "$TARGET/ui"
ANDROID_OUT="$ROOT/../android/out"
# OVERLAY_APK 已在步骤 1 定义
mkdir -p "$TARGET/server/bundled-apps"
for kind in phone tv; do
  # 优先用 signed-overlay 里改名后的包；没有才回落到 android/out（那时会触发后面的改名检查）
  _src="$(ls -1 "$OVERLAY_APK"/${kind}-*.apk 2>/dev/null | sort -V | tail -1)"
  if [ -n "$_src" ]; then
    _ver="$(basename "$_src" | sed -E 's/.*-([0-9]+\.[0-9]+(\.[0-9]+)?)(-hn)?\.apk$/\1/')"
    _dst="$TARGET/server/bundled-apps/${kind}-${_ver}.apk"
    cp "$_src" "$_dst"
    echo "  内置 ${kind} APK（汗牛书屋版）→ bundled-apps/${kind}-${_ver}.apk"
    continue
  fi
  _src="$(ls -1 "$ANDROID_OUT"/fnbookshelf-android-${kind}-*.apk 2>/dev/null | sort -V | tail -1)"
  [ -n "$_src" ] && [ -f "$_src" ] || { echo "  警告：未找到 ${kind} APK" >&2; continue; }
  _ver="$(basename "$_src" | sed -E 's/.*-([0-9]+\.[0-9]+(\.[0-9]+)?)\.apk$/\1/')"
  cp "$_src" "$TARGET/server/bundled-apps/${kind}-${_ver}.apk"
  echo "  警告：${kind} 使用了未改名的 APK，审核可能因品牌词驳回" >&2
done
# fnpack 源码布局：app/ 内放 target 内容，外层放 manifest/cmd/config/wizard/ui/图标
mkdir -p "$STAGE/app"
cp -r "$TARGET/node" "$TARGET/server" "$TARGET/www" "$TARGET/ui" "$STAGE/app/"
cp "$ROOT/manifest" "$ROOT/ICON.PNG" "$ROOT/ICON_256.PNG" "$STAGE/"
cp -r "$ROOT/cmd" "$ROOT/config" "$ROOT/wizard" "$ROOT/ui" "$STAGE/"
chmod +x "$STAGE"/cmd/* 2>/dev/null || true

# ── 签名版专属改名：飞牛书屋 → 汗牛书屋 ──────────────────────────────
# 只改 $STAGE 这份暂存副本，源码和 build.sh 的 GitHub 包不受影响。
# 覆盖范围：manifest 的 display_name/desc、ui/config 的桌面入口 title、
# cmd/* 里写入桌面入口的 title 与进程名文案、wizard/* 的向导标题，
# 以及 app/ 内的页面标题、侧栏品牌、默认站点名、邮件发件人。
# 不改：appname（fnbookshelf，路径与进程识别依赖它）、node 运行时、内置 APK。
echo "[4/5] 签名版专属改名：飞牛书屋 → 汗牛书屋"
# 只扫文本类文件：跳过 node 运行时、node_modules 与内置 APK/图片
# （改 APK 二进制会破坏其 ZIP CRC 与自身签名）
_targets() {
  find "$STAGE" -type f \
    ! -path "$STAGE/app/node/*" \
    ! -path "$STAGE/app/server/node_modules/*" \
    ! -name '*.apk' ! -name '*.png' ! -name '*.PNG' \
    ! -name '*.jpg' ! -name '*.jpeg' ! -name '*.gif' \
    ! -name '*.woff' ! -name '*.woff2' ! -name '*.ttf' \
    -print0 2>/dev/null
}
_hit=$(mktemp)
_pat="飞牛书屋"
# 注意：不能用 `| xargs grep` —— 某些 shell 环境变量体积超过 xargs 的 exec 上限时，
# xargs 会静默失败（报 environment is too large for exec），导致一个文件都没改却「复查通过」。
while IFS= read -r -d '' _f; do
  [ -f "$_f" ] || continue
  if grep -q "$_pat" "$_f" 2>/dev/null; then printf '%s\n' "$_f" >> "$_hit"; fi
done < <(_targets)
_n=$(wc -l < "$_hit" 2>/dev/null | tr -d ' ')
[ -n "$_n" ] || _n=0
if [ "$_n" -gt 0 ]; then
  while IFS= read -r _f; do
    [ -n "$_f" ] || continue
    [ -f "$_f" ] || continue
    sed -i 's/飞牛书屋/汗牛书屋/g' "$_f"
  done < "$_hit"
  echo "  已处理 ${_n} 个文件"
fi
rm -f "$_hit" 2>/dev/null
# 复查：文本类文件里不允许再出现旧名（appname=fnbookshelf 不受影响）
_left=0
while IFS= read -r -d '' _f; do
  [ -f "$_f" ] || continue
  if grep -q "$_pat" "$_f" 2>/dev/null; then _left=$((_left + 1)); fi
done < <(_targets)
[ "$_left" -eq 0 ] || { echo "  错误：仍有 ${_left} 个文件残留旧名" >&2; exit 1; }
echo "  复查通过：暂存目录内无「飞牛书屋」残留"

# 内置 APK 也必须已改名（APK 是二进制，不能就地替换，只能确认来源是 signed-overlay）
echo "  检查内置 APK 品牌词…"
if ! "$ROOT/check-apk-name.sh" "$STAGE/app/server/bundled-apps"; then
  echo "  错误：内置 APK 仍含「飞牛书屋」。请先运行：bash rebuild-apk-hanniu.sh" >&2
  exit 1
fi

echo "[5/5] fnpack 签名打包（证书：$CERT）"
# fnpack 是 Go 程序，不认 Git Bash 的 /d/... 路径（会被当成 D:\d\... 而报「找不到路径」），
# 传参前一律转成 Windows 路径（cygpath -w）。
winpath() { cygpath -w "$1" 2>/dev/null || printf '%s' "$1"; }
( cd "$ROOT" && "$FN_PACK" build --key "$(winpath "$KEY")" --cert "$(winpath "$CERT")" -d "$(winpath "$STAGE")" )
# fnpack 默认把 fnbookshelf.fpk 输出到当前工作目录
OUT_SRC="$ROOT/fnbookshelf.fpk"
OUT="$ROOT/fnbookshelf_${VERSION}_x86.signed.fpk"
if [ -f "$OUT_SRC" ]; then mv -f "$OUT_SRC" "$OUT"; fi
rm -rf "$BUILD" 2>/dev/null || true

if [ -f "$OUT" ]; then
  echo "完成（已签名）: $OUT ($(du -h "$OUT" | cut -f1))"
else
  echo "错误：未生成签名包，请检查 fnpack 输出" >&2
  exit 1
fi
