"""Monthly data refresh for the Cross Analysis page.

    python manage.py build_cross_data            # refresh complaints, OFC, ranking, executive; keep the other blocks
    python manage.py build_cross_data --map      # same, and rebuild the 3D Network Map data (geo3d_data.js)
    python manage.py build_cross_data --full     # rebuild every block from the Excel files (see note below)

network.league / network.grid_metrics are taken from grid_report/data/report.json on every run (same workbook as the Grid pages).

Note on --full: the blocks gridlink (lag1_r, r0, subs[].r), cluster360 and
traffic_revenue in the live cross.json were produced with inputs / steps that this command does not reproduce
(checked 2026-11-26: a full rebuild empties the league table and gives 80 clusters instead of 24). The default run
therefore keeps those blocks exactly as they are and only rewrites the blocks that rebuild identically.
"""
import json
import shutil
from pathlib import Path

from django.conf import settings
from django.core.management.base import BaseCommand

from cross_analysis import analysis
from cross_analysis.cluster360 import build_cluster_360
from cross_analysis.executive import build_executive
from cross_analysis.network import build_network
from cross_analysis.traffic_revenue_compare import build_traffic_revenue_compare

REFRESHED = ("meta", "complaints", "ofc", "ranking", "executive")
KEPT = ("gridlink", "network", "cluster360", "traffic_revenue")


class Command(BaseCommand):
    help = "Read the Excel sources and refresh cross_analysis/data/cross.json (run again whenever the data changes)."

    def add_arguments(self, parser):
        d = Path(settings.BASE_DIR) / "chat_agent" / "data"
        parser.add_argument("--complaints", default=str(d / "Central-RCTO (1) NOV-26.xlsx"))
        parser.add_argument("--ofc", default=str(d / "OFC_Breaks_Detail_2025_2026_Merged_Updated_Nov2026.xlsx"))
        parser.add_argument("--availability", default=str(d / "Network_Availability_with_LS_Jan25_-_Oct26_LABELED.xlsx"))
        parser.add_argument("--kpi", default=str(d / "Network KPI Reports - Grid Excellence v1.1 (1).xlsb"), help="Grid Excellence .xlsb workbook (needs: pip install pyxlsb)")
        parser.add_argument("--migration", default=str(d / "LTE_Traffic_Migration_Analysis.xlsx"), help="LTE Traffic Migration / Site Lat-Long workbook")
        parser.add_argument("--sheet", default="CRR - E2E & REGIONS", help="complaints sheet to analyse")
        parser.add_argument("--out", default=str(Path(__file__).resolve().parents[2] / "data" / "cross.json"))
        parser.add_argument("--full", action="store_true", help="rebuild every block, including the ones normally kept")
        parser.add_argument("--map", action="store_true", help="also rebuild static/cross_analysis/js/geo3d_data.js")

    def handle(self, *a, **o):
        out = Path(o["out"])
        old = json.loads(out.read_text(encoding="utf-8")) if out.exists() else {}

        payload = analysis.build(o["complaints"], o["ofc"], o["availability"], o["sheet"])
        payload["executive"] = build_executive(o["complaints"], o["ofc"], o["availability"])

        if o["full"] or not old:
            if Path(o["kpi"]).exists():
                payload["network"] = build_network(o["kpi"])
                payload["traffic_revenue"] = build_traffic_revenue_compare(o["kpi"])
            else:
                self.stdout.write(self.style.WARNING(f"KPI workbook not found: {o['kpi']}"))
            payload["cluster360"] = build_cluster_360([o["migration"], o["kpi"], o["availability"]])
        else:
            fresh = payload.get("gridlink")
            for k in KEPT:
                if k in old:
                    payload[k] = old[k]
            # gridlink is kept for its extra fields (r, lag1_r, r0), but its complaint and fiber-cut series follow the current files
            gl = payload.get("gridlink")
            if fresh and gl and gl is not fresh:
                fg = {g["grid"]: g for g in fresh["grids"]}
                fs = {s["sub"]: s for s in fresh["subs"]}
                for g in gl.get("grids", []):
                    if g["grid"] in fg:
                        g["o"], g["o_total"] = fg[g["grid"]]["o"], fg[g["grid"]]["o_total"]
                        g["c"], g["c_total"] = fg[g["grid"]]["c"], fg[g["grid"]]["c_total"]
                for s in gl.get("subs", []):
                    if s["sub"] in fs:
                        s["o"], s["c"] = fs[s["sub"]]["o"], fs[s["sub"]]["c"]
                gl.setdefault("repeat_monthly", {})["cuts"] = fresh["repeat_monthly"]["cuts"]
                gl["repeat_monthly"]["complaints"] = fresh["repeat_monthly"]["complaints"]
            self.stdout.write(f"Kept as is: {', '.join(k for k in KEPT if k in old)}")
        # league + grid correlations follow the Grid report (report.json, rebuilt by `manage.py import_workbook`)
        if payload.get("network"):
            from cross_analysis.network import grid_blocks_from_report
            payload["network"].update(grid_blocks_from_report())

        if out.exists():
            shutil.copyfile(out, out.with_suffix(".json.prev"))
        analysis.save(payload, out)
        m = payload["meta"]
        self.stdout.write(self.style.SUCCESS(
            f"Written {out} · complaints {m['complaints']:,} · OFC cuts {m['ofc_cuts']:,} · previous file saved as {out.with_suffix('.json.prev').name}"))

        if o["map"]:
            from cross_analysis.tools import build_geo3d
            build_geo3d.main()
            self.stdout.write(self.style.SUCCESS("Rebuilt 3D map data: cross_analysis/static/cross_analysis/js/geo3d_data.js"))
