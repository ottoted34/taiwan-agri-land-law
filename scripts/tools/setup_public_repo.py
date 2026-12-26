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


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--apply", action="store_true", help="confirm changes to the upstream repository")
    apply = parser.parse_args().apply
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
    if not any(r["name"] == title for r in api("/rulesets")):
        changes.append(("/rulesets", "POST", {
            "name": title, "target": "branch", "enforcement": "active",
            "conditions": {"ref_name": {"include": ["refs/heads/main"], "exclude": []}},
            "rules": [{"type": "deletion"}, {"type": "non_fast_forward"}],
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
    if failures:
        raise SystemExit(f"{failures} 項未套用，請核對 GitHub 管理權限。")


if __name__ == "__main__":
    main()
