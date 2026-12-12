#!/bin/bash
# 检查目录内所有 APK 是否含官方品牌词「飞牛书屋」。
# 命中则输出明细并以非 0 退出；全部干净返回 0。
# 用法：bash check-apk-name.sh <apk目录>
set -u
DIR="${1:-server/bundled-apps}"
PY="${PYTHON:-python}"
if [ ! -d "$DIR" ]; then echo "目录不存在：$DIR" >&2; exit 2; fi

# Windows 版 Python 不认 Git Bash 的 /d/... 路径，先转成 Windows 路径
case "$(uname -s)" in
  MINGW*|MSYS*|CYGWIN*)
    DIR_PY="$(cygpath -w "$DIR" 2>/dev/null || printf '%s' "$DIR")" ;;
  *) DIR_PY="$DIR" ;;
esac

exec "$PY" - "$DIR_PY" <<'PYEOF'
import sys, os, zipfile

OLD = ['飞牛书屋'.encode('utf-8'), '飞牛书屋'.encode('utf-16le')]
NEW = '汗牛书屋'.encode('utf-8')
d = sys.argv[1]
apks = [f for f in sorted(os.listdir(d)) if f.lower().endswith('.apk')]
if not apks:
    print(f'  {d} 下没有 APK，跳过')
    sys.exit(0)

bad = 0
for name in apks:
    p = os.path.join(d, name)
    try:
        z = zipfile.ZipFile(p)
    except Exception as e:
        print(f'  [警告] {name} 不是有效 APK：{e}')
        bad += 1
        continue
    old = new = 0
    hits = []
    for i in z.infolist():
        try:
            blob = z.read(i.filename)
        except Exception:
            continue
        o = sum(blob.count(s) for s in OLD)
        n = blob.count(NEW)
        if o:
            hits.append(f'{i.filename}({o}处)')
        old += o
        new += n
    if old:
        print(f'  [旧名] {name}：残留 {old} 处 -> {", ".join(hits)}')
        bad += 1
    else:
        print(f'  [OK]   {name}：无旧名，新名 {new} 处')

sys.exit(1 if bad else 0)
PYEOF
