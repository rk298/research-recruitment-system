from django.urls import include, path
from rest_framework.routers import DefaultRouter

from . import views
from .views import (AllocationViewSet, ApplicationViewSet, AvailabilityViewSet,
                    ConsentViewSet, ParticipantViewSet, StudySessionViewSet,
                    StudyViewSet)

router = DefaultRouter()
router.register(r'studies', StudyViewSet)
router.register(r'study-sessions', StudySessionViewSet)
router.register(r'participants', ParticipantViewSet)
router.register(r'availabilities', AvailabilityViewSet)
router.register(r'applications', ApplicationViewSet)
router.register(r'allocations', AllocationViewSet)
router.register(r'consents', ConsentViewSet)

urlpatterns = [
    path('api/', include(router.urls)),

    # front end pages
    path('', views.browse_studies_page, name='browse-studies'),
    path('studies/new/', views.create_study_page, name='create-study'),
    path('my-applications/', views.my_applications_page, name='my-applications'),
    path('consent/', views.consent_page, name='consent'),

    # login / logout
    path('accounts/', include('django.contrib.auth.urls')),
]
