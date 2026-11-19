from django.urls import include, path
from rest_framework.routers import DefaultRouter
from .views import (AllocationViewSet, ApplicationViewSet, AvailabilityViewSet,
                    ConsentViewSet, LoginView, ParticipantViewSet, RegisterView,
                    StudySessionViewSet, StudyViewSet)

router = DefaultRouter()
router.register(r'studies', StudyViewSet)
router.register(r'study-sessions', StudySessionViewSet)
router.register(r'participants', ParticipantViewSet)
router.register(r'availabilities', AvailabilityViewSet)
router.register(r'applications', ApplicationViewSet)
router.register(r'allocations', AllocationViewSet)
router.register(r'consents', ConsentViewSet)

urlpatterns = [
    path('', include(router.urls)),
    path('register/', RegisterView.as_view(), name='register'),
    path('login/', LoginView.as_view(), name='login'),
]
