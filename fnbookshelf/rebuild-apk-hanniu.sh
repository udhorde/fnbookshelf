#!/bin/bash
# 为「签名版」重建内置 APK：飞牛书屋 → 汗牛书屋（仅改名，不改功能）
#
# 背景：开发者平台审核驳回——应用及内置客户端不得含官方品牌词「飞牛」。
# 签名包（提交飞牛开发者平台）里的两个内置 APK 必须是改名后的版本；
# GitHub 未签名包仍用 android/out 的原包，构建与源码都不受影响。
#
# 做法：把 android 源码复制到临时目录 → 文本文件批量改名 → 调原工具链编译 →
# 产物落到 signed-overlay/bundled-apps/。android/ 与 android/out/ 完全不改。
#
# 用法：
#   bash rebuild-apk-hanniu.sh            # 用 android/build.sh 里的 VERSION/VCODE
#   VERSION=1.9.9 VCODE=10909 bash rebuild-apk-hanniu.sh
set -e
ROOT="$(cd "$(dirname "$0")" && pwd)"
ANDROID="$(cd "$ROOT/../android" && pwd)"
WORK="$ROOT/../.workbuddy/tmp/android-hanniu"
OUTDIR="$ROOT/signed-overlay/bundled-apps"

[ -d "$ANDROID/src" ] || { echo "错误：找不到 android 源码目录 $ANDROID" >&2; exit 1; }
[ -f "$ANDROID/keystore/fnb.jks" ] || { echo "错误：缺少 Android 签名密钥（升级包必须与旧包同一把）" >&2; exit 1; }

# 版本默认沿用 android/build.sh 的设置，保证与未签名包内的客户端版本一致
if [ -z "${VERSION:-}" ]; then
  VERSION="$(sed -n 's/^VERSION="\(.*\)"/\1/p' "$ANDROID/build.sh" | head -n1)"
fi
if [ -z "${VCODE:-}" ]; then
  VCODE="$(sed -n 's/^VCODE="\(.*\)"/\1/p' "$ANDROID/build.sh" | head -n1)"
fi
[ -n "$VERSION" ] && [ -n "$VCODE" ] || { echo "错误：无法确定 VERSION/VCODE" >&2; exit 1; }
echo "目标版本：$VERSION（$VCODE）"

echo "[1/4] 复制源码到临时目录"
rm -rf "$WORK"
mkdir -p "$WORK"
( cd "$ANDROID" && cp -r src res-common res-phone res-tv assets-common assets-phone assets-tv \
    AndroidManifest-phone.xml AndroidManifest-tv.xml "$WORK/" )

echo "[2/4] 改名：飞牛书屋 → 汗牛书屋"
_cnt=0
while IFS= read -r _f; do
  [ -n "$_f" ] || continue
  sed -i 's/飞牛书屋/汗牛书屋/g' "$_f"
  _cnt=$((_cnt + 1))
done < <(find "$WORK" -type f \( -name '*.java' -o -name '*.xml' -o -name '*.html' -o -name '*.js' \) \
          -exec grep -l "飞牛书屋" {} + 2>/dev/null)
echo "  已处理 ${_cnt} 个文件"
if find "$WORK" -type f \( -name '*.java' -o -name '*.xml' -o -name '*.html' -o -name '*.js' \) \
     -exec grep -l "飞牛书屋" {} + 2>/dev/null | grep -q .; then
  echo "错误：临时目录仍有旧名" >&2; exit 1
fi

echo "[3/4] 生成本地构建脚本（工具链/密钥指向原 android 目录）"
ANDROID_W="$ANDROID"
sed -e "s|^VERSION=\".*\"|VERSION=\"$VERSION\"|" \
    -e "s|^VCODE=\".*\"|VCODE=\"$VCODE\"|" \
    -e "s|\$ROOT/tools|$ANDROID_W/tools|g" \
    -e "s|\$ROOT/keystore|$ANDROID_W/keystore|g" \
    "$ANDROID/build.sh" > "$WORK/build-local.sh"
# 自检：$ROOT 是临时目录，凡是工具链/密钥路径都不能再指向它
if grep -n '\$ROOT/\(tools\|keystore\)' "$WORK/build-local.sh" | grep -q .; then
  echo "错误：生成的构建脚本仍指向临时目录" >&2
  grep -n '\$ROOT/\(tools\|keystore\)' "$WORK/build-local.sh" >&2
  exit 1
fi
grep -n '^TOOLS=\|^KS=\|^KS_PASS_FILE=\|adddex.py' "$WORK/build-local.sh"
( cd "$WORK" && bash build-local.sh )

echo "[4/4] 收起产物到 signed-overlay/bundled-apps"
mkdir -p "$OUTDIR"
rm -f "$OUTDIR"/*.apk 2>/dev/null || true
for kind in phone tv; do
  src="$WORK/out/fnbookshelf-android-${kind}-${VERSION}.apk"
  [ -f "$src" ] || { echo "错误：未生成 ${kind} APK" >&2; exit 1; }
  cp "$src" "$OUTDIR/${kind}-${VERSION}-hn.apk"
  echo "  -> signed-overlay/bundled-apps/${kind}-${VERSION}-hn.apk"
done

echo "校验品牌词："
PYTHON="${PYTHON:-python}" bash "$ROOT/check-apk-name.sh" "$OUTDIR"

echo
echo "完成。之后运行 bash build-signed.sh，签名包会自动内置这批改名后的 APK。"