from django.urls import path, include
from rest_framework.routers import DefaultRouter
from .views import StudyViewSet, StudySessionViewSet, ParticipantViewSet, AvailabilityViewSet, ApplicationViewSet, AllocationViewSet

router = DefaultRouter()
router.register(r'studies', StudyViewSet)
router.register(r'study-sessions', StudySessionViewSet)
router.register(r'participants', ParticipantViewSet)
router.register(r'availabilities', AvailabilityViewSet)
router.register(r'applications', ApplicationViewSet)
router.register(r'allocations', AllocationViewSet)

urlpatterns = [
    path('api/', include(router.urls)),
]