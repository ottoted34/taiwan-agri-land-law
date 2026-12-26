"""Apply the remaining GitHub settings using an administrator's authenticated gh CLI."""
import argparse
import json
import subprocess

REPO = "repos/ottoted34/taiwan-agri-land-law"
TOPICS = {"taiwan", "agriculture", "land-use", "open-data", "legal-tech", "civic-tech", "govtech"}


def api(path="", method="GET", payload=None):
    cmd = ["gh", "api", REPO + path, "--method", method]
    if payload is not None:
        cmd.extend(["--input", "-"])
    result = subprocess.run(cmd, check=True, input=json.dumps(payload) if payload is not None else None,
                            stdout=subprocess.PIPE, text=True)
    return json.loads(result.stdout) if result.stdout.strip() else {}


PROTECTIONS = {"deletion", "non_fast_forward"}


def protections():
    # Check the rules GitHub actually applies to main, including inherited rules.
    return {r["type"] for r in api("/rules/branches/main")}


def verify():
    repo = api()
    checks = {
        "討論區": repo.get("has_discussions"),
        "簡介與網站": bool(repo.get("description") and repo.get("homepage")),
        "專案主題標籤": TOPICS <= set(repo.get("topics", [])),
        "私人弱點通報": api("/private-vulnerability-reporting")["enabled"],
    }
    rules = protections()
    checks.update({"main 禁止刪除": "deletion" in rules, "main 禁止強制推送": "non_fast_forward" in rules})
    for label, enabled in checks.items():
        print("✓" if enabled else "待處理", label)
    return all(checks.values())


def main():
    parser = argparse.ArgumentParser()
    group = parser.add_mutually_exclusive_group()
    group.add_argument("--apply", action="store_true", help="confirm changes to the upstream repository")
    group.add_argument("--verify", action="store_true", help="read back effective GitHub settings")
    args = parser.parse_args()
    if args.verify:
        if not verify():
            raise SystemExit("仍有未啟用的項目。")
        return
    apply = args.apply
    repo = api()
    patch = {k: v for k, v in {
        "description": "臺灣農地法規函釋知識庫｜農業使用認定、農業設施容許、原文查核、地方表件與離線檢索。非官方開源專案。",
        "homepage": "https://ottoted34.github.io/taiwan-agri-land-law/", "has_discussions": True,
    }.items() if not repo.get(k)}
    changes = []
    if patch:
        changes.append(("", "PATCH", patch))
    topics = set(repo["topics"])
    if TOPICS - topics:
        changes.append(("/topics", "PUT", {"names": sorted(topics | TOPICS)}))
    if not api("/private-vulnerability-reporting")["enabled"]:
        changes.append(("/private-vulnerability-reporting", "PUT", None))
    title = "Preserve main history"
    missing = PROTECTIONS - protections()
    if missing and any(r["name"] == title for r in api("/rulesets?per_page=100")):
        print("已有同名規則，但 main 尚缺", sorted(missing), "，請檢查啟用狀態和適用分支。")
    elif missing:
        changes.append(("/rulesets", "POST", {
            "name": title, "target": "branch", "enforcement": "active",
            "conditions": {"ref_name": {"include": ["refs/heads/main"], "exclude": []}},
            "rules": [{"type": kind} for kind in sorted(missing)],
        }))
    print(REPO, "套用設定" if apply else "預覽設定", len(changes))
    failures = 0
    for path, method, payload in changes:
        print(method, path, payload, flush=True)
        if apply:
            try:
                api(path, method, payload)
            except subprocess.CalledProcessError:
                failures += 1
    if apply and (not verify() or failures):
        raise SystemExit(f"{failures} 筆寫入請求失敗。請核對 GitHub 登入帳號與儲存庫管理授權，勿在議題或訊息中貼上憑證。")


if __name__ == "__main__":
    main()
