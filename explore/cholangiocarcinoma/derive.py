#!/usr/bin/env python3
"""Aggregate the cholangiocarcinoma retrieval into the JSON read by the Explore page.

    python3 explore/cholangiocarcinoma/derive.py [RUN_DIR]     (default: the newest run)

Reads only the run folder written by retrieve.sh; sends no requests. Output holds counts only:
no resource ids, no per-patient rows.
"""
import glob, json, os, sqlite3, sys
from collections import Counter, defaultdict
from itertools import combinations

import yaml

HERE = os.path.dirname(os.path.abspath(__file__))
SITE = os.path.abspath(os.path.join(HERE, "..", ".."))
OUT = os.path.join(SITE, "src", "data", "explore", "cholangiocarcinoma.json")
# driver genes examined in the manuscript (Farshidfar 2017; Banales 2020), grouped as there
PATHWAYS = {"FGFR": ["FGFR2"], "Chromatin / epigenetic": ["IDH1", "IDH2", "BAP1", "ARID1A", "ARID2", "PBRM1", "KMT2C", "KMT2D"],
            "RTK / RAS / MAPK": ["KRAS", "BRAF", "ERBB2", "NF1", "MET"], "PI3K / AKT": ["PIK3CA", "PTEN"],
            "TP53 / cell cycle": ["TP53", "CDKN2A"], "TGF-beta / SMAD": ["SMAD4"], "Transcription": ["ELF3"]}
DRIVERS = [g for gs in PATHWAYS.values() for g in gs]
AGE_AT_DX = "NCIT_C156418"
VARIANT = "NCIT_C164934"


def ext(r, key):
    for e in r.get("extension", []):
        if key in e.get("url", ""):
            return e.get("valueCode") or e.get("valueString")


def ranked(c):
    return [[k, v] for k, v in sorted(c.items(), key=lambda kv: (-kv[1], str(kv[0])))]


