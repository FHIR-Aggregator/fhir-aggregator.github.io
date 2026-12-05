#!/bin/bash
# Retrieve the server's vocabulary (data elements recorded per study) with fq.
# Writes a run folder (vocabulary.tsv, log, provenance) under explore/runs/vocabulary/.
set -euo pipefail
FHIR_BASE=${FHIR_BASE:-https://google-fhir.fhir-aggregator.org}
HERE=$(cd "$(dirname "$0")" && pwd)
RUN=$HERE/../runs/vocabulary/$(date -u +%Y%m%dT%H%M%SZ)
mkdir -p "$RUN/home"
started=$(date -u +%FT%TZ)
( cd "$RUN" && HOME=$RUN/home fq vocabulary vocabulary.tsv --fhir-base-url "$FHIR_BASE" ) > "$RUN/fq.log" 2>&1
finished=$(date -u +%FT%TZ)
[ -s "$RUN/vocabulary.tsv" ] || { echo "fq wrote no vocabulary; see $RUN/fq.log" >&2; exit 1; }
python3 - "$RUN" "$FHIR_BASE" "$started" "$finished" <<'P'
import hashlib, json, os, subprocess, sys
run, base, started, finished = sys.argv[1:]
f = os.path.join(run, "vocabulary.tsv")
v = subprocess.run(["fq", "--version"], capture_output=True, text=True).stdout.strip()
json.dump({"server": base, "command": f"fq vocabulary vocabulary.tsv --fhir-base-url {base}", "fq_version": v,
           "retrieval_started": started, "retrieval_finished": finished,
           "rows": sum(1 for _ in open(f)) - 1, "file_sha256": hashlib.sha256(open(f, "rb").read()).hexdigest()},
          open(os.path.join(run, "provenance.json"), "w"), indent=1)
# study identifier systems, to label each study with its source repository (GET only)
import urllib.request
url, studies = f"{base}/ResearchStudy?_elements=identifier,title,partOf&_count=1000", {}
while url:
    b = json.load(urllib.request.urlopen(urllib.request.Request(url, headers={"Accept": "application/fhir+json"}), timeout=120))
    for e in b.get("entry", []):
        r = e["resource"]
        studies[r["id"]] = {"title": r.get("title"), "identifiers": [[i.get("system", ""), i.get("value", ""), i.get("use", "")] for i in r.get("identifier", [])],
                            "partOf": [x.get("reference", "") for x in r.get("partOf", [])]}
    url = next((l["url"] for l in b.get("link", []) if l.get("relation") == "next"), None)
json.dump(studies, open(os.path.join(run, "studies.json"), "w"), indent=1)
P
echo "$RUN"
