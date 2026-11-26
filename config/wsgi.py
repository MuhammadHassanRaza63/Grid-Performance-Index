"""
WSGI config for config project.

It exposes the WSGI callable as a module-level variable named ``application``
(and ``app``, which is the name Vercel looks for).
"""

import os

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")

try:
    from django.core.wsgi import get_wsgi_application
    application = get_wsgi_application()
except Exception as _startup_error:          # e.g. SECRET_KEY missing on Vercel: show why, instead of a bare FUNCTION_INVOCATION_FAILED
    _msg = f"Site could not start.\n\n{type(_startup_error).__name__}: {_startup_error}\n".encode()

    def application(environ, start_response):
        start_response("500 Internal Server Error", [("Content-Type", "text/plain; charset=utf-8"), ("Content-Length", str(len(_msg)))])
        return [_msg]

# Vercel looks for a module-level "app"
app = application
