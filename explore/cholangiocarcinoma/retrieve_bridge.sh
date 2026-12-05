#!/bin/bash
# Identity bridge, as in the manuscript: the cohort's CDA Patients carry the GDC submitter barcode
# (identifier system https://gdc.cancer.gov/submitter_id); the GDC Patient for the same participant carries
# it as https://gdc.cancer.gov/case_submitter_id. fq retrieves only the GDC Patients whose barcode
# matches a cohort patient, with their DocumentReferences (bridge.graph.yaml), in batches.
# A second run counts every TCGA-CHOL participant, the scope of the manuscript's figure (tcga-chol.graph.yaml).
#   explore/cholangiocarcinoma/retrieve_bridge.sh [COHORT_RUN_DIR]
set -euo pipefail
FHIR_BASE=${FHIR_BASE:-https://google-fhir.fhir-aggregator.org}
HERE=$(cd "$(dirname "$0")" && pwd)
COHORT=${1:-$(ls -d "$HERE"/../runs/cholangiocarcinoma/*/ | grep -v bridge | tail -1)}
RUN=${COHORT%/}/bridge
rm -rf "$RUN"; mkdir -p "$RUN"
started=$(date -u +%FT%TZ)
python3 - "$COHORT" "$RUN" <<'P'
import json, sqlite3, sys
cohort, run = sys.argv[1:]
con = sqlite3.connect(f"{cohort}/home/.fhir-aggregator/fhir-graph.sqlite")
bc = sorted({i["value"] for (r,) in con.execute("select resource from resources where resource_type='Patient'")
             for i in json.loads(r).get("identifier", []) if i.get("system") == "https://gdc.cancer.gov/submitter_id"})
open(f"{run}/barcodes.txt", "w").write("\n".join(bc) + "\n")
P
split -l 40 "$RUN/barcodes.txt" "$RUN/batch."
for b in "$RUN"/batch.*; do
  seed="/Patient?identifier=$(sed 's#^#https://gdc.cancer.gov/case_submitter_id|#' "$b" | paste -sd, -)"
  fq run --fhir-base-url "$FHIR_BASE" --db-path "$b.sqlite" --log-file "$b.log" "$HERE/bridge.graph.yaml" "$seed" >> "$RUN/fq.log" 2>&1
done
fq run --fhir-base-url "$FHIR_BASE" --db-path "$RUN/tcga-chol.sqlite" --log-file "$RUN/tcga-chol.log" \
  "$HERE/tcga-chol.graph.yaml" '/ResearchStudy?identifier=https://gdc.cancer.gov/project|TCGA-CHOL' >> "$RUN/fq.log" 2>&1
finished=$(date -u +%FT%TZ)
python3 - "$RUN" "$HERE" "$FHIR_BASE" "$started" "$finished" <<'P'
import glob, hashlib, json, os, subprocess, sys
run, here, base, started, finished = sys.argv[1:]
sha = lambda f: hashlib.sha256(open(f, "rb").read()).hexdigest()
json.dump({"server": base, "join": "CDA Patient identifier https://gdc.cancer.gov/submitter_id == GDC Patient identifier https://gdc.cancer.gov/case_submitter_id",
           "barcodes": sum(1 for _ in open(f"{run}/barcodes.txt")), "batches": len(glob.glob(f"{run}/batch.*.sqlite")),
           "bridge_command": "fq run bridge.graph.yaml '/Patient?identifier=https://gdc.cancer.gov/case_submitter_id|<barcode>,...'",
           "bridge_graph_sha256": sha(f"{here}/bridge.graph.yaml"),
           "verification_command": "fq run tcga-chol.graph.yaml '/ResearchStudy?identifier=https://gdc.cancer.gov/project|TCGA-CHOL'",
           "verification_graph_sha256": sha(f"{here}/tcga-chol.graph.yaml"),
           "fq_version": subprocess.run(["fq", "--version"], capture_output=True, text=True).stdout.strip(),
           "retrieval_started": started, "retrieval_finished": finished}, open(f"{run}/provenance.json", "w"), indent=1)
P
grep -h "Aggregated Results" "$RUN/fq.log" | tail -3
echo "$RUN"
