"""Runs an ImportBatch end to end and records progress/logs on the batch row.

For a single server this runs in a background thread. With many users or
very large files, swap `start_async` for a Celery/RQ task: run_batch stays
the same.
"""
import logging
import threading
import traceback

from django.core.cache import cache
from django.db import close_old_connections
from django.utils import timezone

from .models import ImportBatch
from .ops import SHEETS as OPS_SHEETS
from .ops import import_ops
from .readers import read_workbook, sheet_names
from .tracker import TRACKER_SHEET, import_tracker

log = logging.getLogger(__name__)
_lock = threading.Lock()


def _progress(batch):
    def fn(pct, msg):
        batch.progress = max(0, min(100, pct))
        batch.message = msg[:255]
        batch.log = (batch.log + f"[{timezone.now():%H:%M:%S}] {msg}\n")[-20000:]
        ImportBatch.objects.filter(pk=batch.pk).update(progress=batch.progress, message=batch.message, log=batch.log)
        log.info("batch %s: %s%% %s", batch.pk, pct, msg)

    return fn


def run_batch(batch_id, path=None):
    batch = ImportBatch.objects.get(pk=batch_id)
    path = path or batch.file.path
    progress = _progress(batch)
    batch.status, batch.started_at = ImportBatch.RUNNING, timezone.now()
    batch.save(update_fields=["status", "started_at"])
    stats = {}
    try:
        names = sheet_names(path)
        wanted = set()
        if batch.import_tracker:
            if TRACKER_SHEET not in names:
                raise ValueError(f"Sheet '{TRACKER_SHEET}' not found. Sheets: {', '.join(names)}")
            wanted.add(TRACKER_SHEET)
        if batch.import_ops:
            wanted |= {n for n in OPS_SHEETS if n in names}
        progress(2, f"Reading {len(wanted)} sheet(s) from {batch.file_name}")
        data = read_workbook(path, sheets=wanted)
        if batch.import_tracker:
            stats["tracker"] = import_tracker(data[TRACKER_SHEET], batch, progress)
        if batch.import_ops:
            stats["ops"] = import_ops(data, batch, progress)
        batch.status = ImportBatch.SUCCESS
        progress(100, "Import finished")
    except Exception as exc:  # noqa: BLE001 - recorded on the batch for the user
        batch.status = ImportBatch.FAILED
        batch.log += traceback.format_exc()[-6000:]
        progress(batch.progress, f"Failed: {exc}")
    finally:
        batch.stats = stats
        batch.finished_at = timezone.now()
        batch.save(update_fields=["status", "stats", "finished_at", "log"])
        cache.clear()
    if batch.status == ImportBatch.SUCCESS:
        try:
            from standing.web.api import warm_cache

            warm_cache()
        except Exception:  # noqa: BLE001 - warm-up is an optimisation only
            log.exception("cache warm-up failed")
    return batch


def start_async(batch_id):
    def target():
        close_old_connections()
        with _lock:  # one import at a time
            try:
                run_batch(batch_id)
            finally:
                close_old_connections()

    t = threading.Thread(target=target, name=f"import-{batch_id}", daemon=True)
    t.start()
    return t
