from django.db import transaction
from django.shortcuts import get_object_or_404
from django.utils import timezone
from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import PermissionDenied
from rest_framework.permissions import IsAuthenticated, IsAuthenticatedOrReadOnly
from rest_framework.response import Response

from .matching import (
    MatchingValidationError, preview_match, recommend_replacement,
    requirement_snapshot, run_match, validate_study_requirements,
)
from .models import (
    Allocation, Application, Availability, MatchingRun, Participant,
    RequirementChange, Study, StudySession,
)
from .serializers import (
    AllocationSerializer, ApplicationSerializer, AvailabilitySerializer,
    MatchingRunRequestSerializer, MatchingRunSerializer, ParticipantSerializer,
    RequirementChangeSerializer, RequirementUpdateSerializer, StudySerializer,
    StudySessionSerializer,
)


def _require_study_owner(study, user):
    if study.researcher_id != user.id:
        raise PermissionDenied('Only the study researcher can review matching results.')

class StudyViewSet(viewsets.ModelViewSet):
    queryset = Study.objects.all().order_by('-created_at')
    serializer_class = StudySerializer
    permission_classes = [IsAuthenticatedOrReadOnly]

    def perform_create(self, serializer):
        if not self.request.user.is_authenticated:
            raise PermissionDenied('Authentication is required to create a study.')
        serializer.save(researcher=self.request.user)

    def perform_update(self, serializer):
        study = self.get_object()
        _require_study_owner(study, self.request.user)
        previous = requirement_snapshot(study)
        updated = serializer.save()
        current = requirement_snapshot(updated)
        requirement_fields = ('eligibility_criteria', 'total_participants', 'experience_target')
        if any(previous[field] != current[field] for field in requirement_fields):
            actor = self.request.user if self.request.user.is_authenticated else updated.researcher
            RequirementChange.objects.create(
                study=updated,
                changed_by=actor,
                previous_requirements=previous,
                new_requirements=current,
            )

    def perform_destroy(self, instance):
        _require_study_owner(instance, self.request.user)
        instance.delete()

    @action(
        detail=True, methods=['post'], url_path='matching/run',
        permission_classes=[IsAuthenticated],
    )
    def matching_run(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        request_serializer = MatchingRunRequestSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        try:
            run = run_match(study, request.user, request_serializer.validated_data['algorithm'])
        except MatchingValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        return Response(MatchingRunSerializer(run).data, status=status.HTTP_201_CREATED)

    @action(
        detail=True, methods=['get'], url_path='matching/results',
        permission_classes=[IsAuthenticated],
    )
    def matching_results(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        latest_run = study.matching_runs.first()
        allocations = study.allocations.filter(status__in=('suggested', 'confirmed')).select_related(
            'participant', 'session', 'matching_run'
        ).order_by('session__starts_at', 'allocation_id')
        return Response({
            'study_id': study.study_id,
            'latest_run': MatchingRunSerializer(latest_run).data if latest_run else None,
            'allocations': AllocationSerializer(allocations, many=True).data,
        })

    @action(
        detail=True, methods=['get'], url_path='matching/history',
        permission_classes=[IsAuthenticated],
    )
    def matching_history(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        return Response({
            'matching_runs': MatchingRunSerializer(
                study.matching_runs.prefetch_related('allocations__participant', 'allocations__session'),
                many=True,
            ).data,
            'requirement_changes': RequirementChangeSerializer(
                study.requirement_changes.all(), many=True
            ).data,
        })

    @action(
        detail=True, methods=['get'], url_path='matching/compare',
        permission_classes=[IsAuthenticated],
    )
    def matching_compare(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        try:
            return Response({
                'optimizer': preview_match(study, 'optimizer'),
                'fcfs': preview_match(study, 'fcfs'),
            })
        except MatchingValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)

    @action(
        detail=True, methods=['patch'], url_path='matching/requirements',
        permission_classes=[IsAuthenticated],
    )
    @transaction.atomic
    def matching_requirements(self, request, pk=None):
        study = self.get_object()
        _require_study_owner(study, request.user)
        request_serializer = RequirementUpdateSerializer(data=request.data)
        request_serializer.is_valid(raise_exception=True)
        previous = requirement_snapshot(study)
        changed_fields = []
        for field in ('eligibility_criteria', 'total_participants', 'experience_target'):
            if field in request_serializer.validated_data:
                setattr(study, field, request_serializer.validated_data[field])
                changed_fields.append(field)
        try:
            validate_study_requirements(study)
        except MatchingValidationError as exc:
            return Response({'detail': str(exc)}, status=status.HTTP_400_BAD_REQUEST)
        study.save(update_fields=changed_fields)
        change = RequirementChange.objects.create(
            study=study,
            changed_by=request.user,
            previous_requirements=previous,
            new_requirements=requirement_snapshot(study),
            reason=request_serializer.validated_data.get('reason', ''),
        )
        return Response({
            'study': StudySerializer(study).data,
            'change': RequirementChangeSerializer(change).data,
        })

class StudySessionViewSet(viewsets.ModelViewSet):
    queryset = StudySession.objects.all()
    serializer_class = StudySessionSerializer
    permission_classes = [IsAuthenticatedOrReadOnly]

    def perform_create(self, serializer):
        _require_study_owner(serializer.validated_data['study'], self.request.user)
        serializer.save()

    def perform_update(self, serializer):
        session = self.get_object()
        _require_study_owner(session.study, self.request.user)
        new_study = serializer.validated_data.get('study', session.study)
        _require_study_owner(new_study, self.request.user)
        serializer.save()

    def perform_destroy(self, instance):
        _require_study_owner(instance.study, self.request.user)
        instance.delete()

class ParticipantViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Participant.objects.all()
    serializer_class = ParticipantSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            applications__study__researcher=self.request.user
        ).distinct().order_by('participant_id')

class AvailabilityViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Availability.objects.all()
    serializer_class = AvailabilitySerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            participant__applications__study__researcher=self.request.user
        ).distinct().order_by('availability_id')

class ApplicationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Application.objects.all()
    serializer_class = ApplicationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(
            study__researcher=self.request.user
        ).select_related('study', 'participant').order_by('application_id')

class AllocationViewSet(viewsets.ReadOnlyModelViewSet):
    queryset = Allocation.objects.all()
    serializer_class = AllocationSerializer
    permission_classes = [IsAuthenticated]

    def get_queryset(self):
        return self.queryset.filter(study__researcher=self.request.user).select_related(
            'study', 'participant', 'session', 'matching_run'
        )

    def _owned_allocation(self, request, lock=False):
        if lock:
            allocation = get_object_or_404(
                self.get_queryset().select_for_update(), pk=self.kwargs['pk']
            )
        else:
            allocation = self.get_object()
        _require_study_owner(allocation.study, request.user)
        return allocation

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    @transaction.atomic
    def confirm(self, request, pk=None):
        allocation = self._owned_allocation(request, lock=True)
        if allocation.status != 'suggested':
            return Response({'detail': 'Only suggested allocations can be confirmed.'}, status=400)
        allocation.status = 'confirmed'
        allocation.decided_at = timezone.now()
        allocation.save(update_fields=['status', 'decided_at'])
        return Response(AllocationSerializer(allocation).data)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    @transaction.atomic
    def reject(self, request, pk=None):
        allocation = self._owned_allocation(request, lock=True)
        if allocation.status != 'suggested':
            return Response({'detail': 'Only suggested allocations can be rejected.'}, status=400)
        allocation.status = 'rejected'
        allocation.decided_at = timezone.now()
        allocation.save(update_fields=['status', 'decided_at'])
        allocation.study.applications.filter(
            participant=allocation.participant, status='selected'
        ).update(status='rejected')
        return Response(AllocationSerializer(allocation).data)

    @action(detail=True, methods=['post'], permission_classes=[IsAuthenticated])
    @transaction.atomic
    def withdraw(self, request, pk=None):
        allocation = self._owned_allocation(request, lock=True)
        if allocation.status not in ('suggested', 'confirmed'):
            return Response({'detail': 'Only active allocations can be withdrawn.'}, status=400)
        allocation.status = 'withdrawn'
        allocation.decided_at = timezone.now()
        allocation.save(update_fields=['status', 'decided_at'])
        allocation.study.applications.filter(participant=allocation.participant).update(status='withdrawn')
        replacement, explanations = recommend_replacement(allocation, request.user)
        allocation.refresh_from_db()
        return Response({
            'withdrawn_allocation': AllocationSerializer(allocation).data,
            'replacement': AllocationSerializer(replacement).data if replacement else None,
            'explanations': explanations,
        })
