"""load_integrated once per routing-team group (same logic on filtered rows), then once on all teams.
Snapshots of a group are stored as '<key>@<group>'; the header filter picks them."""
import tempfile
from pathlib import Path
import openpyxl
from django.core.management import call_command
from django.core.management.base import BaseCommand
from django.db import transaction
from dashboard import central_snapshot
from dashboard.models import Snapshot
from monthly_update import sources

GROUPS = {'fops': lambda t: t.startswith('FOPs'),
          'notrouted': lambda t: t == 'Not Routed',
          'others': lambda t: not t.startswith('FOPs') and t != 'Not Routed'}


def _filtered(src, dst, keep):
    r = openpyxl.load_workbook(src, read_only=True, data_only=True)
    w = openpyxl.Workbook(write_only=True)
    for ws in r.worksheets:
        rows = ws.iter_rows(values_only=True)
        head = list(next(rows))
        out = w.create_sheet(ws.title)
        out.append(head)
        i = head.index('Routing Team')
        for row in rows:
            if keep(str(row[i] or '').strip()):
                out.append(row)
    w.save(dst)
    r.close()   # Windows keeps an open read_only workbook locked


class Command(BaseCommand):
    help = 'Load all routing teams plus one filtered copy of every dashboard per team group.'

    def add_arguments(self, parser):
        parser.add_argument('--complaints', default=str(sources.path('complaints')))

    def handle(self, *args, **o):
        src, original = o['complaints'], sources.path
        hub = central_snapshot.refresh

        def load(path):   # some blocks read sources.path('complaints') themselves, so point it at the same file
            sources.path = lambda k: Path(path) if k == 'complaints' else original(k)
            call_command('load_integrated', complaints=str(path))

        try:
            with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as tmp:   # some readers keep the file open on Windows
                for g, keep in GROUPS.items():
                    self.stdout.write(f'--- {g}')
                    central_snapshot.refresh = lambda: None   # removed hub page: needs FOPs rows, not shown
                    try:
                        dst = Path(tmp) / f'{g}.xlsx'
                        _filtered(src, dst, keep)
                        with transaction.atomic():
                            load(dst)
                            for s in list(Snapshot.objects.exclude(key__contains='@')):
                                Snapshot.objects.update_or_create(key=f'{s.key}@{g}', defaults={'payload': s.payload})
                    except Exception as e:
                        Snapshot.objects.filter(key__endswith=f'@{g}').delete()
                        self.stderr.write(f'{g} skipped: {e!r}')
            central_snapshot.refresh = hub
            self.stdout.write('--- all teams')
            load(src)
        finally:
            sources.path, central_snapshot.refresh = original, hub
