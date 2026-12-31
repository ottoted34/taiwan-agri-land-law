# Township Agriculture Toolkit (Taiwan)

Formerly "Taiwan Agricultural Land Law and Interpretation Database". A helper site for township agriculture staff.

[繁體中文](README.md) · [Website](https://ottoted34.github.io/taiwan-agri-land-law/) · [JSON API](https://ottoted34.github.io/taiwan-agri-land-law/data/api/v1/index.json) · [Downloads](https://github.com/ottoted34/taiwan-agri-land-law/releases/latest)

[![Tests](https://github.com/ottoted34/taiwan-agri-land-law/actions/workflows/tests.yml/badge.svg)](https://github.com/ottoted34/taiwan-agri-land-law/actions/workflows/tests.yml)
[![Code: MIT](https://img.shields.io/badge/code-MIT-245a3a)](LICENSE)

A free, open source search tool and dataset for the rules that decide what can be built on farmland in Taiwan. It is written for township and county officers who review applications, and for farmers who want to understand a decision.

This is an independent project, not a government website. The interface and source texts are in Traditional Chinese.

## The problem

Whether a farmer may build a storage shed, sell a farmhouse or claim a tax exemption depends on three kinds of text: statutes, facility tables published only as PDF, and thousands of agency letters that interpret both. They sit on separate government websites. A letter does not say that it was later withdrawn, or that the article it relies on has since been amended.

## What this project adds

| Feature | How it works |
|---|---|
| One search across all sources | Finds statutes and letters by plain question, document number, article or date, including ROC calendar dates |
| Validity signals | Links each letter to later letters and amendments that may affect it. The software never declares a letter valid or invalid |
| Facility tables as text | The five permit tables, extracted from the official PDFs and compared character by character between two extraction tools |
| Answers with evidence | 20 common questions, each quoting the exact provision. A question is flagged when its source changes |
| Amendment comparison | Shows earlier and current versions side by side where both full texts are held |

As of 31 December 2026 the database holds 52 laws and regulations (1,639 articles), 4,148 agency letters and course excerpts, and 233 law versions. Municipal rules cover Taichung, Tainan and Kaohsiung.

### Casework tools

[Work overview](https://ottoted34.github.io/taiwan-agri-land-law/#/work) lists 18 township agriculture duties with the matching tools, laws and searches. The tools cover review worksheets, facility coverage calculation, parcel overlay and measurement on official aerial imagery, site photo records, and disaster survey lists. Case content stays in the browser tab and is never uploaded. Use fictional cases while the tools are on trial.

## Reuse the data

No account or API key is needed.

- **JSON API**: static files with a [published schema](https://ottoted34.github.io/taiwan-agri-land-law/data/api/v1/letters.schema.json), starting from the [index](https://ottoted34.github.io/taiwan-agri-land-law/data/api/v1/index.json).
- **Bulk download**: `agri-json.zip` in the [latest release](https://github.com/ottoted34/taiwan-agri-land-law/releases/latest).
- **Offline and intranet use**: `agri-offline.zip` opens from a folder with no server, for offices with restricted networks.

Code is MIT licensed. Data rights differ by source and are listed in [docs/data-licenses.md](docs/data-licenses.md) (Chinese).

## How it stays reliable

- Sources are checked daily and compared in full weekly. If a source fails or returns unexpected data, the previous version is kept.
- Every record is a JSON file in git, so each change can be reviewed and reverted.
- Official links, automatic matches and human review are labelled separately. A human finding on validity needs two different reviewers and a government source.
- Records with personal contact details are excluded at collection.
- Tests cover parsing, sync failures, validity rules, quotation accuracy and search.

## How it is built

Python collectors write versioned JSON. A build step produces static files for a React site on GitHub Pages. There is no server or database, so hosting costs nothing. See [docs/architecture.md](docs/architecture.md) (Chinese).

```bash
pip install -r requirements.txt
python -m pytest tests
(cd scripts && python -m agrilaw.cli build)
cd web && npm ci && npm test && npm run dev
```

The project has one maintainer, who uses Claude Code for development. Code changes go through pull requests and automated tests.

## Limits

- Many letters have no date in the official source. They are shown as undated.
- Most counties are still waiting for review. The site says so on each county's page.
- Always check the official text before relying on a result. More in [docs/known-limitations.md](docs/known-limitations.md) (Chinese).

## Contributing

Corrections with a public government source are the most useful contribution. See [CONTRIBUTING.md](CONTRIBUTING.md) (Chinese) or open an issue in English. Please do not post personal data or case files.
