import sys
from pathlib import Path

from django.core.management import call_command
from django.core.management.base import BaseCommand, CommandError

from monthly_update import pipeline, sources
from monthly_update.files import BadFile

EXT = {".xlsx", ".xlsb", ".xlsm"}


def excel_in(folder):
    return sorted(p for p in folder.iterdir() if p.suffix.lower() in EXT and not p.name.startswith("~$"))


class Command(BaseCommand):
    help = ("New data: put one or more Excel files (complaints, OFC breaks, Grid Excellence workbook, CTR) in monthly_inbox/ and run this. "
            "Each file updates only the dashboards it feeds; if anything fails the previous data is put back.")

    def add_arguments(self, parser):
        parser.add_argument("files", nargs="*", help="the Excel files (default: everything in monthly_inbox/)")
        parser.add_argument("--check", action="store_true", help="only check the files, change nothing")
        parser.add_argument("--back", action="store_true", help="after a test on an older month: put the newest data back")
        parser.add_argument("--rebuild", nargs="*", choices=["complaints", "ofc", "grid", "ctr"], metavar="KIND",
                            help="after a code change: build the dashboards again from the files in use (all, or only those of complaints, ofc, grid, ctr), then collect the static files")
        parser.add_argument("--live", action="store_true", help="load the current month into the live database (DEPLOY_DATABASE_URL)")
        parser.add_argument("--tracker-cache", action="store_true", help="(used by the update itself) rebuild tracker_cache.json")

    def handle(self, *args, **o):
        def say(t):
            self.stdout.write(t)
            self.stdout.flush()
        if o["tracker_cache"]:
            return self.tracker_cache()
        try:
            if o["live"]:
                ok = pipeline.live(say)
            elif o["back"]:
                ok = pipeline.update([], say)
            elif o["rebuild"] is not None:
                call_command("check")
                ok = pipeline.update([], say, rebuild=o["rebuild"] or [*sources.KINDS, "ctr"])
                if ok:
                    call_command("collectstatic", interactive=False, verbosity=0)
                    say("Static files collected.")
            else:
                pipeline.INBOX.mkdir(exist_ok=True)
                own = not o["files"]
                src = [f for p in map(Path, o["files"] or [pipeline.INBOX]) for f in (excel_in(p) if p.is_dir() else [p])]
                if not src:
                    raise BadFile(f"No Excel file in {', '.join(o['files']) or pipeline.INBOX}. Put the files of the new month there first.")
                ok = pipeline.update(src, say, o["check"])
                if ok and own and not o["check"]:       # used files leave the inbox, ready for the next month
                    keep = pipeline.INBOX / "done" / sources.period()
                    keep.mkdir(parents=True, exist_ok=True)
                    for p in src:
                        dst = keep / p.name
                        n = 2
                        while dst.exists():
                            dst, n = keep / f"{p.stem} ({n}){p.suffix}", n + 1
                        p.rename(dst)
                    say(f"The shared files were moved to {keep}")
                if ok and not o["check"] and not sources.testing():
                    say("For the live site: python manage.py monthly_update --live   and then git add / commit / push.")
        except BadFile as e:
            raise CommandError(str(e)) from e
        if not ok:
            sys.exit(1)

    def tracker_cache(self):
        from grid_report import views
        loss, lsbk = views._tracker_charts()
        now = sources.compare(sources.MON.index(pipeline.grid_in_use()[1][:3]) + 1)[3]
        if not loss or not lsbk or loss["now"] != now:
            raise CommandError("tracker_cache.json could not be rebuilt for the report month")
        self.stdout.write(f"tracker_cache.json: {loss['base']} vs {loss['now']}")
