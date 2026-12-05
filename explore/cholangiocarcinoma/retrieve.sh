#!/bin/bash
# Retrieve the cholangiocarcinoma cohort from the FHIR-Aggregator server with fq.
# Writes a self-contained run folder (fq database, log, provenance) under explore/runs/.
#   explore/cholangiocarcinoma/retrieve.sh
# Needs fq on PATH (pip install fhir-aggregator-client). Read-only: fq sends GET requests only.
set -euo pipefail
FHIR_BASE=${FHIR_BASE:-https://google-fhir.fhir-aggregator.org}
GRAPH=cholangiocarcinoma-graph
SEED='/Condition?code:code=70179006'
HERE=$(cd "$(dirname "$0")" && pwd)
STAMP=$(date -u +%Y%m%dT%H%M%SZ)
RUN=$HERE/../runs/cholangiocarcinoma/$STAMP
mkdir -p "$RUN/home"
started=$(date -u +%FT%TZ)
( cd "$RUN" && HOME=$RUN/home FHIR_BASE=$FHIR_BASE fq run "$GRAPH" "$SEED" ) > "$RUN/fq.log" 2>&1
finished=$(date -u +%FT%TZ)
DB=$RUN/home/.fhir-aggregator/fhir-graph.sqlite
[ -s "$DB" ] || { echo "fq produced no database; see $RUN/fq.log" >&2; exit 1; }
python3 - "$RUN" "$FHIR_BASE" "$GRAPH" "$SEED" "$started" "$finished" <<'P'
import hashlib, json, os, sqlite3, subprocess, sys, urllib.request
run, base, graph, seed, started, finished = sys.argv[1:]
db = os.path.join(run, "home/.fhir-aggregator/fhir-graph.sqlite")
def sh(*c):
    try: return subprocess.run(c, capture_output=True, text=True, check=True).stdout.strip()
    except Exception: return None
import fhir_aggregator_client as fac
pkg = os.path.dirname(fac.__file__)
gd = next(os.path.join(pkg, "graph-definitions", f) for f in os.listdir(os.path.join(pkg, "graph-definitions"))
          if f.endswith(".yaml") and f"id: {graph}" in open(os.path.join(pkg, "graph-definitions", f)).read())
src = os.path.dirname(pkg)
cap = json.load(urllib.request.urlopen(urllib.request.Request(f"{base}/metadata", headers={"Accept": "application/fhir+json"}), timeout=120))
con = sqlite3.connect(db)
per_type = dict(con.execute("select resource_type, count(*) from resources group by 1 order by 2 desc").fetchall())
json.dump({
    "server": base, "server_fhir_version": cap.get("fhirVersion"),
    "server_software": " ".join(filter(None, [cap.get("software", {}).get("name"), cap.get("software", {}).get("version")])) or None,
    "graph_definition": graph, "graph_definition_file": os.path.basename(gd),
    "graph_definition_sha256": hashlib.sha256(open(gd, "rb").read()).hexdigest(),
    "seed_query": seed, "command": f"fq run {graph} '{seed}'",
    "fq_version": sh("fq", "--version"),
    "client_commit": sh("git", "-C", src, "rev-parse", "HEAD"),
    "client_tree_clean": sh("git", "-C", src, "status", "--porcelain", "--", "fhir_aggregator_client") == "" if sh("git", "-C", src, "rev-parse", "HEAD") else None,
    "retrieval_started": started, "retrieval_finished": finished,
    "database_sha256": hashlib.sha256(open(db, "rb").read()).hexdigest(),
    "resources_retrieved": sum(per_type.values()), "per_type": per_type,
}, open(os.path.join(run, "provenance.json"), "w"), indent=1)
print(f"{sum(per_type.values()):,} resources -> {run}")
P
