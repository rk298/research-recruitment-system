from django.urls import include, path
from rest_framework.routers import DefaultRouter

from .views import (
    AllocationViewSet,
    ApplicationViewSet,
    ApproveResearcherView,
    AvailabilityViewSet,
    ConsentViewSet,
    LoginView,
    LogoutView,
    ParticipantViewSet,
    PasswordResetConfirmView,
    PasswordResetView,
    PendingResearchersListview,
    RegisterView,
    StudySessionViewSet,
    StudyViewSet,
)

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
    path('logout/', LogoutView.as_view(), name='logout'),
    path('password-reset-request/', PasswordResetView.as_view(), name='password-reset-request'),
    path(
        'password-reset-confirm/<uidb64>/<token>/',
        PasswordResetConfirmView.as_view(),
        name='password-reset-confirm',
    ),
    path(
        'admin/unapproved-users/',
        PendingResearchersListview.as_view(),
        name='pending-researchers',
    ),
    path(
        'admin/approve-researcher/<int:id>/',
        ApproveResearcherView.as_view(),
        name='approve-researcher',
    ),
]