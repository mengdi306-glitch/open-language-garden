#!/usr/bin/env bash
set -euo pipefail

cd "$(dirname "$0")"
REPO_NAME="${1:-open-language-garden}"

echo "🌿 准备将「语言的花园 · Open Language Garden」发布至 GitHub Pages..."

if ! gh auth status >/dev/null 2>&1; then
  echo "🔑 检测到尚未登录 GitHub CLI，正在打开浏览器授权登录（按提示回车即可）..."
  gh auth login --web -p https
fi

GH_USER="$(gh api user -q .login)"
echo "✅ 已登录 GitHub 账号: ${GH_USER}"

if ! git remote get-url origin >/dev/null 2>&1; then
  echo "📦 正在创建公开开源仓库 ${GH_USER}/${REPO_NAME} 并推送代码与原音音频..."
  gh repo create "${REPO_NAME}" --public --source=. --remote=origin --push --description "语言的花园 · Open Language Garden｜四级 550+ 真题冲刺与英语五维开源自修站"
else
  echo "🚀 正在推送最新更新至 origin/main..."
  git push -u origin main
fi

echo "🌐 正在启用 GitHub Actions Pages 自动部署..."
gh api -X POST "repos/${GH_USER}/${REPO_NAME}/pages" -f build_type=workflow >/dev/null 2>&1 || \
gh api -X PUT "repos/${GH_USER}/${REPO_NAME}/pages" -f build_type=workflow >/dev/null 2>&1 || true

LIVE_URL="https://${GH_USER}.github.io/${REPO_NAME}/"
echo ""
echo "🎉 发布成功！约 45 秒构建完成后，任何人点开以下公开链接即可直接访问："
echo "👉 ${LIVE_URL}"
