#!/usr/bin/env python3
"""Build src/data/site-data.json from the FHIR-Aggregator release files (the NDJSON imported into the store).

Counts are exact: one per resource id, per source and type. Links are read from the resources themselves:
for every reference, the source type, the element holding it and the target type, with the number of
resources that carry it. Nothing here comes from the server's Bundle.total (an estimate).

    python3 scripts/build_site_data.py DATA_DIR [--exclude ids.tsv] [--workers 8]

DATA_DIR holds FHIRIZED-<SOURCE>/META/*.ndjson (and optionally PATCHES/META, which replace resources with
the same id). --exclude lists "Type<TAB>id" lines for resources in the files that are not in the store.
"""
import argparse
import collections
import datetime
import glob
import json
import os
from concurrent.futures import ProcessPoolExecutor

SOURCES = {  # folder -> label shown on the site
    "GDC": "GDC", "CDA": "CDA", "HTAN": "HTAN", "ICGC": "ICGC", "GTEX": "GTEx",
    "1KGENOMES": "1000 Genomes", "CELLOSAURUS": "Cellosaurus", "PATCHES": "Aggregator vocabulary",
}
PART_OF = "http://fhir-aggregator.org/fhir/StructureDefinition/part-of-study"


def references(node, path, out):
    """Yield (element, target type) for every Reference in a resource."""
    if isinstance(node, dict):
        ref = node.get("reference")
        if isinstance(ref, str) and "/" in ref and not ref.startswith(("http", "#", "urn:")):
            out.add((path, ref.split("/", 1)[0]))
        if "url" in node and "valueReference" in node:
            name = "part-of-study" if node["url"] == PART_OF else "extension:" + node["url"].rsplit("/", 1)[-1]
            references(node["valueReference"], name, out)
            return
        for k, v in node.items():
            if k in ("reference", "url"):
                continue
            references(v, k if path == "" else (path if k in ("valueReference",) else f"{path}.{k}"), out)
    elif isinstance(node, list):
        for v in node:
            references(v, path, out)


def scan(args):
    path, skip_ids, exclude = args
    source = path.split(os.sep)[-3].replace("FHIRIZED-", "")
    counts, links = collections.Counter(), collections.Counter()
    with open(path, "rb") as f:
        for line in f:
            r = json.loads(line)
            key = (r["resourceType"], r["id"])
            if key in skip_ids or key in exclude:
                continue
            counts[r["resourceType"]] += 1
            found = set()
            references(r, "", found)
            for element, target in found:
                links[(r["resourceType"], element.split(".")[0], target)] += 1
    return source, counts, links


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("data")
    ap.add_argument("--exclude")
    ap.add_argument("--workers", type=int, default=8)
    ap.add_argument("--out", default=os.path.join(os.path.dirname(__file__), "..", "src", "data", "site-data.json"))
    a = ap.parse_args()
    exclude = set()
    if a.exclude:
        exclude = {tuple(line.rstrip("\n").split("\t")[:2]) for line in open(a.exclude) if line.strip()}
    patched = set()
    for p in glob.glob(os.path.join(a.data, "PATCHES", "META", "*.ndjson")):
        for line in open(p, "rb"):
            r = json.loads(line)
            patched.add((r["resourceType"], r["id"]))
    files = sorted(glob.glob(os.path.join(a.data, "FHIRIZED-*", "META", "*.ndjson")))
    jobs = [(p, patched, exclude) for p in files] + \
           [(p, set(), exclude) for p in sorted(glob.glob(os.path.join(a.data, "PATCHES", "META", "*.ndjson")))]
    by_source = collections.defaultdict(collections.Counter)
    links = collections.Counter()
    with ProcessPoolExecutor(a.workers) as pool:
        for source, c, l in pool.map(scan, jobs):
            by_source[SOURCES.get(source, source)].update(c)
            links.update(l)
    types = collections.Counter()
    for c in by_source.values():
        types.update(c)
    out = {
        "generated": datetime.date.today().isoformat(),
        "method": "exact: one per resource id in the release files, excluding resources not present in the store",
        "excluded": len(exclude),
        "total": sum(types.values()),
        "byType": dict(types.most_common()),
        "bySource": {s: dict(c.most_common()) for s, c in sorted(by_source.items(), key=lambda kv: -sum(kv[1].values()))},
        "links": [{"source": s, "element": e, "target": t, "resources": n}
                  for (s, e, t), n in sorted(links.items(), key=lambda kv: -kv[1])],
    }
    os.makedirs(os.path.dirname(os.path.abspath(a.out)), exist_ok=True)
    json.dump(out, open(a.out, "w"), indent=1)
    print(f"{out['total']:,} resources, {len(out['links'])} link kinds -> {a.out}")


if __name__ == "__main__":
    main()
