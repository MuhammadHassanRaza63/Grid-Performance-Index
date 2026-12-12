from django.contrib.auth.views import LoginView
from django.shortcuts import render
from django.urls import reverse_lazy

from standing.ingestion.models import ImportBatch
from standing.ops.models import IssueType


def _page(request, template, nav, **ctx):
    return render(request, f"web/{template}", {"nav": nav, **ctx})


def dashboard(request):
    return _page(request, "dashboard.html", "dashboard", title="Central Database")


def sites(request):
    return _page(request, "sites.html", "sites", title="Sites")


def site_detail(request, site_id):
    return _page(request, "site_detail.html", "sites", title=f"Site {site_id}", site_id=site_id)


def grids(request):
    return _page(request, "grids.html", "grids", title="Grid performance")


def issues(request):
    return _page(request, "issues.html", "issues", title="Operational issues", issue_types=IssueType.choices)




class LandingLoginView(LoginView):
    """Sign-in page. Shows only when data was last refreshed, nothing else from the database."""

    template_name = "web/login.html"
    redirect_authenticated_user = True
    next_page = reverse_lazy("standing:dashboard")   # after sign-in, when no ?next= is given

    def get_context_data(self, **kwargs):
        ctx = super().get_context_data(**kwargs)
        ctx["last_updated"] = (
            ImportBatch.objects.filter(status=ImportBatch.SUCCESS, finished_at__isnull=False)
            .order_by("-finished_at").values_list("finished_at", flat=True).first()
        )
        return ctx
