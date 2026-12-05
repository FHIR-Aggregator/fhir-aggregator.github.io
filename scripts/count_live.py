#!/usr/bin/env python3
"""Rebuild src/data/site-data.json by counting the live FHIR-Aggregator server.

Pages every resource type to the end (Bundle.total is an estimate and is never used) and counts each
resource id once. A resource's source comes from its study: every resource carries a part-of-study link,
and each source's ResearchStudy uses its own identifier system. Links are read from the resources.

Safe to run unattended: if the server can't be read completely, the run is too slow, or the result looks
wrong (far fewer resources than before), the existing file is left as it is and the script exits 0 with a
warning. The file is rewritten only when the counts or links actually changed.

    python3 scripts/count_live.py [--base URL] [--out FILE] [--types A,B] [--max-minutes 330] [--dry-run]

Standard library only. Only GET requests are sent.
"""
import argparse
import collections
import datetime
import json
import os
import sys
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from build_site_data import PART_OF, references  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
DEFAULT_OUT = os.path.join(HERE, "..", "src", "data", "site-data.json")
# definitional resources the server holds about itself, not data
NOT_DATA = {"SearchParameter", "CapabilityStatement", "StructureDefinition", "ValueSet", "CodeSystem",
            "GraphDefinition", "OperationDefinition", "CompartmentDefinition", "ImplementationGuide",
            "NamingSystem", "ConceptMap", "TerminologyCapabilities", "MessageDefinition"}
# study identifier host -> label shown on the site
SOURCE_BY_HOST = [("gdc.cancer.gov", "GDC"), ("cda.readthedocs.io", "CDA"), ("humantumoratlas.org", "HTAN"),
                  ("gtexportal.org", "GTEx"), ("aced-idp.org", "ICGC"), ("1000genomes", "1000 Genomes"),
                  ("cellosaurus.org", "Cellosaurus")]
VOCABULARY = "http://fhir-aggregator.org/fhir/CodeSystem/vocabulary"
RETRYABLE = {429, 500, 502, 503, 504}


class Unavailable(Exception):
    """The server could not be read completely."""


class Deadline:
    def __init__(self, minutes):
        self.end = time.time() + minutes * 60

    def check(self):
        if time.time() > self.end:
            raise Unavailable("time limit reached before every resource was read")


def get(url, deadline, tries=6):
    wait = 5.0
    for attempt in range(tries):
        deadline.check()
        try:
            req = urllib.request.Request(url, headers={"Accept": "application/fhir+json"})
            with urllib.request.urlopen(req, timeout=120) as r:
                return json.load(r)
        except urllib.error.HTTPError as e:
            if e.code not in RETRYABLE:
                raise Unavailable(f"HTTP {e.code} for {url}")
            err = f"HTTP {e.code}"
        except (urllib.error.URLError, TimeoutError, OSError, json.JSONDecodeError) as e:
            err = str(e)
        if attempt < tries - 1:
            time.sleep(wait)
            wait = min(wait * 2, 120)
    raise Unavailable(f"{err} after {tries} tries: {url}")


def pages(base, rtype, deadline, elements=None):
    url = f"{base}/{rtype}?_count=1000" + (f"&_elements={elements}" if elements else "")
    while url:
        b = get(url, deadline)
        if b.get("resourceType") != "Bundle":
            raise Unavailable(f"unexpected response for {rtype}: {str(b)[:200]}")
        yield [e["resource"] for e in b.get("entry", []) if "resource" in e]
        url = next((link["url"] for link in b.get("link", []) if link.get("relation") == "next"), None)


def data_types(base, deadline, only):
    if only:
        return only
    cap = get(f"{base}/metadata", deadline)
    names = sorted({r["type"] for rest in cap.get("rest", []) for r in rest.get("resource", [])} - NOT_DATA)

    def has_data(t):
        try:
            return t if get(f"{base}/{t}?_count=1&_elements=id", deadline, tries=3).get("entry") else None
        except Unavailable:
            return None  # types this server rejects (not R4) simply have no data

    with ThreadPoolExecutor(8) as ex:
        return [t for t in ex.map(has_data, names) if t]


def study_of(r):
    for e in r.get("extension", []):
        if e.get("url") == PART_OF and "valueReference" in e:
            ref = e["valueReference"].get("reference", "")
            if ref.startswith("ResearchStudy/"):
                return ref.split("/", 1)[1]
    return None


