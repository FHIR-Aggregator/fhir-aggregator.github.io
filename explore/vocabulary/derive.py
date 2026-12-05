#!/usr/bin/env python3
"""Compact the fq vocabulary retrieval into the JSON read by the Explore page.

    python3 explore/vocabulary/derive.py [RUN_DIR]     (default: the newest run)

One entry per data element (resource path, code system, code, display), listing the studies that
record it and how many resources carry it. Reads only the run folder; sends no requests.
"""
import csv, glob, json, os, sys
from collections import defaultdict

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(SITE, "src", "data", "explore", "vocabulary.json")
SOURCE_BY_HOST = [("gdc.cancer.gov", "GDC"), ("cda.readthedocs.io", "CDA"), ("humantumoratlas.org", "HTAN"),
                  ("gtexportal.org", "GTEx"), ("aced-idp.org", "ICGC"), ("1000genomes", "1000 Genomes"),
                  ("cellosaurus.org", "Cellosaurus")]
REPOSITORIES = {"GDC", "PDC", "IDC", "CDS"}   # CRDC data commons that CDA indexes
UMBRELLA = {"CRDC"}


def main():
    run = sys.argv[1] if len(sys.argv) > 1 else sorted(glob.glob(os.path.join(SITE, "explore", "runs", "vocabulary", "*")))[-1]
    prov = json.load(open(os.path.join(run, "provenance.json")))
    studies = json.load(open(os.path.join(run, "studies.json")))
    csv.field_size_limit(10 ** 9)
    rows = list(csv.DictReader(open(os.path.join(run, "vocabulary.tsv")), delimiter="\t"))
    assert len(rows) == prov["rows"], "vocabulary does not match its provenance"

    def label(sid):
        ids = studies.get(sid, {}).get("identifiers", [])
        return next((v for sy, v, _ in ids if sy.endswith("cda.readthedocs.io/system")), None) or studies.get(sid, {}).get("title")

    def describe(sid):
        st = studies.get(sid, {})
        ids = st.get("identifiers", [])
        systems = " ".join(sy for sy, _, _ in ids)
        integration = next((lab for host, lab in SOURCE_BY_HOST if host in systems), "Other")
        parents = [label(p.replace("ResearchStudy/", "")) for p in st.get("partOf", [])]
        repos = [p for p in parents if p in REPOSITORIES]
        programs = [p for p in parents if p and p not in REPOSITORIES and p not in UMBRELLA]
        return {"integration": integration, "repositories": repos or ([integration] if integration != "CDA" else []),
                "programs": programs, "namespaces": [[sy, v] for sy, v, _ in ids],
                "dbgap": next((v for sy, v, _ in ids if "dbgap" in sy), None)}

    sidx, slist = {}, []
    concepts = defaultdict(lambda: {"rows": []})
    for r in rows:
        sid = r["research_study"].replace("ResearchStudy/", "")
        if sid not in sidx:
            sidx[sid] = len(slist)
            slist.append({"title": r["research_study_title"] or r["research_study_identifiers"] or sid, "id": sid, **describe(sid)})
        ext = r["extension_url"]
        key = (r["path"], r["system"], r["code"], r["display"], ext)
        c = concepts[key]
        c["rows"].append([sidx[sid], int(float(r["count"] or 0))])
        tmpl = r["url"].replace(sid, "{s}").replace(prov["server"], "")
        c.setdefault("u", tmpl)
        if r["low"] or r["high"]:
            c.setdefault("ranges", []).append([sidx[sid], r["low"], r["high"]])
    out = {
        "provenance": prov,
        "derivation": {"script": "explore/vocabulary/derive.py", "run": os.path.basename(run.rstrip("/"))},
        "studies": slist,
        "concepts": [{"p": k[0], "s": k[1], "c": k[2], "d": k[3], "e": k[4].rsplit("/", 1)[-1] if k[4] else "", **v}
                     for k, v in sorted(concepts.items(), key=lambda kv: (kv[0][0], -len(kv[1]["rows"]), kv[0][3]))],
    }
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w"), separators=(",", ":"))
    print(f"{OUT}: {len(out['concepts']):,} data elements across {len(slist)} studies")


if __name__ == "__main__":
    main()
