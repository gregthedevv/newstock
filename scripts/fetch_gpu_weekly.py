"""Save the latest week of on-demand GPU prices to data/gpu-weekly.csv.

Source: GetDeploying, GPU rental price history, https://getdeploying.com/gpus
License: CC BY 4.0 (https://creativecommons.org/licenses/by/4.0/)
"""
import csv
import io
import os
import sys
import urllib.request

URL = "https://getdeploying.com/dataset/gpu-prices/weekly.csv"
OUT = os.path.join(os.path.dirname(__file__), "..", "data", "gpu-weekly.csv")

req = urllib.request.Request(URL, headers={"User-Agent": "quantum-gpu-prices/1.0"})
with urllib.request.urlopen(req, timeout=60) as resp:
    text = resp.read().decode("utf-8")

rows = list(csv.DictReader(io.StringIO(text)))
on_demand = [r for r in rows if r.get("billing_type") == "ON_DEMAND" and not r.get("reservation_months")]
if not on_demand:
    sys.exit("No on-demand rows found; keeping the existing file.")

latest = max(r["date"] for r in on_demand)
keep = [r for r in on_demand if r["date"] == latest]

fields = ["gpu_slug", "date", "billing_type", "reservation_months", "min_price", "max_price",
          "median_price", "provider_median_price", "provider_count", "offering_count"]
os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, "w", newline="", encoding="utf-8") as f:
    w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
    w.writeheader()
    w.writerows(sorted(keep, key=lambda r: r["gpu_slug"]))

print(f"Saved {len(keep)} GPU types for the week of {latest}.")

# Weekly history for the tracked GPU types (on-demand and spot), used by the price history chart.
TRACKED = ["nvidia-rtx-4090", "nvidia-rtx-5090", "nvidia-l4", "nvidia-l40s", "nvidia-a100",
           "nvidia-rtx-pro-6000", "nvidia-h100", "nvidia-h200", "nvidia-b200", "nvidia-b300"]
HIST = os.path.join(os.path.dirname(__file__), "..", "data", "history")
os.makedirs(HIST, exist_ok=True)
for slug in TRACKED:
    try:
        r = urllib.request.Request(f"https://getdeploying.com/dataset/gpu-prices/{slug}.csv",
                                   headers={"User-Agent": "quantum-gpu-prices/1.0"})
        with urllib.request.urlopen(r, timeout=60) as resp:
            hist = list(csv.DictReader(io.StringIO(resp.read().decode("utf-8"))))
    except Exception as e:  # keep the old copy if one GPU fails
        print(f"Skipped {slug}: {e}")
        continue
    keep = [h for h in hist if h.get("billing_type") in ("ON_DEMAND", "SPOT") and not h.get("reservation_months")]
    if not keep:
        print(f"Skipped {slug}: no on-demand or spot rows")
        continue
    with open(os.path.join(HIST, slug + ".csv"), "w", newline="", encoding="utf-8") as f:
        w = csv.DictWriter(f, fieldnames=fields, extrasaction="ignore", lineterminator="\n")
        w.writeheader()
        w.writerows(sorted(keep, key=lambda h: (h["date"], h["billing_type"])))
    print(f"Saved {len(keep)} history rows for {slug}.")
