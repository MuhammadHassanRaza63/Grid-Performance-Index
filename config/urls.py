from django.contrib import admin
from django.urls import include, path
from django.views.generic import RedirectView

urlpatterns = [
    path('admin/', admin.site.urls),
    path('grid/', include('grid_report.urls')),   # Grid Excellence module
    path('grid-report/', RedirectView.as_view(pattern_name='grid_report:report', permanent=False)),  # old link
    path('chat/', include('chat_agent.urls')),    # Z Chatbot
    path('cross/', include('cross_analysis.urls')),  # Cross Analysis module
    path('standing/', include('standing.web.urls')),  # Standing Database (own sign-in page)
    path('', include('dashboard.urls')),
]
