#!/usr/bin/env python3
"""Load mapper/Mapper_Tarun.xlsx into the dashboard's MAPPER constant.

Usage:  python3 mapper/apply_mapper.py [--xlsx mapper/Mapper_Tarun.xlsx] [files...]
Default files: leadgen/index.html live-snapshots/leadgen.html

The xlsx (columns: Ad set name | Region | Audience | Category) is the source of
truth. Keys are the ad set name lowercased with everything except a-z0-9 removed,
exactly as the page's norm() does. Where the same key appears twice with different
mappings the FIRST row wins and a warning is printed (fix the xlsx). Existing
MAPPER keys that are missing from the xlsx are kept and reported, never dropped.
Prints the keys whose mapping changed so the caller can adjust any precomputed
QL tables (QL_BY_DAY etc.) that were built with the old mapping.
"""
import sys, re, json
import openpyxl

def load_xlsx(path):
    ws = openpyxl.load_workbook(path, data_only=True).worksheets[0]
    norm = lambda s: re.sub(r"[^a-z0-9]", "", str(s or "").lower())
    out, conflicts = {}, []
    for r in ws.iter_rows(min_row=2, values_only=True):
        if not r[0]:
            continue
        k = norm(r[0]); v = {"region": str(r[1]).strip(), "audience": str(r[2]).strip(), "category": str(r[3]).strip()}
        if k in out and out[k] != v:
            conflicts.append((str(r[0]).strip(), out[k], v)); continue
        out.setdefault(k, v)
    return out, conflicts

def apply(path, new):
    s = open(path, encoding="utf-8").read()
    m = re.search(r"^const MAPPER=(\{.*\});$", s, re.M)
    cur = json.loads(m.group(1))
    merged = dict(cur)
    changed = {k: (cur[k], v) for k, v in new.items() if k in cur and cur[k] != v}
    added = {k: v for k, v in new.items() if k not in cur}
    merged.update(new)
    kept = [k for k in cur if k not in new]
    s = s[:m.start(1)] + json.dumps(merged, ensure_ascii=False) + s[m.end(1):]
    open(path, "w", encoding="utf-8").write(s)
    return added, changed, kept

if __name__ == "__main__":
    a = sys.argv[1:]; xlsx = "mapper/Mapper_Tarun.xlsx"
    if a[:1] == ["--xlsx"]: xlsx, a = a[1], a[2:]
    files = a or ["leadgen/index.html", "live-snapshots/leadgen.html"]
    new, conflicts = load_xlsx(xlsx)
    print(f"{xlsx}: {len(new)} unique forms")
    for name, first, second in conflicts: print("WARNING conflicting rows, first kept:", name, first, "vs", second)
    for f in files:
        added, changed, kept = apply(f, new)
        print(f"{f}: added {len(added)}, remapped {len(changed)}, kept-not-in-xlsx {len(kept)}")
        for k, v in added.items(): print("   +", k, tuple(v.values()))
        for k, (o, n) in changed.items(): print("   ~", k, tuple(o.values()), "->", tuple(n.values()))
        for k in kept: print("   =kept (not in xlsx)", k)
