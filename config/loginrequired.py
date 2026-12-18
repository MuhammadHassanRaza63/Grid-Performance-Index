"""Sign-in for the whole site.

Every page, the landing page (/) included, and every module (Grid Excellence, Complaints & Fiber,
Cross Analysis, Z Chatbot, Standard Database) with its data needs a signed-in user: anyone else is
sent to the sign-in page (/login/, with ?next=<the page they asked for>), and after sign-in back there
or to the landing page.
Accounts are made by an admin in Django admin (/admin/); there is no self sign-up.
"""
from django.conf import settings
from django.contrib.auth.views import redirect_to_login
from django.http import HttpResponseRedirect
from django.urls import reverse

# open without signing in: the sign-in / sign-out pages (and the old Standard Database
# sign-in link, which only forwards to /login/), static files, Django admin (it has its own staff sign-in),
# and the ElevenLabs voice webhooks (they check X-Voice-Secret themselves)
OPEN_PATHS = {"/standing/login/", "/chat/voice/query/", "/chat/voice/health/"}
OPEN_PREFIXES = ("/admin/",)


class LoginRequiredMiddleware:
    def __init__(self, get_response):
        self.get_response = get_response

    def __call__(self, request):
        path = request.path
        if request.user.is_authenticated or path in OPEN_PATHS or path.startswith(OPEN_PREFIXES) \
                or path.startswith("/" + settings.STATIC_URL.lstrip("/")) or path in (reverse("login"), reverse("logout")):
            response = self.get_response(request)
            # signed-in pages are never kept by a browser or proxy: after sign-out the Back button asks for the sign-in again
            if request.user.is_authenticated and "Cache-Control" not in response:
                response["Cache-Control"] = "private, no-store"
            return response
        if path == "/":   # the site address itself: the plain sign-in page (after sign-in: the landing page)
            return HttpResponseRedirect(reverse("login"))
        return redirect_to_login(request.get_full_path(), reverse("login"))
