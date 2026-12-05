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
