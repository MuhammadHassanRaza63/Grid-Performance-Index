from django.contrib.auth.views import LoginView
from django.shortcuts import render
from django.urls import reverse_lazy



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






class LandingLoginView(LoginView):
    """The one sign-in page of the whole site (/login/): the landing page's hero photo with a username / password card."""

    template_name = "site/login.html"
    redirect_authenticated_user = True
    next_page = reverse_lazy("home")   # after sign-in, when no ?next= is given: the landing page with every module