def source_of_study(study):
    hosts = " ".join(i.get("system", "") for i in study.get("identifier", []))
    return next((label for host, label in SOURCE_BY_HOST if host in hosts), "Other")


def count_type(base, rtype, study_source, deadline):
    seen = set()
    counts, links = collections.Counter(), collections.Counter()
    newest = ""
    for batch in pages(base, rtype, deadline):
        for r in batch:
            if r["id"] in seen:
                continue
            seen.add(r["id"])
            newest = max(newest, r.get("meta", {}).get("lastUpdated", ""))
            if rtype == "ResearchStudy":
                source = study_source.get(r["id"], "Other")
            elif any(c.get("system") == VOCABULARY for c in r.get("code", {}).get("coding", [])):
                source = "Aggregator vocabulary"
            else:
                source = study_source.get(study_of(r), "Other")
            counts[source] += 1
            found = set()
            references(r, "", found)
            for element, target in found:
                links[(rtype, element.split(".")[0], target)] += 1
    print(f"  {rtype}: {len(seen):,}", file=sys.stderr, flush=True)
    return rtype, counts, links, newest


def comparable(d):
    return {k: d.get(k) for k in ("total", "byType", "bySource", "links")}


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument("--base", default=os.environ.get("FHIR_BASE", "https://google-fhir.fhir-aggregator.org"))
    ap.add_argument("--out", default=DEFAULT_OUT)
    ap.add_argument("--types", help="comma-separated; default: every data type on the server")
    ap.add_argument("--workers", type=int, default=4)
    ap.add_argument("--max-minutes", type=float, default=330)
    ap.add_argument("--min-ratio", type=float, default=0.5,
                    help="keep the old file if the new total is below this fraction of it")
    ap.add_argument("--dry-run", action="store_true", help="print the result instead of writing it")
    a = ap.parse_args()
    base, deadline = a.base.rstrip("/"), Deadline(a.max_minutes)
    old = json.load(open(a.out)) if os.path.exists(a.out) else {}

    try:
        study_source, studies = {}, 0
        for batch in pages(base, "ResearchStudy", deadline, elements="identifier"):
            for s in batch:
                study_source[s["id"]] = source_of_study(s)
                studies += 1
        if not studies:
            raise Unavailable("no ResearchStudy resources returned")
        types = data_types(base, deadline, a.types.split(",") if a.types else None)
        print(f"{studies} studies; counting {len(types)} types: {', '.join(types)}", file=sys.stderr, flush=True)
        by_source = collections.defaultdict(collections.Counter)
        links, newest = collections.Counter(), ""
        with ThreadPoolExecutor(a.workers) as ex:
            for rtype, counts, l, n in ex.map(lambda t: count_type(base, t, study_source, deadline), types):
                for source, c in counts.items():
                    by_source[source][rtype] += c
                links.update(l)
                newest = max(newest, n)
    except Unavailable as e:
        print(f"::warning::Counts not updated, kept {a.out} as it is: {e}")
        return 0

    by_type = collections.Counter()
    for c in by_source.values():
        by_type.update(c)
    out = {
        "generated": datetime.date.today().isoformat(),
        "lastLoaded": newest[:10] or old.get("lastLoaded"),
        "method": "exact: every resource on the live server, paged to the end, each id counted once",
        "total": sum(by_type.values()),
        "byType": dict(by_type.most_common()),
        "bySource": {s: dict(c.most_common()) for s, c in sorted(by_source.items(), key=lambda kv: -sum(kv[1].values()))},
        "links": [{"source": s, "element": e, "target": t, "resources": n}
                  for (s, e, t), n in sorted(links.items(), key=lambda kv: (-kv[1], kv[0]))],
    }
    if a.dry_run:
        json.dump(out, sys.stdout, indent=1)
        print()
        return 0
    if old.get("total") and out["total"] < a.min_ratio * old["total"]:
        print(f"::warning::Counts not updated: {out['total']:,} resources is far below the current "
              f"{old['total']:,}; check the server.")
        return 0
    if comparable(out) == comparable(old):
        print("No change in counts or links; file left as it is.")
        return 0
    json.dump(out, open(a.out, "w"), indent=1)
    print(f"{out['total']:,} resources, {len(out['links'])} link kinds -> {a.out}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