def main():
    run = sys.argv[1] if len(sys.argv) > 1 else sorted(glob.glob(os.path.join(SITE, "explore", "runs", "cholangiocarcinoma", "*")))[-1]
    prov = json.load(open(os.path.join(run, "provenance.json")))
    res = defaultdict(list)
    con = sqlite3.connect(os.path.join(run, "home", ".fhir-aggregator", "fhir-graph.sqlite"))
    for rt, r in con.execute("select resource_type, resource from resources"):
        res[rt].append(json.loads(r))
    assert sum(map(len, res.values())) == prov["resources_retrieved"], "database does not match its provenance"

    import fhir_aggregator_client as fac
    gd = yaml.safe_load(open(os.path.join(os.path.dirname(fac.__file__), "graph-definitions", prov["graph_definition_file"])))
    hops = [{"source": l.get("sourceId"), "target": l.get("targetId"), "params": l.get("params")} for l in gd.get("link", [])]

    pid = lambda ref: (ref or "").replace("Patient/", "")
    patients = {p["id"]: p for p in res["Patient"]}
    feat = defaultdict(set)                     # patient -> entity keys (aggregated below, never exported)

    title = {s["id"]: s.get("title") or s["id"] for s in res["ResearchStudy"]}
    enrol = Counter()
    for rs in res["ResearchSubject"]:
        t = title.get(rs.get("study", {}).get("reference", "").replace("ResearchStudy/", ""))
        p = pid(rs.get("individual", {}).get("reference"))
        if t and p in patients:
            enrol[t] += 1
            feat[p].add(("study", t))

    # specimens: type and depth in the parent chain
    spec = {s["id"]: s for s in res["Specimen"]}
    def depth(s, seen=0):
        par = (s.get("parent") or [{}])[0].get("reference", "").replace("Specimen/", "")
        return seen if not par or par not in spec or seen > 10 else depth(spec[par], seen + 1)
    by_depth = defaultdict(Counter)
    for s in res["Specimen"]:
        t = (s.get("type", {}).get("coding", [{}])[0].get("display") or "Unspecified")
        by_depth[depth(s)][t] += 1
        feat[pid(s.get("subject", {}).get("reference"))].add(("specimen", f"{t} specimen"))
    unlinked_parent = sum(1 for s in res["Specimen"] if s.get("parent") and s["parent"][0].get("reference", "").replace("Specimen/", "") not in spec)

    # observations
    vclass, conseq, hot, chrom = Counter(), Counter(), Counter(), Counter()
    gene_pat, gene_cls = defaultdict(set), defaultdict(Counter)
    age = []
    for o in res["Observation"]:
        code = o.get("code", {}).get("coding", [{}])[0].get("code")
        p = pid(o.get("subject", {}).get("reference"))
        if code == AGE_AT_DX and o.get("valueQuantity", {}).get("value") is not None:
            age.append(-o["valueQuantity"]["value"] / 365.25)
            feat[p].add(("data", "Age at diagnosis"))
        if code == VARIANT:
            c = {(x.get("code", {}).get("coding", [{}])[0].get("display") or x.get("code", {}).get("coding", [{}])[0].get("code")): x.get("valueString")
                 for x in o.get("component", [])}
            vclass[c.get("variant_class") or "not recorded"] += 1
            conseq[c.get("one_consequence") or "not recorded"] += 1
            hot[c.get("hotspot") or "not recorded"] += 1
            chrom[c.get("chromosome") or "?"] += 1
            feat[p].add(("data", "Somatic variants"))
            g = c.get("hugo_symbol")
            if g:
                gene_pat[g].add(p)
                gene_cls[g][c.get("variant_class") or "not recorded"] += 1
                if g in DRIVERS:
                    feat[p].add(("gene", g))

    agents = Counter()
    for m in res["MedicationAdministration"]:
        p = pid(m.get("subject", {}).get("reference"))
        feat[p].add(("data", "Treatment records"))
        for idn in m.get("identifier", []):
            if "treatment" in idn.get("system", "") and idn.get("value"):
                v = idn["value"]
                a = (v[37:] if len(v) > 37 else v).strip().title().replace(" Hydrochloride", "")
                if a and a.lower() not in ("unknown", "not reported"):
                    feat[p].add(("treatment", a))
                    agents[a] += 1
                break

    for p, r in patients.items():
        sx = ext(r, "birthsex")
        feat[p].add(("sex", {"F": "Female", "M": "Male"}.get(sx, sx or "Sex not recorded")))
        if not any(k == "specimen" for k, _ in feat[p]):
            pass

    # entity graph: entities linked through shared patients
    ent_pat = defaultdict(set)
    for p in patients:
        for k in feat[p]:
            ent_pat[k].add(p)
    keep = [k for k in ent_pat if k[0] != "data"]
    keep.sort(key=lambda k: (["study", "specimen", "gene", "treatment", "sex"].index(k[0]), -len(ent_pat[k]), k[1]))
    idx = {k: i for i, k in enumerate(keep)}
    links = []
    for a, b in combinations(keep, 2):
        if a[0] == b[0]:
            continue
        n = len(ent_pat[a] & ent_pat[b])
        if n:
            links.append([idx[a], idx[b], n])

    # data availability: patients per combination of data kinds
    kinds = ["Specimens", "Somatic variants", "Treatment records", "Age at diagnosis"]
    combo = Counter()
    for p in patients:
        have = tuple(k for k in kinds if (k == "Specimens" and any(x[0] == "specimen" for x in feat[p])) or ("data", k) in feat[p])
        combo[have] += 1

    top_genes = sorted(gene_pat, key=lambda g: (-len(gene_pat[g]), g))[:20]
    out = {
        "provenance": prov,
        "derivation": {"script": "explore/cholangiocarcinoma/derive.py", "run": os.path.basename(run.rstrip("/"))},
        "cohort": {"seed": {"system": "http://snomed.info/sct", "code": "70179006", "display": "Cholangiocarcinoma"},
                   "seed_url": prov["server"] + prov["seed_query"], "hops": hops},
        "per_type": prov["per_type"], "total": prov["resources_retrieved"],
        "patients": len(patients),
        "entities": [{"kind": k, "label": l, "patients": len(ent_pat[(k, l)])} for k, l in keep],
        "links": links,
        "characteristics": {
            "sex": ranked(Counter(ext(r, "birthsex") or "not recorded" for r in patients.values())),
            "race": ranked(Counter(ext(r, "us-core-race") or "not recorded" for r in patients.values())),
            "ethnicity": ranked(Counter(ext(r, "us-core-ethnicity") or "not recorded" for r in patients.values())),
            "age_at_diagnosis": {"n": len(age), "bins": ranked(Counter(int(a // 10) * 10 for a in age))},
        },
        "studies": ranked(enrol),
        "specimens": {"by_type": ranked(Counter(t for d in by_depth.values() for t in d.elements())),
                      "by_depth": [{"depth": d, **by_depth[d]} for d in sorted(by_depth)], "parent_outside_cohort": unlinked_parent},
        "molecular": {"variant_observations": sum(vclass.values()), "patients": len({p for s in gene_pat.values() for p in s}),
                      "variant_classes": ranked(vclass), "consequences": ranked(conseq)[:12], "hotspot": ranked(hot),
                      "drivers": [{"gene": g, "pathway": next(pw for pw, gs in PATHWAYS.items() if g in gs), "patients": len(gene_pat[g]),
                                   "classes": dict(gene_cls[g])} for g in DRIVERS if gene_pat[g]],
                      "top_genes": [{"gene": g, "patients": len(gene_pat[g]), "classes": dict(gene_cls[g])} for g in top_genes]},
        "treatments": {"administrations": len(res["MedicationAdministration"]), "named": ranked(agents)},
        "availability": {"kinds": kinds, "combinations": [[list(k), v] for k, v in sorted(combo.items(), key=lambda kv: -kv[1])]},
    }
    out["bridge"] = bridge(run, patients, feat)
    os.makedirs(os.path.dirname(OUT), exist_ok=True)
    json.dump(out, open(OUT, "w"), indent=1)
    print(f"{OUT}: {len(keep)} entities, {len(links)} links, {len(combo)} availability combinations")


def load(dbs):
    res = defaultdict(dict)
    for db in dbs:
        for rt, r in sqlite3.connect(db).execute("select resource_type, resource from resources"):
            x = json.loads(r)
            res[rt][x["id"]] = x
    return res


def ident(r, system):
    return next((i.get("value") for i in r.get("identifier", []) if i.get("system") == system), None)


def bridge(run, patients, feat):
    """Identity bridge as in the manuscript: CDA submitter_id == GDC case_submitter_id; aggregates only."""
    b = os.path.join(run, "bridge")
    if not os.path.exists(os.path.join(b, "provenance.json")):
        return None
    prov = json.load(open(os.path.join(b, "provenance.json")))
    res = load(sorted(glob.glob(os.path.join(b, "batch.*.sqlite"))))
    cda_bc = {pid: ident(p, "https://gdc.cancer.gov/submitter_id") for pid, p in patients.items()}
    gdc_bc = {pid: ident(p, "https://gdc.cancer.gov/case_submitter_id") for pid, p in res["Patient"].items()}
    by_bc = defaultdict(list)
    for pid, bc in gdc_bc.items():
        by_bc[bc].append(pid)
    study = {s["id"]: ident(s, "https://gdc.cancer.gov/project") or s.get("title") for s in res["ResearchStudy"].values()}
    project = {}
    for rs in res["ResearchSubject"].values():
        project[rs["individual"]["reference"].split("/")[1]] = study.get(rs["study"]["reference"].split("/")[1])
    files = defaultdict(list)
    for d in res["DocumentReference"].values():
        files[d.get("subject", {}).get("reference", "").replace("Patient/", "")].append(d)
    cat = lambda d, sysname: next((c["coding"][0].get("display") for c in d.get("category", []) if c["coding"][0].get("system", "").endswith(sysname)), "not recorded")
    per = defaultdict(lambda: {"participants": 0, "files": 0, "variants": 0, "treatments": 0, "specimens": 0, "with_files": 0})
    flows, hosts = Counter(), Counter()
    matched = 0
    for cpid, bc in cda_bc.items():
        g = by_bc.get(bc, []) if bc else []
        if not g:
            continue
        matched += 1
        for gpid in g:
            pr = project.get(gpid, "not recorded")
            row = per[pr]
            row["participants"] += 1
            row["variants"] += ("data", "Somatic variants") in feat[cpid]
            row["treatments"] += ("data", "Treatment records") in feat[cpid]
            row["specimens"] += any(k == "specimen" for k, _ in feat[cpid])
            row["files"] += len(files.get(gpid, []))
            row["with_files"] += bool(files.get(gpid))
            for d in files.get(gpid, []):
                flows[(pr, cat(d, "data_category"), (d.get("type", {}).get("coding") or [{}])[0].get("display") or "not recorded")] += 1
                for a in d.get("content", []):
                    u = a.get("attachment", {}).get("url", "")
                    hosts[u.split("/")[0] + "//" + u.split("/")[2] if "://" in u else (u.split(":")[0] or "none")] += 1
    ver = load([os.path.join(b, "tcga-chol.sqlite")])
    tc_bc = {ident(p, "https://gdc.cancer.gov/case_submitter_id") for p in ver["Patient"].values()}
    cohort_bc = {v for v in cda_bc.values() if v}
    tc_in = per.get("TCGA-CHOL", {})
    return {
        "provenance": prov,
        "join": {"cda_system": "https://gdc.cancer.gov/submitter_id", "gdc_system": "https://gdc.cancer.gov/case_submitter_id"},
        "cohort_patients": len(patients), "with_barcode": sum(1 for v in cda_bc.values() if v), "matched": matched,
        "gdc_patients": len(res["Patient"]), "files": len(res["DocumentReference"]),
        "projects": sorted([[k, v] for k, v in per.items()], key=lambda kv: -kv[1]["files"]),
        "flows": [[p, c, f, n] for (p, c, f), n in sorted(flows.items(), key=lambda kv: -kv[1])],
        "url_hosts": ranked(hosts),
        "verification": {
            "manuscript": {"participants": 51, "files": 3011, "scope": "every TCGA-CHOL participant"},
            "reproduced": {"participants": len(ver["Patient"]), "files": len(ver["DocumentReference"])},
            "cohort_restricted": {"participants": tc_in.get("participants", 0), "files": tc_in.get("files", 0)},
            "not_in_cohort": len(tc_bc - cohort_bc),
            "not_in_cohort_reason": "their CDA Patient resources carry no Condition, so a diagnosis-seeded traversal does not reach them",
        },
    }


if __name__ == "__main__":
    main()
