#!/usr/bin/env bash
# 檢查非每日工作流程在 main 的最近一次結果，失敗時開立或補充 Issue。同一次執行只通知一次。
set -euo pipefail
title="排程工作失敗警示"
news=""
seen=$(gh api "repos/$GITHUB_REPOSITORY/issues?state=all&creator=github-actions%5Bbot%5D&per_page=100" \
  --jq ".[] | select(.title == \"$title\") | .number")
known=""
for n in $seen; do
  known+=$(gh issue view "$n" --json body,comments --jq '.body, .comments[].body')$'\n'
done
for w in "$@"; do
  read -r conclusion url < <(gh api "repos/$GITHUB_REPOSITORY/actions/workflows/$w.yml/runs?branch=main&status=completed&per_page=1" \
    --jq '.workflow_runs[0] | "\(.conclusion) \(.html_url)"')
  echo "$w: $conclusion $url"
  case "$conclusion" in failure|timed_out|startup_failure) ;; *) continue ;; esac
  if grep -qF "$url" <<< "$known"; then echo "already reported"; continue; fi
  news+="- $w：$url"$'\n'
done
[ -n "$news" ] || exit 0
body="下列排程最近一次執行失敗，網站沿用先前資料：

$news
處理方式見 docs/maintenance.md「如何查看更新失敗原因」。"
open=$(gh issue list --state open --limit 100 --json number,title --jq "map(select(.title == \"$title\"))[0].number // empty")
if [ -n "$open" ]; then gh issue comment "$open" --body "$body"; else gh issue create --title "$title" --body "$body"; fi
