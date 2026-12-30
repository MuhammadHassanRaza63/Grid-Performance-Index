"""/update/: share the new month's Excel files and watch the update. Staff only, and only on the PC that holds the Excel files:
the live host (Vercel) has a read-only disk and refuses large uploads."""
import datetime as dt
import os
import subprocess
import sys
import time
from functools import wraps
from pathlib import Path

from django.http import Http404, JsonResponse
from django.shortcuts import render
from django.views.decorators.http import require_GET, require_http_methods

from dashboard.landing import hero_photos

from . import files, pipeline, sources

EXT = {".xlsx", ".xlsb", ".xlsm"}


FEEDS = {"complaints": "Complaint cards and plots, on every page", "ofc": "Fiber cuts, outage and restoration time",
         "grid": "Grid pages, availability, load shedding, traffic, revenue"}


def can_upload(request):
    """The upload page and its button on the home page: staff, on the PC that holds the Excel files."""
    return not os.environ.get("VERCEL") and request.user.is_authenticated and request.user.is_staff and sources.path("grid").exists()


def local_staff(view):
    @wraps(view)
    def inner(request, *a, **k):
        if not can_upload(request):
            raise Http404
        return view(request, *a, **k)
    return inner


def start(log):
    """When an update began: its folder is named after the moment (20261221-124117)."""
    try:
        return dt.datetime.strptime(log.parent.name, "%Y%m%d-%H%M%S").timestamp()
    except ValueError:
        return log.stat().st_mtime


def last_run():
    """(state, log text, seconds since its start) of the last update started here, read from the disk: the update is a program of its own, so it goes on
    and stays visible when the server restarts. States: idle, running, done, failed."""
    logs = sorted((pipeline.INBOX / "uploads").glob("*/update.log"))
    age = time.time() - logs[-1].stat().st_mtime if logs else 0
    if not logs or (age > 3600 and not pipeline.busy()):
        return "idle", "", 0
    end = logs[-1].stat().st_mtime
    text = logs[-1].read_text(encoding="utf-8", errors="replace")
    lines = text.splitlines()
    if any(x.startswith("DONE.") for x in lines):
        return "done", text, end - start(logs[-1])
    if any(x.startswith(("CommandError", "The update was NOT done")) for x in lines):
        return "failed", text, end - start(logs[-1])
    if pipeline.busy() or age < 30:                       # it takes some seconds to start and to end
        return "running", text, time.time() - start(logs[-1])
    return "failed", text + "\nThe update stopped before its end. Start it again: the data of before it is put back first.", end - start(logs[-1])


@local_staff
@require_http_methods(["GET", "POST"])
def page(request):
    err = None
    if request.method == "POST":
        up, back = request.FILES.getlist("files"), "back" in request.POST
        bad = [f.name for f in up if Path(f.name).suffix.lower() not in EXT]
        if last_run()[0] == "running" or pipeline.busy():
            err = "An update is already running."
        elif back and not sources.testing():
            err = "The dashboards are already on the newest data."
        elif not up and not back:
            err = "Choose the Excel files first."
        elif bad:
            err = "Not an Excel file: " + ", ".join(bad)
        elif len({Path(f.name).name.lower() for f in up}) < len(up):
            err = "Two files have the same name."
        else:
            d = pipeline.INBOX / "uploads" / f"{dt.datetime.now():%Y%m%d-%H%M%S}"
            d.mkdir(parents=True)
            for f in up:
                with open(d / Path(f.name).name, "wb") as fh:
                    for c in f.chunks():
                        fh.write(c)
            log = d / "update.log"
            with open(log, "wb") as fh:
                subprocess.Popen(
                    [sys.executable, "-X", "utf8", "-u", "manage.py", "monthly_update", *(["--back"] if back else [str(d / Path(f.name).name) for f in up])],
                    cwd=sources.BASE, stdout=fh, stderr=subprocess.STDOUT, stdin=subprocess.DEVNULL,
                    **({"creationflags": subprocess.CREATE_NEW_PROCESS_GROUP | subprocess.CREATE_NO_WINDOW} if os.name == "nt" else {"start_new_session": True}))
    if err:
        return JsonResponse({"error": err}, status=400)
    if request.method == "POST":
        return JsonResponse({"ok": True})
    newest = sources.latest()["months"]
    show = [{"k": k, "feeds": FEEDS[k], "n": files.NAMES[k], "now": sources.months()[k], "new": newest[k]} for k in files.REQUIRED]
    return render(request, "monthly_update/page.html", {"show": show, "testing": sources.testing(), "ctr": files.NAMES["ctr"], "week": pipeline.week(), **hero_photos()})


@local_staff
@require_GET
def status(request):
    state, log, sec = last_run()
    return JsonResponse({"state": state, "log": log, "sec": round(sec), "now": {**sources.months(), "alarms": pipeline.week()}, "months": pipeline.on(), "testing": sources.testing()})
