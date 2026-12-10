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

echo "[1/4] 清理构建目录"
rm -rf "$BUILD"
mkdir -p "$STAGE" "$TARGET" "$BUILD/node-extract"

echo "[2/4] 展开并裁剪 Node 运行时（剔除 npm/头文件/文档/断链软链接）"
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

echo "[3/4] 铺应用文件 + 内置 APK 到 fnpack 源码布局"
cp -r "$ROOT/appsrc/server" "$TARGET/server"
cp -r "$ROOT/appsrc/www" "$TARGET/www"
rm -rf "$TARGET/server/data" "$TARGET/server/testdata"
cp -r "$ROOT/ui" "$TARGET/ui"
ANDROID_OUT="$ROOT/../android/out"
mkdir -p "$TARGET/server/bundled-apps"
for kind in phone tv; do
  _src="$(ls -1 "$ANDROID_OUT"/fnbookshelf-android-${kind}-*.apk 2>/dev/null | sort -V | tail -1)"
  [ -n "$_src" ] && [ -f "$_src" ] || { echo "  警告：未找到 ${kind} APK" >&2; continue; }
  _ver="$(basename "$_src" | sed -E 's/.*-([0-9]+\.[0-9]+(\.[0-9]+)?)\.apk$/\1/')"
  cp "$_src" "$TARGET/server/bundled-apps/${kind}-${_ver}.apk"
  echo "  内置 ${kind} APK → bundled-apps/${kind}-${_ver}.apk"
done
# fnpack 源码布局：app/ 内放 target 内容，外层放 manifest/cmd/config/wizard/ui/图标
mkdir -p "$STAGE/app"
cp -r "$TARGET/node" "$TARGET/server" "$TARGET/www" "$TARGET/ui" "$STAGE/app/"
cp "$ROOT/manifest" "$ROOT/ICON.PNG" "$ROOT/ICON_256.PNG" "$STAGE/"
cp -r "$ROOT/cmd" "$ROOT/config" "$ROOT/wizard" "$ROOT/ui" "$STAGE/"
chmod +x "$STAGE"/cmd/* 2>/dev/null || true

echo "[4/4] fnpack 签名打包（证书：$CERT）"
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
