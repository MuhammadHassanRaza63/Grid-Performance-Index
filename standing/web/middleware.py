"""Sign-in gate for the Standing Database module only.

The rest of the RCTO Central site stays open, so Django's site-wide LoginRequiredMiddleware
is not used: only paths under the Standing Database prefix (/standing/) need a signed-in user.
"""
from django.contrib.auth.views import redirect_to_login
from django.urls import reverse


class StandingLoginRequiredMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        base = reverse("standing:dashboard")          # "/standing/"
        login = reverse("standing:login")
        if request.path.startswith(base) and request.path != login and not request.user.is_authenticated:
            return redirect_to_login(request.get_full_path(), login)
        return self.get_response(request)
