from django.contrib import admin
from django.contrib.auth import views as auth_views
from django.urls import include, path, reverse_lazy
from django.views.generic import RedirectView

from standing.web.views import LandingLoginView

urlpatterns = [
    path('admin/', admin.site.urls),
    # one sign-in page for the whole site (config/loginrequired.py); accounts are made in /admin/
    path('login/', LandingLoginView.as_view(), name='login'),
    path('logout/', auth_views.LogoutView.as_view(next_page=reverse_lazy('home')), name='logout'),
    path('grid/', include('grid_report.urls')),   # Grid Excellence module
    path('grid-report/', RedirectView.as_view(pattern_name='grid_report:report', permanent=False)),  # old link
    path('chat/', include('chat_agent.urls')),    # Z Chatbot
    path('cross/', include('cross_analysis.urls')),  # Cross Analysis module
    path('standing/', include('standing.web.urls')),  # Standing Database (own sign-in page)
    path('update/', include('monthly_update.urls')),  # Monthly update page (staff, only on the PC that holds the Excel files)
    path('', include('dashboard.urls')),
]
