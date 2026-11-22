#!/usr/bin/env bash
# 构建前端：源码与配置位于 public/，产物输出到 public/dist（Flask 直接托管）
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/.." && pwd)"
PUBLIC_DIR="$ROOT/public"

cd "$PUBLIC_DIR"
if [ ! -d node_modules ]; then
  pnpm install
fi
pnpm build

echo "[build] 前端产物已输出到 $PUBLIC_DIR/dist"
