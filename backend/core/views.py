# --- Imports ---  # pylint: disable=too-many-public-methods,too-many-lines
import csv
import io
import logging
import os
import re
from collections import defaultdict
from threading import Thread

from authentication.models import User
from authentication.permissions import IsAdminUser, IsSuperAdmin
from authentication.utils import (
    generate_otp,
    generate_workplace_confirmation_token,
    send_sms_otp,
    send_via_smtp_api,
    send_workplace_confirmation_email,
    verify_workplace_confirmation_token,
)
from django.conf import settings
from django.core.files.storage import default_storage
from django.db import IntegrityError, connection, transaction
from django.db.models import Q
from django.http import FileResponse, HttpResponse
from django.shortcuts import get_object_or_404
from django.urls import reverse
from django.utils import timezone
from django.views.decorators.clickjacking import xframe_options_exempt
from django_tenants.utils import get_public_schema_name, schema_context
from drf_yasg import openapi
from drf_yasg.utils import swagger_auto_schema
from rest_framework import permissions, status, views, viewsets
from rest_framework.decorators import action
from rest_framework.exceptions import NotFound, PermissionDenied
from rest_framework.filters import OrderingFilter
from rest_framework.pagination import PageNumberPagination
from rest_framework.parsers import FormParser, MultiPartParser
from rest_framework.response import Response
from rest_framework.views import APIView
from tenants.models import Subscription, Tenant

from .models import (
    Assistant,
    CareCallInstruction,
    GenericTerm,
    KeywordLayoutPreference,
    ManagerAuthorizationLog,
    Manufacturer,
    NoteTemplate,
    Patient,
    Placeholder,
    PostOperativeInstruction,
    Product,
    SentNoteHistory,
    Workplace,
    WorkplaceAccessLog,
    WorkplacePreference,
    WorkplaceTermMapping,
)
from .permissions import HasVerifiedWorkplaceAccess, TenantAdminPermission
from .serializers import (
    AssistantSerializer,
    CareCallInstructionSerializer,
    DentistSerializer,
    GenericTermSerializer,
    InfoSheetSerializer,
    ManufacturerSerializer,
    NoteTemplateSerializer,
    PatientCSVUploadSerializer,
    PatientSerializer,
    PlaceholderSerializer,
    PostOperativeInstructionSerializer,
    ProductFileUploadSerializer,
    ProductSerializer,
    WorkplaceAccessVerificationSerializer,
    KeywordLayoutPreferenceSerializer,
    WorkplacePreferenceSerializer,
    WorkplaceSerializer,
    WorkplaceTermMappingSerializer,
    process_patient_csv_file,
)
from .tenant_utils import find_workplace_by_id

# --- Logger --- #
logger = logging.getLogger(__name__)

# --- Pagination --- #


class StandardResultsSetPagination(PageNumberPagination):
    page_size = 10
    page_size_query_param = "page_size"
    max_page_size = 100


class PatientListPagination(PageNumberPagination):
    page_size = 13
    page_size_query_param = "page_size"
    max_page_size = 100


class PlaceholderPagination(PageNumberPagination):
    page_size = 13
    page_size_query_param = "page_size"
    max_page_size = 100


class HealthCheckView(APIView):
    """
    Simple health check endpoint that returns 200 OK.
    Used for monitoring and deployment verification.
    """

    permission_classes = [permissions.AllowAny]
    authentication_classes = []  # No auth needed for health check

    def get(self, request):
        return Response(
            {
                "status": "ok",
                "environment": getattr(settings, "ENVIRONMENT"),
            },
            status=status.HTTP_200_OK,
        )


# --- Core ViewSets (Workplace, Patient, etc.) ---


class WorkplaceViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    A viewset for viewing and editing workplace instances that a user is a member of.
    Provides `list`, `create`, `retrieve`, `update`, and `destroy` actions.
    Access to specific workplaces is controlled by the HasVerifiedWorkplaceAccess permission.
    """

    serializer_class = WorkplaceSerializer
    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def get_queryset(self):
        """
        This view should return a list of all the workplaces.
        Super Admins can see all workplaces in the current schema, while other
        users (including Tenant Admins) can only see the workplaces they are
        members of.
        """
        user = self.request.user
        if getattr(self, "swagger_fake_view", False):
            return Workplace.objects.none()

        if user.is_superuser:
            return Workplace.objects.all()

        return user.workplaces.all()

    def list(self, request, *args, **kwargs):  # pylint: disable = too-many-locals
        """
        Override list to return workplaces from all tenant schemas for super admins.
        For regular users, use default behavior (workplaces from current schema).
        """
        user = request.user
        if user.is_superuser:
            all_workplaces = []
            public_schema_name = get_public_schema_name()

            workplaces_dict = {}

            with schema_context(public_schema_name):
                tenants = list(Tenant.objects.all())

            for tenant in tenants:
                try:
                    with schema_context(tenant.schema_name):
                        tenant_workplaces = Workplace.objects.all()
                        for workplace in tenant_workplaces:
                            serializer = self.get_serializer(workplace)
                            workplace_data = serializer.data
                            # Build a unique composite ID per (tenant, workplace)
                            composite_id = f"{tenant.id}_{workplace.id}"
                            workplace_data["tenant_schema"] = tenant.schema_name
                            workplace_data["tenant_id"] = tenant.id
                            workplace_data["composite_id"] = composite_id
                            workplaces_dict[composite_id] = workplace_data
                except Exception as e:  # pylint: disable = broad-exception-caught
                    logger.warning(
                        "Error processing workplace data, skipping: %s",
                        e,
                        exc_info=True,
                    )
                    continue

            with schema_context(public_schema_name):
                public_workplaces = Workplace.objects.all()
                for workplace in public_workplaces:
                    # Use a namespaced key so public IDs can never collide with tenant composite IDs
                    public_key = f"public_{workplace.id}"
                    if public_key not in workplaces_dict:
                        serializer = self.get_serializer(workplace)
                        workplace_data = serializer.data
                        workplace_data["tenant_schema"] = public_schema_name
                        workplace_data["tenant_id"] = None
                        workplace_data["composite_id"] = public_key
                        workplaces_dict[public_key] = workplace_data

            all_workplaces = list(workplaces_dict.values())
            return Response(all_workplaces, status=status.HTTP_200_OK)

        # For regular users, use default list behavior (workplaces from current schema)
        return super().list(request, *args, **kwargs)

    def perform_create(self, serializer):
        """Set the owner to the current user and add them as a member."""
        workplace = serializer.save(owner=self.request.user)
        workplace.members.add(self.request.user)

        # Send confirmation email if requested and notification email is provided
        if workplace.send_confirmation and workplace.notification_email:
            # Generate secure token
            token = generate_workplace_confirmation_token(
                workplace.id, workplace.notification_email
            )

            # Generate confirmation URL using Django's reverse function
            confirmation_url = self.request.build_absolute_uri(
                reverse("workplace-email-confirmation", args=[token])
            )

            # Send confirmation email asynchronously
            def send_email_async():
                try:
                    send_workplace_confirmation_email(
                        workplace_name=workplace.name or "Your Workplace",
                        notification_email=workplace.notification_email,
                        confirmation_url=confirmation_url,
                    )
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning(
                        "Error during workplace creation: %s", e, exc_info=True
                    )

            email_thread = Thread(target=send_email_async)
            email_thread.daemon = True
            email_thread.start()

            # Reset email_confirmed to False when sending new confirmation
            workplace.email_confirmed = False
            workplace.save()

    def perform_update(self, serializer):
        """Handle workplace updates and send confirmation email if notification_email changed."""
        old_instance = self.get_object()
        old_email = old_instance.notification_email

        # Save the updated instance
        workplace = serializer.save()

        # Check if notification_email was changed and send_confirmation is True
        if (
            workplace.notification_email != old_email
            and workplace.notification_email
            and workplace.send_confirmation
        ):

            # Generate secure token
            token = generate_workplace_confirmation_token(
                workplace.id, workplace.notification_email
            )

            # Generate confirmation URL using Django's reverse function
            confirmation_url = self.request.build_absolute_uri(
                reverse("workplace-email-confirmation", args=[token])
            )

            # Send confirmation email asynchronously
            def send_email_async():
                try:
                    send_workplace_confirmation_email(
                        workplace_name=workplace.name or "Your Workplace",
                        notification_email=workplace.notification_email,
                        confirmation_url=confirmation_url,
                    )
                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning(
                        "Error during workplace update: %s", e, exc_info=True
                    )

            email_thread = Thread(target=send_email_async)
            email_thread.daemon = True
            email_thread.start()

            # Reset email_confirmed to False when email changes
            workplace.email_confirmed = False
            workplace.save()


class AssistantViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    A viewset for viewing and editing assistant instances within a workplace.
    Provides `list`, `create`, `retrieve`, `update`, and `destroy` actions.
    """

    serializer_class = AssistantSerializer
    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def get_queryset(self):
        """Return assistants for workplaces the user is a member of."""
        # Handle Schema Generation (AnonymousUser)
        if getattr(self, "swagger_fake_view", False):
            return Assistant.objects.none()

        if not self.request.user.is_authenticated:
            return Assistant.objects.none()

        user_workplaces = self.request.user.workplaces.all()
        return Assistant.objects.filter(workplace__in=user_workplaces)

    def perform_create(self, serializer):
        """Set the workplace based on the request data."""
        workplace_id = self.request.data.get("workplace")
        if workplace_id:
            workplace, _ = find_workplace_by_id(workplace_id, self.request.user)
            if not workplace:
                raise NotFound("No Workplace matches the given query.")

            # Ensure user has access to this workplace
            if not workplace.members.filter(id=self.request.user.id).exists():
                raise PermissionDenied("You don't have access to this workplace")
            serializer.save(workplace=workplace)
        else:
            return Response(
                {"error": "Workplace ID is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )


class PatientViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    A viewset for viewing and editing patient instances.
    - Admins can access all patients.
    - Regular users can access patients from a specific, verified workplace.
    """

    serializer_class = PatientSerializer
    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]
    pagination_class = PatientListPagination

    def get_object(self):
        """
        Override get_object to handle tenant schema context for admin users.
        """
        user = self.request.user
        workplace_id = self.kwargs.get("workplace_pk")
        patient_id = self.kwargs.get("pk")

        # For admin users, find patient in tenant schemas if needed
        if (user.is_staff or user.is_superuser) and workplace_id and patient_id:
            # Check if tenant_schema is provided in query params
            tenant_schema_param = self.request.query_params.get("tenant_schema", None)

            if tenant_schema_param:
                # Use the provided tenant schema
                try:
                    # Query Tenant from public schema
                    with schema_context(get_public_schema_name()):
                        tenant = Tenant.objects.get(schema_name=tenant_schema_param)
                    # Switch to tenant schema to get patient
                    with schema_context(tenant.schema_name):
                        try:
                            patient = Patient.objects.get(
                                pk=patient_id, workplace_id=workplace_id
                            )
                            return patient
                        except Patient.DoesNotExist as exc:
                            raise NotFound(
                                "No Patient matches the given query."
                            ) from exc
                except Tenant.DoesNotExist as exc:
                    raise NotFound("No Tenant matches the given query.") from exc

            # Find workplace and determine tenant schema
            workplace, tenant_schema = self._find_workplace_in_tenant_schemas(
                workplace_id
            )

            if workplace and tenant_schema and tenant_schema != connection.schema_name:
                # Patient is in a tenant schema, retrieve it from there
                try:
                    with schema_context(tenant_schema):
                        patient = Patient.objects.get(
                            pk=patient_id, workplace_id=workplace_id
                        )
                        return patient
                except Patient.DoesNotExist as exc:
                    raise NotFound("No Patient matches the given query.") from exc
            elif workplace:
                # Patient is in current schema (public schema)
                try:
                    patient = Patient.objects.get(
                        pk=patient_id, workplace_id=workplace_id
                    )
                    return patient
                except Patient.DoesNotExist as exc:
                    raise NotFound("No Patient matches the given query.") from exc

        # Default behavior - use parent's get_object
        return super().get_object()

    @swagger_auto_schema(request_body=PatientSerializer)
    def update(self, request, *args, **kwargs):
        """
        Override update to handle tenant schema context for admin users.
        """
        workplace_id = kwargs.get("workplace_pk")
        if workplace_id:
            # Find workplace and determine tenant schema
            workplace, tenant_schema = self._find_workplace_in_tenant_schemas(
                workplace_id
            )

            if not workplace:

                raise NotFound("No Workplace matches the given query.")

            # Get patient instance (get_object now handles tenant schema lookup)
            instance = self.get_object()

            # Determine the schema where the patient exists
            # If we got the instance, it's already in the correct schema context
            # But we need to ensure serializer and save happen in that schema
            if tenant_schema and tenant_schema != connection.schema_name:
                # Patient is in tenant schema, switch context for serializer and save
                with schema_context(tenant_schema):
                    # Get workplace again in tenant schema context
                    workplace = Workplace.objects.get(pk=workplace_id)
                    # Get patient again in tenant schema context
                    instance = Patient.objects.get(
                        pk=kwargs.get("pk"), workplace_id=workplace_id
                    )
                    # Get base serializer context, then override workplace
                    base_context = super().get_serializer_context()
                    base_context["workplace"] = workplace
                    # Create serializer in tenant schema context
                    serializer = self.get_serializer(
                        instance, data=request.data, partial=False, context=base_context
                    )
                    serializer.is_valid(raise_exception=True)
                    # perform_update will be called in the same schema context
                    self.perform_update(serializer)
                    return Response(serializer.data)

        # Default behavior for current schema
        return super().update(request, *args, **kwargs)

    @swagger_auto_schema(request_body=PatientSerializer)
    def create(self, request, *args, **kwargs):
        """
        Override create to handle tenant schema context for admin users.
        """
        workplace_id = kwargs.get("workplace_pk")
        if workplace_id:
            # Find workplace and determine tenant schema
            workplace, tenant_schema = self._find_workplace_in_tenant_schemas(
                workplace_id
            )

            if not workplace:

                raise NotFound("No Workplace matches the given query.")

            # If workplace is in a tenant schema, switch context before creating serializer
            if tenant_schema and tenant_schema != connection.schema_name:
                with schema_context(tenant_schema):
                    # Get workplace again in the correct schema context to ensure it's schema-aware
                    workplace = Workplace.objects.get(pk=workplace_id)
                    # Get base serializer context, then override workplace to ensure it's from tenant schema
                    base_context = super().get_serializer_context()
                    # Override workplace with the one from tenant schema context
                    base_context["workplace"] = workplace
                    # Create serializer in tenant schema context with explicit workplace
                    # This ensures validation runs in the correct schema (tenant schema)
                    serializer = self.get_serializer(
                        data=request.data,
                        context=base_context,
                    )
                    serializer.is_valid(raise_exception=True)
                    # perform_create will be called in the same schema context
                    # Pass workplace to avoid re-lookup
                    self.perform_create(serializer, workplace=workplace)
                    headers = self.get_success_headers(serializer.data)
                    return Response(
                        serializer.data, status=status.HTTP_201_CREATED, headers=headers
                    )

        # Default behavior for current schema
        return super().create(request, *args, **kwargs)

    @swagger_auto_schema(request_body=PatientSerializer)
    def partial_update(self, request, *args, **kwargs):
        """
        Override partial_update to handle tenant schema context for admin users.
        """
        workplace_id = kwargs.get("workplace_pk")
        if workplace_id:
            # Find workplace and determine tenant schema
            workplace, tenant_schema = self._find_workplace_in_tenant_schemas(
                workplace_id
            )

            if not workplace:
                raise NotFound("No Workplace matches the given query.")

            # Get patient instance (get_object now handles tenant schema lookup)
            instance = self.get_object()

            # Determine the schema where the patient exists
            # If we got the instance, it's already in the correct schema context
            # But we need to ensure serializer and save happen in that schema
            if tenant_schema and tenant_schema != connection.schema_name:
                # Patient is in tenant schema, switch context for serializer and save
                with schema_context(tenant_schema):
                    # Get workplace again in tenant schema context
                    workplace = Workplace.objects.get(pk=workplace_id)
                    # Get patient again in tenant schema context
                    instance = Patient.objects.get(
                        pk=kwargs.get("pk"), workplace_id=workplace_id
                    )
                    # Get base serializer context, then override workplace
                    base_context = super().get_serializer_context()
                    base_context["workplace"] = workplace
                    # Create serializer in tenant schema context
                    serializer = self.get_serializer(
                        instance, data=request.data, partial=True, context=base_context
                    )
                    serializer.is_valid(raise_exception=True)
                    # perform_update will be called in the same schema context
                    self.perform_update(serializer)
                    return Response(serializer.data)

        # Default behavior for current schema
        return super().partial_update(request, *args, **kwargs)

    def get_queryset(self):  # pylint: disable=too-many-branches, too-many-statements
        """
        Filter patients based on the workplace_id from the URL.
        Implements search functionality based on a 'search' query parameter.
        For admins, handles cross-schema queries by finding the correct tenant schema.
        """
        if getattr(self, "swagger_fake_view", False):
            return Patient.objects.none()

        user = self.request.user
        workplace_id_param = self.kwargs.get("workplace_pk")
        if not workplace_id_param:
            return Patient.objects.none()

        # Find workplace and determine tenant schema
        workplace, tenant_schema = find_workplace_by_id(
            workplace_id_param, user, self.request.query_params
        )

        if not workplace:
            return Patient.objects.none()

        # Check permission for regular users
        if not (user.is_staff or user.is_superuser):
            # For regular users, we only check workplaces in current schema
            if not user.workplaces.filter(pk=workplace.id).exists():
                return Patient.objects.none()

        # Query patients based on schema
        if tenant_schema and tenant_schema != connection.schema_name:
            # Workplace is in a different schema, query patients in that schema
            with schema_context(tenant_schema):
                # Apply search if provided
                search_query = self.request.query_params.get("search", None)
                qs = Patient.objects.filter(workplace_id=workplace.id)
                if search_query:
                    qs = qs.filter(
                        Q(patient_name__icontains=search_query)
                        | Q(patient_id__icontains=search_query)
                    )

                tenant_patients = list(qs)

                # Store patients and schema info for list method to handle
                self.request._target_schema = (  # pylint: disable=protected-access
                    tenant_schema
                )
                self.request._target_patients = (  # pylint: disable=protected-access
                    tenant_patients
                )
                queryset = (
                    Patient.objects.none()
                )  # Return empty, list method will handle it
        else:
            # Workplace is in current schema
            queryset = Patient.objects.filter(workplace_id=workplace.id)
            search_query = self.request.query_params.get("search", None)
            if search_query:
                queryset = queryset.filter(
                    Q(patient_name__icontains=search_query)
                    | Q(patient_id__icontains=search_query)
                )

        return queryset

    def list(self, request, *args, **kwargs):  # pylint: disable = too-many-locals
        """
        Override list to handle cross-schema patient queries for admins.
        When admin queries patients from a different tenant schema, we need to
        serialize and return them manually since querysets are schema-bound.
        """
        # IMPORTANT: Call get_queryset() first to populate _target_patients
        # This is because get_queryset() stores the patients in self.request._target_patients
        _queryset = self.get_queryset()  # noqa: F841  # pylint: disable=unused-variable

        # Now check if we have patients from a different schema stored in request
        # Use self.request to ensure we're checking the same object used in get_queryset
        has_target_patients = hasattr(
            self.request, "_target_patients"
        )  # pylint: disable=protected-access
        target_patients = getattr(
            self.request, "_target_patients", None
        )  # pylint: disable=protected-access

        if has_target_patients and target_patients:
            patients = target_patients
            target_schema = getattr(  # pylint: disable=unused-variable
                self.request, "_target_schema", None
            )  # pylint: disable=protected-access

            # Apply search filter if provided
            search_query = self.request.query_params.get("search", None)
            if search_query:
                patients = [
                    p
                    for p in patients
                    if search_query.lower() in (p.patient_name or "").lower()
                    or search_query.lower() in (p.patient_id or "").lower()
                ]

            # Manual pagination
            page_size = self.pagination_class.page_size
            page_param = self.request.query_params.get("page", 1)
            page_size_param = self.request.query_params.get("page_size", page_size)

            try:
                page = int(page_param)
                page_size = int(page_size_param)
            except (ValueError, TypeError):
                page = 1
                page_size = self.pagination_class.page_size

            start_idx = (page - 1) * page_size
            end_idx = start_idx + page_size
            paginated_patients = patients[start_idx:end_idx]

            # Serialize the results
            serializer = self.get_serializer(paginated_patients, many=True)

            # Create pagination response
            total_count = len(patients)
            total_pages = (total_count + page_size - 1) // page_size

            return Response(
                {
                    "count": total_count,
                    "next": (
                        f"?page={page + 1}&page_size={page_size}"
                        if page < total_pages
                        else None
                    ),
                    "previous": (
                        f"?page={page - 1}&page_size={page_size}" if page > 1 else None
                    ),
                    "results": serializer.data,
                }
            )

        # Use default list behavior for normal queries
        return super().list(request, *args, **kwargs)

    def _find_workplace_in_tenant_schemas(self, workplace_id):
        """
        Find workplace across tenant schemas using the centralized utility.
        """
        return find_workplace_by_id(
            workplace_id, self.request.user, self.request.query_params
        )

    def get_serializer_context(self):
        """
        Add workplace to serializer context for validation.
        """
        context = super().get_serializer_context()
        workplace_id = self.kwargs.get("workplace_pk")
        if workplace_id:
            workplace, tenant_schema = self._find_workplace_in_tenant_schemas(
                workplace_id
            )
            if workplace:
                # Store tenant schema for use in perform_create/update
                self.request._target_tenant_schema = (  # pylint: disable=protected-access
                    tenant_schema  # pylint: disable=protected-access
                )
                context["workplace"] = workplace
            else:

                raise NotFound("No Workplace matches the given query.")
        return context

    def perform_create(self, serializer, workplace=None):
        """
        Associate the new patient with the workplace from the URL and set created_by.
        Handles cross-schema workplace lookup for admin users.

        Args:
            serializer: The serializer instance
            workplace: Optional workplace instance (if provided, skips lookup)
        """
        # If workplace is provided (from create override), use it directly
        if workplace:
            serializer.save(workplace=workplace, created_by=self.request.user)
            return

        # Otherwise, perform lookup (fallback for direct calls)
        workplace_id = self.kwargs["workplace_pk"]
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_id)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        # If we're already in the correct schema context (from create override), just save
        # Otherwise, switch context if needed
        if tenant_schema and tenant_schema != connection.schema_name:
            # This should not happen if create() was overridden correctly, but keep as fallback
            with schema_context(tenant_schema):
                # Get workplace again in the correct schema context to ensure it's from the correct DB
                workplace = Workplace.objects.get(pk=workplace.id)
                serializer.save(workplace=workplace, created_by=self.request.user)
        else:
            # Current schema - save normally
            serializer.save(workplace=workplace, created_by=self.request.user)

    def perform_update(self, serializer):
        """
        Set updated_by field on patient update.
        Handles cross-schema workplace lookup for admin users.
        """
        workplace_id = self.kwargs["workplace_pk"]
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_id)

        if not workplace:
            raise NotFound("No Workplace matches the given query.")

        # If workplace is in a different tenant schema, switch context
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                serializer.save(updated_by=self.request.user, updated_at=timezone.now())
        else:
            serializer.save(updated_by=self.request.user, updated_at=timezone.now())

    @swagger_auto_schema(
        method="post",
        request_body=PatientCSVUploadSerializer,
        responses={
            200: openapi.Response(
                "CSV upload successful",
                schema=openapi.Schema(
                    type=openapi.TYPE_OBJECT,
                    properties={
                        "message": openapi.Schema(type=openapi.TYPE_STRING),
                        "total_rows": openapi.Schema(type=openapi.TYPE_INTEGER),
                        "successful": openapi.Schema(type=openapi.TYPE_INTEGER),
                        "failed": openapi.Schema(type=openapi.TYPE_INTEGER),
                        "errors": openapi.Schema(
                            type=openapi.TYPE_ARRAY,
                            items=openapi.Schema(type=openapi.TYPE_OBJECT),
                        ),
                        "created_patients": openapi.Schema(
                            type=openapi.TYPE_ARRAY,
                            items=openapi.Schema(type=openapi.TYPE_OBJECT),
                        ),
                    },
                ),
            ),
            400: openapi.Response("Bad Request"),
        },
    )
    @action(
        detail=False,
        methods=["post"],
        url_path="bulk-upload",
        parser_classes=[MultiPartParser],
        serializer_class=PatientCSVUploadSerializer,
    )
    def bulk_upload(self, request, workplace_pk=None):
        """
        Bulk upload patients via CSV file.

        Expected CSV format:
        - patient_id (required): Unique identifier for the patient
        - patient_name (required): Full name of the patient
        - email (optional): Patient's email address
        - date_of_birth (optional): Date in YYYY-MM-DD, MM/DD/YYYY, DD/MM/YYYY, or YYYY/MM/DD format
        - year_of_birth (optional): Year as integer
        - gender (optional): MALE, FEMALE, OTHER, or PREFER_NOT_TO_SAY
        """
        try:
            # Get workplace
            workplace = get_object_or_404(Workplace, pk=workplace_pk)

            # Check if user has access to this workplace
            if not (request.user.is_staff or request.user.is_superuser):
                if not request.user.workplaces.filter(pk=workplace_pk).exists():
                    return Response(
                        {
                            "error": "You do not have permission to add patients to this workplace."
                        },
                        status=status.HTTP_403_FORBIDDEN,
                    )

            # Validate uploaded file
            serializer = PatientCSVUploadSerializer(data=request.data)
            if not serializer.is_valid():
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

            # Process CSV file using centralized function
            csv_file = serializer.validated_data["file"]
            results = process_patient_csv_file(csv_file, workplace, request.user)

            # Prepare response message
            message = f"CSV processing completed. {results['successful']} patients created successfully"
            if results["failed"] > 0:
                message += f", {results['failed']} failed"
            message += "."

            return Response(
                {
                    "message": message,
                    "total_rows": results["total_rows"],
                    "successful": results["successful"],
                    "failed": results["failed"],
                    "errors": results["errors"],
                    "created_patients": results["created_patients"],
                },
                status=status.HTTP_200_OK,
            )

        except Exception as e:  # pylint: disable = broad-exception-caught
            return Response(
                {"error": f"An error occurred while processing the CSV file: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class WorkplaceRequestAccessView(APIView):
    """
    Step 1 of Workplace Security Challenge: Request an OTP.
    Generates and sends an SMS OTP to the user's registered mobile number.
    """

    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema()
    def post(self, request, workplace_id):
        requesting_user = request.user

        # Admin logic: can request OTP for any workplace's owner
        if (
            requesting_user.is_staff
            or requesting_user.is_superuser
            or (
                hasattr(requesting_user, "role")
                and requesting_user.role in ["Super Admin", "Support Staff"]
            )
        ):
            workplace = get_object_or_404(Workplace, id=workplace_id)
            target_user = workplace.owner
            if not target_user or not target_user.mobile_phone_number:
                return Response(
                    {
                        "error": "The workplace owner does not have a registered mobile number."
                    },
                    status=status.HTTP_400_BAD_REQUEST,
                )
        # Regular user logic: must be a member
        else:
            workplace = get_object_or_404(
                Workplace, id=workplace_id, members=requesting_user
            )
            target_user = requesting_user

        otp = generate_otp()
        WorkplaceAccessLog.objects.update_or_create(
            user=target_user,
            workplace=workplace,
            defaults={
                "otp": otp,
                "otp_created_at": timezone.now(),
                "last_verified_at": None,  # Reset verification on new OTP request
            },
        )
        send_sms_otp(target_user.mobile_phone_number, otp)

        return Response(
            {"message": f"An OTP has been sent to {target_user.username}."},
            status=status.HTTP_200_OK,
        )


class WorkplaceVerifyAccessView(APIView):
    """
    Step 2 of Workplace Security Challenge: Verify the OTP.
    """

    permission_classes = [permissions.IsAuthenticated]

    @swagger_auto_schema(request_body=WorkplaceAccessVerificationSerializer)
    def post(
        self, request, workplace_id
    ):  # pylint: disable = too-many-return-statements
        user = request.user
        workplace = get_object_or_404(Workplace, id=workplace_id)

        # Admin logic: bypass OTP check but still create/update log entry for consistency
        if (
            user.is_staff
            or user.is_superuser
            or (
                hasattr(user, "role")
                and user.role in ["Super Admin", "Support Staff", "Tenant Admin"]
            )
        ):
            # Admins bypass OTP check but still update last_verified_at for consistency
            log, created = WorkplaceAccessLog.objects.get_or_create(
                user=user,
                workplace=workplace,
                defaults={
                    "otp": None,
                    "otp_created_at": None,
                    "last_verified_at": timezone.now(),
                },
            )
            if not created:
                # Update existing log entry
                log.last_verified_at = timezone.now()
                log.save(update_fields=["last_verified_at"])

            return Response(
                {"message": "Admin access verified successfully."},
                status=status.HTTP_200_OK,
            )

        # Regular user logic: must be a member and provide a valid OTP
        if not workplace.members.filter(id=user.id).exists():
            return Response(
                {"error": "You are not a member of this workplace."},
                status=status.HTTP_403_FORBIDDEN,
            )

        serializer = WorkplaceAccessVerificationSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        otp = serializer.validated_data["otp"]

        try:
            # First try to find log entry with matching OTP
            log = WorkplaceAccessLog.objects.get(
                user=user, workplace=workplace, otp=otp
            )
        except WorkplaceAccessLog.DoesNotExist:
            # If no exact match, try to find the most recent log entry for this user/workplace
            # This handles cases where OTP might have been regenerated
            log = (
                WorkplaceAccessLog.objects.filter(user=user, workplace=workplace)
                .order_by("-otp_created_at")
                .first()
            )

            if not log:
                return Response(
                    {"error": "No OTP found. Please request a new OTP."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            # Check if the provided OTP matches the stored OTP
            if log.otp != otp:
                return Response(
                    {"error": "Invalid OTP. Please check and try again."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            if log.is_expired():
                return Response(
                    {"error": "OTP has expired. Please request a new OTP."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # Update last_verified_at with current timestamp (for both exact match and fallback cases)
        try:
            with transaction.atomic():
                log.last_verified_at = timezone.now()
                log.save(
                    update_fields=["last_verified_at"]
                )  # Explicitly update this field

            # Verify the update was successful by refreshing from DB
            log.refresh_from_db()
            if not log.last_verified_at:
                logger.error(
                    "Failed to update last_verified_at for user %s, workplace %s in tenant schema",
                    user.id,
                    workplace.id,
                )
                return Response(
                    {
                        "error": "Failed to update verification timestamp. Please try again."
                    },
                    status=status.HTTP_500_INTERNAL_SERVER_ERROR,
                )

            return Response(
                {"message": "Workplace access verified successfully."},
                status=status.HTTP_200_OK,
            )
        except Exception as e:  # pylint: disable = broad-exception-caught
            # Log the error for debugging
            logger.error(
                "Error updating last_verified_at for user %s, workplace %s: %s",
                user.id,
                workplace.id,
                str(e),
            )
            return Response(
                {"error": f"An error occurred during verification: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class NoteTemplateViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    API endpoint that allows note templates to be viewed or edited.
    """

    serializer_class = NoteTemplateSerializer
    permission_classes = [permissions.IsAuthenticated, TenantAdminPermission]
    pagination_class = StandardResultsSetPagination

    def _group_templates_by_category(
        self, queryset
    ):  # pylint: disable=protected-access
        """Return templates grouped by Template_Category in a fixed order.

        This helper is reused by both the legacy `list(..., group_by=category)`
        path and the dedicated `grouped-by-category` action.
        """
        # Resolve the concrete list of template objects, handling the
        # cross-schema cached queryset used for super-admin views.
        if hasattr(queryset, "_result_cache") and queryset._result_cache is not None:
            templates = list(queryset._result_cache)  # pylint: disable=protected-access
        else:
            templates = list(queryset.all())

        category_order = [
            "Mandatory Clinical Notes",
            "Diagnostic Services",
            "Preventive, Prophylactic...",
            "Periodontics",
            "Oral Surgery",
            "Endodontics",
            "Restorative Services",
            "Prosthodontics",
            "Dentures & Maxillofacial",
            "Orthodontics",
            "Miscellaneous Services",
        ]

        grouped = defaultdict(list)
        for template in templates:
            raw_category = getattr(template, "Template_Category", None)
            if not raw_category:
                continue

            if isinstance(raw_category, (list, tuple)):
                categories = [c.strip() for c in raw_category if c and str(c).strip()]
            else:
                raw_str = str(raw_category)
                parts = raw_str.split("||") if "||" in raw_str else [raw_str]
                categories = [c.strip() for c in parts if c and str(c).strip()]

            for category in categories:
                grouped[category].append(template)

        def serialize_list(objs):
            serializer = self.get_serializer(objs, many=True)
            return serializer.data

        ordered = []

        # 1) Predefined categories in a fixed order
        for cat in category_order:
            templates_for_cat = grouped.get(cat, [])
            ordered.append(
                {"category": cat, "templates": serialize_list(templates_for_cat)}
            )
            if cat in grouped:
                del grouped[cat]

        # 2) Any remaining categories (custom ones), sorted alphabetically
        for cat in sorted(grouped.keys()):
            ordered.append({"category": cat, "templates": serialize_list(grouped[cat])})

        return ordered

    @action(detail=False, methods=["get"], url_path="grouped-by-category")
    def grouped_by_category(self, request, *args, **kwargs):
        """Dedicated endpoint to get templates grouped by Template_Category.

        URL: /api/note-templates/grouped-by-category/
        """
        queryset = self.get_queryset()
        ordered = self._group_templates_by_category(queryset)
        return Response(ordered)

    def list(
        self, request, *args, **kwargs
    ):  # pylint: disable=too-many-locals,protected-access
        """
        Override list to handle cross-schema querysets properly.

        For backward compatibility, `?group_by=category` still returns the
        grouped-by-category structure. New code should prefer the
        `grouped-by-category` action instead.
        """
        queryset = self.get_queryset()

        group_by = request.query_params.get("group_by")
        if group_by == "category":
            ordered = self._group_templates_by_category(queryset)
            return Response(ordered)

        # Default path: existing behaviour with pagination
        # If we have a custom queryset with cached results, handle pagination manually
        if (
            hasattr(queryset, "_result_cache") and queryset._result_cache is not None
        ):  # pylint: disable=protected-access
            templates = queryset._result_cache  # pylint: disable=protected-access

            # Manual pagination
            page_size = 10  # Default page size
            page_param = request.query_params.get("page", 1)
            page_size_param = request.query_params.get("page_size", page_size)

            try:
                page = int(page_param)
                page_size = int(page_size_param)
            except (ValueError, TypeError):
                page = 1
                page_size = 10

            start_idx = (page - 1) * page_size
            end_idx = start_idx + page_size

            paginated_templates = templates[start_idx:end_idx]

            # Serialize the results
            serializer = self.get_serializer(paginated_templates, many=True)

            # Create pagination response
            total_count = len(templates)
            total_pages = (total_count + page_size - 1) // page_size

            return Response(
                {
                    "count": total_count,
                    "next": f"?page={page + 1}" if page < total_pages else None,
                    "previous": f"?page={page - 1}" if page > 1 else None,
                    "results": serializer.data,
                }
            )

        # Use default pagination for normal querysets
        return super().list(request, *args, **kwargs)

    @swagger_auto_schema(request_body=NoteTemplateSerializer)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @swagger_auto_schema(request_body=NoteTemplateSerializer)
    def update(self, request, *args, **kwargs):
        """
        Override update to handle cross-schema template access for global templates.
        If tenant admin tries to update a global template, create a tenant-specific copy.
        """
        template = self._get_template_cross_schema(kwargs.get("pk"))
        if not template:
            return Response(
                {"detail": "No NoteTemplate matches the given query."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # For global templates accessed by Tenant Admin via PUT, skip permission check
        # because we'll create a copy (which is allowed)
        # The permission class blocks direct updates to global templates, but we handle it by creating a copy
        if not (
            template.is_global_template
            and connection.schema_name != get_public_schema_name()
            and request.user.role == "Tenant Admin"
        ):
            # Check permissions for non-global templates or Super Admin operations
            self.check_object_permissions(request, template)

        # If tenant admin tries to update a global template, create tenant-specific copy
        if (
            template.is_global_template
            and connection.schema_name != get_public_schema_name()
        ):
            # Get current tenant
            current_schema = connection.schema_name
            tenant = Tenant.objects.get(schema_name=current_schema)

            # Check if tenant-specific copy already exists
            with schema_context(current_schema):
                existing_copy = NoteTemplate.objects.filter(
                    parent_global_template_id=template.id, scope="TENANT"
                ).first()

                if existing_copy:
                    # Update existing tenant copy
                    serializer = self.get_serializer(existing_copy, data=request.data)
                    serializer.is_valid(raise_exception=True)
                    # Mark as customized
                    serializer.save(
                        sync_status="custom",
                        template_name=f"{serializer.validated_data.get('template_name', template.template_name)} - {tenant.name}",
                    )
                    return Response(serializer.data)

                # Create new tenant-specific copy with tenant name in title
                serializer = self.get_serializer(data=request.data)
                serializer.is_valid(raise_exception=True)

                # Create tenant copy
                tenant_template = serializer.save(
                    scope="TENANT",
                    is_global_template=False,
                    parent_global_template_id=template.id,
                    global_template_version=template.global_template_version,
                    sync_status="custom",
                    template_name=f"{serializer.validated_data.get('template_name', template.template_name)} - {tenant.name}",
                )
                return Response(self.get_serializer(tenant_template).data)

        # For global templates in public schema (Super Admin only)
        if template.is_global_template:
            with schema_context(get_public_schema_name()):
                serializer = self.get_serializer(template, data=request.data)
                serializer.is_valid(raise_exception=True)
                serializer.save()
                return Response(serializer.data)

        # Regular tenant template update
        serializer = self.get_serializer(template, data=request.data)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    @action(detail=True, methods=["post"], url_path="duplicate")
    def duplicate(self, request, *args, **kwargs):
        """Duplicate an existing note template, copying all fields but
        allowing the caller to override the template_name.

        In tenant schemas we always create a TENANT-scoped, non-global
        copy so we never violate model validation constraints such as
        "Only global templates can have GLOBAL scope".
        """
        # Restrict duplication to superusers only
        if not request.user.is_superuser:
            return Response(
                {"detail": "Only superusers can duplicate templates."},
                status=status.HTTP_403_FORBIDDEN,
            )

        template = self._get_template_cross_schema(kwargs.get("pk"))
        if not template:
            return Response(
                {"detail": "No NoteTemplate matches the given query."},
                status=status.HTTP_404_NOT_FOUND,
            )

        if not template.is_global_template:
            self.check_object_permissions(request, template)

        new_name = (
            request.data.get("template_name") or f"{template.template_name} (Copy)"
        )

        current_schema = connection.schema_name
        public_schema = get_public_schema_name()

        # Reload via ORM to avoid any stale state
        original = NoteTemplate.objects.get(pk=template.id)
        original.pk = None
        original.id = None
        original.template_name = new_name

        if current_schema == public_schema:
            # In public schema, the clone must be a global template with GLOBAL scope.
            original.is_global_template = True
            original.scope = "GLOBAL"
            original.parent_global_template_id = None
        else:
            # In tenant schemas, the clone must be non-global with non-GLOBAL scope.
            original.is_global_template = False
            # Default tenant scope; if source was GLOBAL or had GLOBAL scope, normalize.
            if original.scope == "GLOBAL" or template.is_global_template:
                original.scope = "TENANT"
            # Preserve linkage to global parent when duplicating a global template
            if template.is_global_template:
                original.parent_global_template_id = template.id
                original.global_template_version = template.global_template_version

        # This will run NoteTemplate.clean() and raise if still invalid
        original.save()

        return Response(
            self.get_serializer(original).data, status=status.HTTP_201_CREATED
        )

    @swagger_auto_schema(request_body=NoteTemplateSerializer)
    def partial_update(self, request, *args, **kwargs):
        """
        Override partial_update to handle cross-schema template access for global templates.
        If tenant admin tries to update a global template, create a tenant-specific copy.
        """
        template = self._get_template_cross_schema(kwargs.get("pk"))
        if not template:
            return Response(
                {"detail": "No NoteTemplate matches the given query."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # For global templates accessed by Tenant Admin via PATCH, skip permission check
        # because we'll create a tenant copy (which is allowed)
        if not (
            template.is_global_template
            and connection.schema_name != get_public_schema_name()
            and request.user.role == "Tenant Admin"
        ):
            # Check permissions for non-global templates or Super Admin operations
            self.check_object_permissions(request, template)

        # If tenant admin tries to update a global template, create tenant-specific copy
        if (
            template.is_global_template
            and connection.schema_name != get_public_schema_name()
        ):
            # Get current tenant
            current_schema = connection.schema_name
            tenant = Tenant.objects.get(schema_name=current_schema)

            # Check if tenant-specific copy already exists
            with schema_context(current_schema):
                existing_copy = NoteTemplate.objects.filter(
                    parent_global_template_id=template.id, scope="TENANT"
                ).first()

                if existing_copy:
                    # Update existing tenant copy
                    serializer = self.get_serializer(
                        existing_copy, data=request.data, partial=True
                    )
                    serializer.is_valid(raise_exception=True)
                    # Mark as customized
                    template_name = serializer.validated_data.get(
                        "template_name", existing_copy.template_name
                    )
                    if not template_name.endswith(f" - {tenant.name}"):
                        template_name = f"{template_name} - {tenant.name}"
                    serializer.save(sync_status="custom", template_name=template_name)
                    return Response(serializer.data)

                # Create new tenant-specific copy with tenant name in title
                serializer = self.get_serializer(data=request.data, partial=True)
                serializer.is_valid(raise_exception=True)

                # Get template name from request or use original
                template_name = serializer.validated_data.get(
                    "template_name", template.template_name
                )
                if not template_name.endswith(f" - {tenant.name}"):
                    template_name = f"{template_name} - {tenant.name}"

                # Create tenant copy
                tenant_template = serializer.save(
                    scope="TENANT",
                    is_global_template=False,
                    parent_global_template_id=template.id,
                    global_template_version=template.global_template_version,
                    sync_status="custom",
                    template_name=template_name,
                )
                return Response(self.get_serializer(tenant_template).data)

        # For global templates in public schema (Super Admin only)
        if template.is_global_template:
            with schema_context(get_public_schema_name()):
                serializer = self.get_serializer(
                    template, data=request.data, partial=True
                )
                serializer.is_valid(raise_exception=True)
                serializer.save()
                return Response(serializer.data)

        # Regular tenant template update
        serializer = self.get_serializer(template, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()
        return Response(serializer.data)

    def _get_template_cross_schema(self, template_id):
        """
        Helper method to get template with cross-schema support for global templates
        """

        template = None

        # First try to get template from current schema
        try:
            template = NoteTemplate.objects.get(id=template_id)
        except NoteTemplate.DoesNotExist:
            # If not found and we're in tenant schema, try public schema for global templates
            if connection.schema_name != get_public_schema_name():
                try:
                    with schema_context(get_public_schema_name()):
                        template = NoteTemplate.objects.get(
                            id=template_id, is_global_template=True
                        )
                except NoteTemplate.DoesNotExist:
                    pass

        return template

    def retrieve(  # pylint: disable=too-many-return-statements, too-many-branches
        self, request, *args, **kwargs
    ):
        """
        Override retrieve to handle cross-schema template access for global templates.
        Tenant Admins can view global templates (read-only) to create copies.
        """
        template = self._get_template_cross_schema(kwargs.get("pk"))
        if not template:
            return Response(
                {"detail": "No NoteTemplate matches the given query."},
                status=status.HTTP_404_NOT_FOUND,
            )

        # For global templates accessed by Tenant Admin, allow read access
        # The permission class will handle write operations (PUT/PATCH/DELETE)
        if (
            template.is_global_template
            and connection.schema_name != get_public_schema_name()
        ):
            user = request.user
            if user.role == "Tenant Admin" and request.method in [
                "GET",
                "HEAD",
                "OPTIONS",
            ]:
                # Allow read access - Tenant Admin can view global templates to create copies
                serializer = self.get_serializer(template)
                return Response(serializer.data)

        # Check permissions for all other cases
        self.check_object_permissions(request, template)

        # Serialize and return
        serializer = self.get_serializer(template)
        return Response(serializer.data)

    def get_queryset(self):
        """
        This view should return a list of all templates based on user role:
        - Superadmins see all templates from current schema + global templates from public schema.
        - Staff users see all templates for workplaces they are members of, plus global and personal templates.
        - Regular users see global templates, their own personal templates, and templates for workplaces they are members of.

        Supports search functionality via 'search' query parameter.
        """
        if getattr(self, "swagger_fake_view", False):
            return NoteTemplate.objects.none()

        user = self.request.user

        if user.is_superuser:
            # Super admins see all templates from current schema
            current_templates = list(NoteTemplate.objects.all())

            # If in tenant schema, also include global templates from public schema
            if connection.schema_name != get_public_schema_name():
                try:
                    with schema_context(get_public_schema_name()):
                        global_templates = list(
                            NoteTemplate.objects.filter(is_global_template=True)
                        )

                    # Combine templates from both schemas
                    all_templates = current_templates + global_templates

                    # Create a custom queryset-like object that contains all templates

                    queryset = NoteTemplate.objects.none()
                    queryset._result_cache = (  # pylint: disable=protected-access
                        all_templates
                    )
                    queryset._prefetch_done = True  # pylint: disable=protected-access

                except Exception as e:  # pylint: disable = broad-exception-caught
                    logger.warning("Error fetching global templates: %s", e)
                    queryset = NoteTemplate.objects.all()
            else:
                queryset = NoteTemplate.objects.all()
        else:
            # Tenant Admin or regular user in tenant schema
            if connection.schema_name != get_public_schema_name():
                # In tenant schema - show tenant templates + global templates (read-only)
                current_templates = list(
                    NoteTemplate.objects.filter(
                        is_global_template=False,
                        scope__in=["TENANT", "WORKPLACE", "USER"],
                    )
                )

                # Also include global templates from public schema (read-only for reference)
                try:
                    with schema_context(get_public_schema_name()):
                        global_templates = list(
                            NoteTemplate.objects.filter(
                                is_global_template=True, scope="GLOBAL"
                            )
                        )

                    # Combine templates from both schemas
                    all_templates = current_templates + global_templates

                    # Create a custom queryset-like object that contains all templates
                    queryset = NoteTemplate.objects.none()
                    queryset._result_cache = (  # pylint: disable=protected-access
                        all_templates
                    )
                    queryset._prefetch_done = True  # pylint: disable=protected-access

                except Exception as e:  # pylint: disable=broad-exception-caught
                    logger.warning("Error fetching global templates: %s", e)
                    # Fallback to tenant templates only
                    queryset = NoteTemplate.objects.filter(
                        is_global_template=False,
                        scope__in=["TENANT", "WORKPLACE", "USER"],
                    )
            else:
                # In public schema but not superuser - should not happen, but handle gracefully
                workplace_ids = (
                    user.workplaces.values_list("id", flat=True)
                    if hasattr(user, "workplaces")
                    else []
                )
                queryset = NoteTemplate.objects.filter(
                    Q(scope=NoteTemplate.TemplateScope.GLOBAL)
                    | Q(owner=user)
                    | Q(
                        workplace_id__in=workplace_ids,
                        scope=NoteTemplate.TemplateScope.WORKPLACE,
                    )
                ).distinct()

        # Handle search and ordering for cross-schema results
        search_query = self.request.query_params.get("search", None)

        # If we have a custom queryset with cached results, handle manually
        if (
            hasattr(queryset, "_result_cache")
            and queryset._result_cache is not None  # pylint: disable=protected-access
        ):
            templates = queryset._result_cache  # pylint: disable=protected-access

            # Apply search filter
            if search_query:
                templates = [
                    t
                    for t in templates
                    if search_query.lower() in t.template_name.lower()
                ]

            # Apply ordering
            templates.sort(key=lambda x: (x.updated_at, x.template_name), reverse=True)

            # Create a new queryset with filtered and ordered results
            final_queryset = NoteTemplate.objects.none()
            final_queryset._result_cache = templates  # pylint: disable=protected-access
            final_queryset._prefetch_done = True  # pylint: disable=protected-access

            return final_queryset

        # Normal queryset - apply filters and ordering
        if search_query:
            queryset = queryset.filter(Q(template_name__icontains=search_query))

        return queryset.order_by("-updated_at", "template_name")

    def perform_create(self, serializer):
        """
        Automatically set owner or workplace based on scope.
        Handle global template creation in public schema.
        """
        scope = serializer.validated_data.get("scope")
        if scope == NoteTemplate.TemplateScope.USER:
            serializer.save(owner=self.request.user)
        elif scope == NoteTemplate.TemplateScope.GLOBAL:
            # Only Super Admins can create global templates
            if self.request.user.role != "Super Admin":
                raise PermissionDenied("Only Super Admins can create global templates")

            # Global templates must be created in public schema

            current_schema = connection.schema_name

            # Always create global templates in public schema
            if current_schema != get_public_schema_name():
                with schema_context(get_public_schema_name()):
                    serializer.save(is_global_template=True, scope="GLOBAL")
            else:
                serializer.save(is_global_template=True, scope="GLOBAL")
        elif scope == NoteTemplate.TemplateScope.WORKPLACE:
            workplace = serializer.validated_data.get("workplace")
            if not workplace:
                raise serializer.ValidationError(
                    "Workplace scope requires a workplace."
                )
            serializer.save(workplace=workplace)


# --- Note Template Components ---


class PlaceholderViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    API endpoint that allows placeholders to be viewed or edited.
    Super Admins and Tenant Admins can create and manage placeholders.
    """

    queryset = Placeholder.objects.all()
    serializer_class = PlaceholderSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = PlaceholderPagination
    filter_backends = [OrderingFilter]
    ordering_fields = ["name", "tag", "created_at"]
    ordering = ["name"]  # Default ordering by name

    def get_queryset(self):
        """
        Super Admins and Tenant Admins can view and manage placeholders.
        """
        return Placeholder.objects.all()

    def list(self, request, *args, **kwargs):
        """
        List placeholders from both tenant and public schemas.
        Public placeholders are included unless shadowed by a tenant placeholder of the same name.
        """
        queryset = self.filter_queryset(self.get_queryset())
        items = list(queryset)

        public_schema = get_public_schema_name()
        if connection.schema_name != public_schema:
            with schema_context(public_schema):
                public_items = list(Placeholder.objects.all().order_by("name"))

                # Filter out public placeholders that are shadowed by tenant placeholders (same name)
                tenant_names = {p.name for p in items}
                public_items = [p for p in public_items if p.name not in tenant_names]

                # Combine lists
                items.extend(public_items)

                # Sort combined list by name
                items.sort(key=lambda p: p.name.lower())

        page = self.paginate_queryset(items)
        if page is not None:
            serializer = self.get_serializer(page, many=True)
            return self.get_paginated_response(serializer.data)

        serializer = self.get_serializer(items, many=True)
        return Response(serializer.data)

    def perform_create(self, serializer):
        """
        Super Admins and Tenant Admins can create placeholders.
        """

        user = self.request.user
        if user.role not in ["Super Admin", "Tenant Admin"]:
            raise PermissionDenied(
                "Only Super Admins or Tenant Admins can create placeholders."
            )
        serializer.save()

    def perform_update(self, serializer):
        """
        Super Admins and Tenant Admins can update placeholders.
        """
        user = self.request.user
        if user.role not in ["Super Admin", "Tenant Admin"]:
            raise PermissionDenied(
                "Only Super Admins or Tenant Admins can update placeholders."
            )
        serializer.save()

    def perform_destroy(self, instance):
        """
        Super Admins and Tenant Admins can delete placeholders.
        """
        user = self.request.user
        if user.role not in ["Super Admin", "Tenant Admin"]:
            raise PermissionDenied(
                "Only Super Admins or Tenant Admins can delete placeholders."
            )
        instance.delete()


class PostOperativeInstructionViewSet(
    viewsets.ModelViewSet
):  # pylint: disable=too-many-ancestors
    """
    API endpoint that allows post-operative instructions to be viewed or edited.
    Supports both script-based and PDF-based post-operative instructions.
    """

    serializer_class = PostOperativeInstructionSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination
    parser_classes = [MultiPartParser, FormParser]

    def get_queryset(self):
        """Return post-op instructions visible to the current user.

        Behaviour:
        - In tenant schemas: return a combined list of
          * tenant-specific instructions (workplace NULL or in user's workplaces), and
          * global instructions from the public schema (workplace NULL).
        - In public schema: behave as before, returning instructions
          visible in the current schema only.
        """
        user = self.request.user
        if user.is_anonymous:
            return PostOperativeInstruction.objects.none()

        user_workplaces = user.workplaces.all()

        # If we are in a tenant schema, merge tenant-local and public-global instructions
        if connection.schema_name != get_public_schema_name():
            # Tenant-local instructions
            current_instructions = list(
                PostOperativeInstruction.objects.filter(
                    Q(workplace__isnull=True) | Q(workplace__in=user_workplaces)
                ).distinct()
            )

            # Global instructions from public schema (workplace is NULL)
            try:
                with schema_context(get_public_schema_name()):
                    public_instructions = list(
                        PostOperativeInstruction.objects.filter(
                            workplace__isnull=True
                        ).distinct()
                    )

                all_instructions = current_instructions + public_instructions

                queryset = PostOperativeInstruction.objects.none()
                queryset._result_cache = (  # pylint: disable=protected-access
                    all_instructions
                )
                queryset._prefetch_done = True  # pylint: disable=protected-access
                return queryset
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Error fetching global post-op instructions: %s", e, exc_info=True
                )
                return PostOperativeInstruction.objects.filter(
                    Q(workplace__isnull=True) | Q(workplace__in=user_workplaces)
                ).distinct()

        # Public schema or fallback: original behaviour
        return PostOperativeInstruction.objects.filter(
            Q(workplace__isnull=True) | Q(workplace__in=user_workplaces)
        ).distinct()

    def retrieve(self, request, *args, **kwargs):
        """Retrieve a post-op instruction with cross-schema support.

        When called from a tenant schema, we may have returned a combined
        list of tenant + public instructions in list/search. This method
        ensures that a detail request for an ID that only exists in the
        public schema (global instruction) still works in read-only mode.
        """
        pk = kwargs.get("pk")

        # First try current schema
        try:
            obj = PostOperativeInstruction.objects.get(pk=pk)
        except PostOperativeInstruction.DoesNotExist:
            # If in tenant schema, try public schema for global instructions
            if connection.schema_name != get_public_schema_name():
                try:
                    with schema_context(get_public_schema_name()):
                        obj = PostOperativeInstruction.objects.get(pk=pk)
                except PostOperativeInstruction.DoesNotExist:
                    return Response(
                        {
                            "detail": "No PostOperativeInstruction matches the given query."
                        },
                        status=status.HTTP_404_NOT_FOUND,
                    )
            else:
                return Response(
                    {"detail": "No PostOperativeInstruction matches the given query."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        serializer = PostOperativeInstructionSerializer(
            obj, context={"request": request}
        )
        return Response(serializer.data)


class CareCallInstructionViewSet(
    viewsets.ModelViewSet
):  # pylint: disable=too-many-ancestors
    """
    API endpoint that allows care call instructions to be viewed or edited.
    """

    serializer_class = CareCallInstructionSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination

    def get_queryset(self):
        """Return care-call instructions visible to the current user.

        Behaviour mirrors PostOperativeInstructionViewSet:
        - In tenant schemas: combine tenant-local and public-global
          care-call instructions.
        - In public schema: use local instructions only.
        """
        user = self.request.user
        if user.is_anonymous:
            return CareCallInstruction.objects.none()

        user_workplaces = user.workplaces.all()

        if connection.schema_name != get_public_schema_name():
            current_instructions = list(
                CareCallInstruction.objects.filter(
                    Q(workplace__isnull=True) | Q(workplace__in=user_workplaces)
                ).distinct()
            )

            try:
                with schema_context(get_public_schema_name()):
                    public_instructions = list(
                        CareCallInstruction.objects.filter(
                            workplace__isnull=True
                        ).distinct()
                    )

                all_instructions = current_instructions + public_instructions

                queryset = CareCallInstruction.objects.none()
                queryset._result_cache = (  # pylint: disable=protected-access
                    all_instructions
                )
                queryset._prefetch_done = True  # pylint: disable=protected-access
                return queryset
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Error fetching global care-call instructions: %s",
                    e,
                    exc_info=True,
                )
                return CareCallInstruction.objects.filter(
                    Q(workplace__isnull=True) | Q(workplace__in=user_workplaces)
                ).distinct()

        return CareCallInstruction.objects.filter(
            Q(workplace__isnull=True) | Q(workplace__in=user_workplaces)
        ).distinct()

    def retrieve(self, request, *args, **kwargs):
        """Retrieve a care-call instruction with cross-schema support.

        Mirrors PostOperativeInstructionViewSet.retrieve so that IDs that
        only exist in the public schema can still be viewed from tenant
        domains.
        """
        pk = kwargs.get("pk")

        try:
            obj = CareCallInstruction.objects.get(pk=pk)
        except CareCallInstruction.DoesNotExist:
            if connection.schema_name != get_public_schema_name():
                try:
                    with schema_context(get_public_schema_name()):
                        obj = CareCallInstruction.objects.get(pk=pk)
                except CareCallInstruction.DoesNotExist:
                    return Response(
                        {"detail": "No CareCallInstruction matches the given query."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
            else:
                return Response(
                    {"detail": "No CareCallInstruction matches the given query."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        serializer = CareCallInstructionSerializer(obj, context={"request": request})
        return Response(serializer.data)


# --- Product & Inventory Management ---


class ProductUploadViewSet(views.APIView):
    """
    Handles bulk uploading of products from a single CSV file.

    This view provides a one-step process to upload a CSV containing
    product information. It parses the file and creates or updates
    products, manufacturers, and categories (GenericTerm) in the database.
    The CSV must contain the headers: `product_name`, `manufacturer`, `category`.
    """

    permission_classes = [permissions.IsAdminUser]
    parser_classes = (MultiPartParser, FormParser)
    serializer_class = ProductFileUploadSerializer

    def _process_row(self, row):  # pylint: disable=too-many-locals
        """Processes a single row from the CSV file to create/update a product."""

        def get_value_from_row(keys):
            for key in keys:
                if key in row:
                    return row[key]
            return None

        prod_name = get_value_from_row(
            ["product_name", "name", "ProductName", "Product Name", "Product name"]
        )
        mfg_name = get_value_from_row(["manufacturer", "mfg", "Manufacturer"])
        cat_names_str = (
            get_value_from_row(["category", "categories", "Categories"]) or ""
        )

        # Check for missing columns and provide user-friendly error messages
        missing_fields = []
        if not prod_name:
            missing_fields.append("Product Name")
        if not mfg_name:
            missing_fields.append("Manufacturer")
        if not cat_names_str:
            missing_fields.append("Categories")

        if missing_fields:
            available_columns = list(row.keys())
            if len(missing_fields) == 1:
                error_msg = f"Your file is missing the '{missing_fields[0]}' column. Please update the headers to: 'Product Name', 'Manufacturer', 'Categories'. Current headers: {', '.join(available_columns)}."
            else:
                error_msg = f"Your file is missing these columns: {', '.join(missing_fields)}. Please update the headers to: 'Product Name', 'Manufacturer', 'Categories'. Current headers: {', '.join(available_columns)}."
            raise ValueError(error_msg)

        cat_names = [name.strip() for name in cat_names_str.split(",") if name.strip()]
        if not cat_names:
            raise ValueError("Category cannot be empty.")

        manufacturer, _ = Manufacturer.objects.get_or_create(
            name__iexact=mfg_name, defaults={"name": mfg_name}
        )

        product, created = Product.objects.update_or_create(
            name__iexact=prod_name,
            manufacturer=manufacturer,
            defaults={"name": prod_name},
        )

        category_objects = []
        for name in cat_names:
            category, _ = GenericTerm.objects.get_or_create(
                name__iexact=name, defaults={"name": name}
            )
            category_objects.append(category)
        product.category.set(category_objects)

        return created

    @swagger_auto_schema(
        request_body=ProductFileUploadSerializer,
        responses={
            201: openapi.Response(
                description="Successful upload",
                examples={
                    "application/json": {
                        "message": "Successfully created 5 new products."
                    }
                },
            ),
            400: openapi.Response(
                description="Bad request or validation error",
                examples={
                    "application/json": {"error": "Please upload a valid CSV file."}
                },
            ),
        },
        operation_summary="Bulk Upload Products via CSV",
        operation_description="""
        Upload a CSV file with columns `product_name`, `manufacturer`, and `category`
        to bulk-create or update products. The `category` column can contain multiple
        comma-separated values.
        """,
    )
    def post(
        self, request, *args, **kwargs
    ):  # pylint: disable=too-many-locals, too-many-branches
        """Handles the HTTP POST request for uploading and processing the CSV file."""
        serializer = self.serializer_class(data=request.data)
        serializer.is_valid(raise_exception=True)
        file = serializer.validated_data["file"]

        if not file.name.endswith(".csv"):
            return Response(
                {"error": "Please upload a valid CSV file."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        try:
            decoded_file = file.read().decode("utf-8-sig")
            csv_file = io.StringIO(decoded_file)
            reader = csv.DictReader(csv_file)

            # Header validation - check if required columns exist
            available_headers = list(reader.fieldnames) if reader.fieldnames else []

            # Check for product name column
            product_headers = [
                "product_name",
                "name",
                "ProductName",
                "Product Name",
                "Product name",
            ]
            manufacturer_headers = ["manufacturer", "mfg", "Manufacturer"]
            category_headers = ["category", "categories", "Categories"]

            has_product = any(h in available_headers for h in product_headers)
            has_manufacturer = any(h in available_headers for h in manufacturer_headers)
            has_category = any(h in available_headers for h in category_headers)

            missing_fields = []
            if not has_product:
                missing_fields.append("Product Name")
            if not has_manufacturer:
                missing_fields.append("Manufacturer")
            if not has_category:
                missing_fields.append("Categories")

            if missing_fields:
                filename = file.name
                if len(missing_fields) == 1:
                    error_message = f"Your file '{filename}' is missing the '{missing_fields[0]}' column. Please update the headers to: 'Product Name', 'Manufacturer', 'Categories'. Current headers: {', '.join(available_headers)}."
                else:
                    error_message = f"Your file '{filename}' is missing these columns: {', '.join(missing_fields)}. Please update the headers to: 'Product Name', 'Manufacturer', 'Categories'. Current headers: {', '.join(available_headers)}."

                return Response(
                    {"errors": [error_message]},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            rows = list(reader)
        except (IOError, csv.Error) as e:
            return Response(
                {"error": f"Failed to process file: {e}"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        created_count = 0
        other_errors = []

        for i, row in enumerate(rows):  # pylint: disable=unused-variable
            try:
                # Pass the original row (not normalized) to _process_row to preserve original headers
                if self._process_row(row):
                    created_count += 1
            except ValueError as e:
                # Pass through the detailed error message from _process_row
                other_errors.append("Row {i + 2}: %s", e)
            except (IntegrityError, TypeError, KeyError, AttributeError) as e:
                other_errors.append("Row {i + 2}: An unexpected error occurred: %s", e)

        if other_errors:
            return Response(
                {
                    "message": "Import completed with errors. Successfully created: %s new products.",
                    "errors": other_errors,
                },
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response(
            {"message": "Successfully created %s new products." % created_count},
            status=status.HTTP_201_CREATED,
        )


class AllGenericTermsView(APIView):
    """Provides a list of all unique generic terms available to the user."""

    permission_classes = [permissions.IsAuthenticated]

    def get(self, request, *args, **kwargs):  # pylint: disable=unused-argument
        """Return unique generic terms defined on note templates.

        This is specifically for the first field in the Material Preference UI:
        "Select or Search Generic Terms in Note Templates". These values come
        from the free-text `generic_terms` field on `NoteTemplate`, not from the
        `GenericTerm` product category model.

        Behaviour:
        - In tenant schemas: collect generic terms from tenant templates in the
          current schema **plus** global templates from the public schema.
        - In public schema: collect generic terms from global templates only.
        """

        all_terms: set[str] = set()
        user = request.user
        workplace_ids = user.workplaces.values_list("id", flat=True)

        current_schema = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        # --- Collect from current schema (tenant or public) ---
        if current_schema and current_schema != public_schema:
            # In tenant schema: tenant/workplace/user templates (non-global)
            tenant_templates = NoteTemplate.objects.filter(
                is_global_template=False,
                scope__in=[
                    NoteTemplate.TemplateScope.TENANT,
                    NoteTemplate.TemplateScope.WORKPLACE,
                    NoteTemplate.TemplateScope.USER,
                ],
            ).filter(Q(workplace_id__in=workplace_ids) | Q(owner=user))
            templates = list(tenant_templates)
        else:
            # In public schema: only global templates live here
            templates = list(
                NoteTemplate.objects.filter(
                    is_global_template=True,
                    scope=NoteTemplate.TemplateScope.GLOBAL,
                )
            )

        # --- If in tenant schema, also pull global templates from public schema ---
        if current_schema and current_schema != public_schema:
            try:
                with schema_context(public_schema):
                    global_templates = list(
                        NoteTemplate.objects.filter(
                            is_global_template=True,
                            scope=NoteTemplate.TemplateScope.GLOBAL,
                        )
                    )
                templates.extend(global_templates)
            except Exception as e:  # pylint: disable=broad-exception-caught
                logger.warning(
                    "Error loading global templates, falling back to tenant templates: %s",
                    e,
                    exc_info=True,
                )

        # --- Extract and normalise generic terms from all collected templates ---
        for template in templates:
            if not template.generic_terms:
                continue
            terms = [
                term.strip()
                for term in re.split(r"[\n,]", template.generic_terms)
                if term.strip()
            ]
            all_terms.update(terms)

        serializer = GenericTermSerializer(
            data=[{"name": term} for term in sorted(all_terms)], many=True
        )
        serializer.is_valid()  # Validate without raising; we just need the shape
        return Response(serializer.data, status=status.HTTP_200_OK)


class SMTPHealthCheckView(APIView):
    """Sends a minimal test email using current SMTP.com settings.

    POST body:
    {
      "to": "recipient@example.com",
      "subject": "optional subject",
      "text": "optional plain text"
    }
    """

    permission_classes = [permissions.IsAdminUser]

    @swagger_auto_schema(
        request_body=openapi.Schema(
            type=openapi.TYPE_OBJECT,
            required=["to"],
            properties={
                "to": openapi.Schema(type=openapi.TYPE_STRING),
                "subject": openapi.Schema(type=openapi.TYPE_STRING),
                "text": openapi.Schema(type=openapi.TYPE_STRING),
            },
        )
    )
    def post(self, request, *args, **kwargs):
        to = request.data.get("to")
        subject = request.data.get("subject") or "SmileScribeAI SMTP Health Check"
        text = request.data.get("text") or "This is a test email from SmileScribeAI."

        if not to:
            return Response(
                {"error": "'to' is required"}, status=status.HTTP_400_BAD_REQUEST
            )

        payload = {
            "channel": getattr(settings, "SMTP_CHANNEL", ""),
            "recipients": {"to": [{"name": "Test", "address": to}]},
            "originator": {
                "from": {
                    "name": "SmileScribeAI",
                    "address": getattr(
                        settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                    ),
                },
                "reply_to": {
                    "name": "Support",
                    "address": getattr(
                        settings, "DEFAULT_FROM_EMAIL", settings.EMAIL_HOST_USER
                    ),
                },
            },
            "channel": getattr(settings, "SMTP_CHANNEL", ""),
        }

        success, response = send_via_smtp_api(payload)

        if success:
            return Response(
                {"message": "Test email sent successfully", "response": response},
                status=status.HTTP_200_OK,
            )
        else:
            return Response(
                {"error": "Failed to send test email", "details": response},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )


class AdminDashboardStatsView(APIView):
    """
    Aggregates system-wide metrics for the Super Admin dashboard.
    - Global counts (Users, Tenants, Subscriptions)
    - Cross-tenant activity (Recent Notes generated)
    """

    permission_classes = [permissions.IsAuthenticated, IsSuperAdmin]

    def get(self, request):
        public_schema = get_public_schema_name()

        with schema_context(public_schema):
            total_users = User.objects.count()
            total_tenants = Tenant.objects.count()
            active_subs = Subscription.objects.filter(status="active").count()

            recent_activity = []
            tenants = Tenant.objects.filter(is_active=True)

            total_notes = 0

            for tenant in tenants:
                try:
                    with schema_context(tenant.schema_name):
                        # Aggregate note count
                        tenant_notes_count = SentNoteHistory.objects.count()
                        total_notes += tenant_notes_count

                        # Get some recent notes for activity feed
                        recent_notes = SentNoteHistory.objects.select_related(
                            "patient", "workplace", "sent_by"
                        ).order_by("-sent_at")[:5]
                        for note in recent_notes:
                            recent_activity.append(
                                {
                                    "tenant_name": tenant.name,
                                    "patient_name": note.patient.patient_name,
                                    "workplace_name": note.workplace.name,
                                    "sent_by": (
                                        note.sent_by.full_name
                                        if note.sent_by
                                        else "System"
                                    ),
                                    "sent_at": note.sent_at.isoformat(),
                                    "type": "clinical_note",
                                }
                            )
                except Exception as e:
                    logger.warning(
                        "Error fetching stats for tenant %s: %s",
                        tenant.schema_name,
                        e,
                    )
                    continue

            # Sort activity by date and take last 10
            recent_activity.sort(key=lambda x: x["sent_at"], reverse=True)
            recent_activity = recent_activity[:10]

            return Response(
                {
                    "stats": {
                        "total_users": total_users,
                        "total_tenants": total_tenants,
                        "total_notes": total_notes,
                        "active_subscriptions": active_subs,
                    },
                    "recent_activity": recent_activity,
                }
            )


class WorkplaceTermMappingViewSet(
    viewsets.ModelViewSet
):  # pylint: disable=too-many-ancestors
    """Manages term mappings for a specific workplace."""

    serializer_class = WorkplaceTermMappingSerializer
    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def _find_workplace_in_tenant_schemas(self, workplace_id):
        """
        Find workplace across tenant schemas using the centralized utility.
        """
        return find_workplace_by_id(
            workplace_id, self.request.user, self.request.query_params
        )

    def get_queryset(self):
        """Return term mappings for the workplace specified in the URL."""
        workplace_pk = self.kwargs.get("workplace_pk")
        if not workplace_pk:
            return WorkplaceTermMapping.objects.none()

        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)

        if workplace and tenant_schema and tenant_schema != connection.schema_name:
            # Workplace is in tenant schema, query mappings in that schema
            with schema_context(tenant_schema):
                return WorkplaceTermMapping.objects.filter(workplace__id=workplace.id)
        elif workplace:
            # Workplace is in current schema
            return WorkplaceTermMapping.objects.filter(workplace__id=workplace.id)

        # Workplace not found
        return WorkplaceTermMapping.objects.none()

    def list(self, request, *args, **kwargs):
        """Return term mappings grouped by term."""
        workplace_pk = self.kwargs.get("workplace_pk")
        if not workplace_pk:
            return Response([], status=status.HTTP_200_OK)

        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")
        # If workplace is in a tenant schema, switch context
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                # Get workplace again in tenant schema context to ensure it's from the correct DB
                workplace = Workplace.objects.get(pk=workplace.id)
                queryset = (
                    WorkplaceTermMapping.objects.filter(workplace=workplace)
                    .select_related("term", "product")
                    .order_by("term__name", "-is_default", "product__name")
                )

                # Group mappings by term
                grouped_data = {}
                for mapping in queryset:
                    term_name = mapping.term.name
                    if term_name not in grouped_data:
                        grouped_data[term_name] = {
                            "term": {"id": mapping.term.id, "name": mapping.term.name},
                            "products": [],
                        }

                    grouped_data[term_name]["products"].append(
                        {
                            "id": mapping.id,
                            "product_id": mapping.product.id,
                            "product_name": mapping.product.name,
                            "is_default": mapping.is_default,
                            "placeholder_name": mapping.placeholder_name,
                        }
                    )

                # Convert to list format
                result = list(grouped_data.values())
                return Response(result)
        else:
            # Workplace is in current schema
            queryset = (
                self.get_queryset()
                .select_related("term", "product")
                .order_by("term__name", "-is_default", "product__name")
            )

            # Group mappings by term
            grouped_data = {}
            for mapping in queryset:
                term_name = mapping.term.name
                if term_name not in grouped_data:
                    grouped_data[term_name] = {
                        "term": {"id": mapping.term.id, "name": mapping.term.name},
                        "products": [],
                    }

                grouped_data[term_name]["products"].append(
                    {
                        "id": mapping.id,
                        "product_id": mapping.product.id,
                        "product_name": mapping.product.name,
                        "is_default": mapping.is_default,
                        "placeholder_name": mapping.placeholder_name,
                    }
                )

            # Convert to list format
            result = list(grouped_data.values())
            return Response(result)

    def retrieve(
        self, request, *args, **kwargs
    ):  # pylint: disable = too-many-branches, too-many-return-statements
        """Return term mapping in grouped format like list view."""
        workplace_pk = self.kwargs.get("workplace_pk")
        if not workplace_pk:
            return Response(
                {"error": "Workplace ID is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        # Check if lookup is by term ID or term name
        lookup_value = kwargs.get("pk")

        try:
            # If workplace is in a tenant schema, switch context
            if tenant_schema and tenant_schema != connection.schema_name:
                with schema_context(tenant_schema):
                    # Get workplace again in tenant schema context to ensure it's from the correct DB
                    workplace = Workplace.objects.get(pk=workplace.id)

                    if lookup_value.isdigit():
                        # Lookup by term ID (not mapping ID)
                        term_id = int(lookup_value)
                        term_mappings = (
                            WorkplaceTermMapping.objects.filter(
                                workplace=workplace, term__id=term_id
                            )
                            .select_related("term", "product")
                            .order_by("-is_default", "product__name")
                        )

                        if not term_mappings.exists():
                            return Response(
                                {
                                    "error": f"No term mappings found for term ID '{term_id}'"
                                },
                                status=status.HTTP_404_NOT_FOUND,
                            )

                        term = term_mappings.first().term
                    else:
                        # Lookup by term name
                        term_mappings = (
                            WorkplaceTermMapping.objects.filter(
                                workplace=workplace, term__name__iexact=lookup_value
                            )
                            .select_related("term", "product")
                            .order_by("-is_default", "product__name")
                        )

                        if not term_mappings.exists():
                            return Response(
                                {
                                    "error": f"No term mappings found for term '{lookup_value}'"
                                },
                                status=status.HTTP_404_NOT_FOUND,
                            )

                        term = term_mappings.first().term

                    # Build grouped response in same format as list view
                    grouped_data = {
                        "term": {"id": term.id, "name": term.name},
                        "products": [],
                    }

                    for mapping in term_mappings:
                        grouped_data["products"].append(
                            {
                                "id": mapping.id,
                                "product_id": mapping.product.id,
                                "product_name": mapping.product.name,
                                "is_default": mapping.is_default,
                                "placeholder_name": mapping.placeholder_name,
                            }
                        )

                    return Response(grouped_data)
            else:
                # Workplace is in current schema
                if lookup_value.isdigit():
                    # Lookup by term ID (not mapping ID)
                    term_id = int(lookup_value)
                    term_mappings = (
                        self.get_queryset()
                        .filter(term__id=term_id)
                        .select_related("term", "product")
                        .order_by("-is_default", "product__name")
                    )

                    if not term_mappings.exists():
                        return Response(
                            {
                                "error": f"No term mappings found for term ID '{term_id}'"
                            },
                            status=status.HTTP_404_NOT_FOUND,
                        )

                    term = term_mappings.first().term
                else:
                    # Lookup by term name
                    term_mappings = (
                        self.get_queryset()
                        .filter(term__name__iexact=lookup_value)
                        .select_related("term", "product")
                        .order_by("-is_default", "product__name")
                    )

                    if not term_mappings.exists():
                        return Response(
                            {
                                "error": f"No term mappings found for term '{lookup_value}'"
                            },
                            status=status.HTTP_404_NOT_FOUND,
                        )

                    term = term_mappings.first().term

                # Build grouped response in same format as list view
                grouped_data = {
                    "term": {"id": term.id, "name": term.name},
                    "products": [],
                }

                for mapping in term_mappings:
                    grouped_data["products"].append(
                        {
                            "id": mapping.id,
                            "product_id": mapping.product.id,
                            "product_name": mapping.product.name,
                            "is_default": mapping.is_default,
                            "placeholder_name": mapping.placeholder_name,
                        }
                    )

                return Response(grouped_data)

        except Exception as e:  # pylint: disable=broad-except
            return Response(
                {"error": f"Error retrieving term mappings: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=["get"], url_path="by-name/(?P<term_name>[^/.]+)")
    def retrieve_by_name(self, request, term_name=None):
        """Retrieve term mappings by term name."""
        workplace_pk = self.kwargs.get("workplace_pk")
        if not workplace_pk:
            return Response(
                {"error": "Workplace ID is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        try:
            # If workplace is in a tenant schema, switch context
            if tenant_schema and tenant_schema != connection.schema_name:
                with schema_context(tenant_schema):
                    # Get workplace again in tenant schema context to ensure it's from the correct DB
                    workplace = Workplace.objects.get(pk=workplace.id)
                    # Get term mappings for this workplace and term name
                    term_mappings = (
                        WorkplaceTermMapping.objects.filter(
                            workplace=workplace, term__name__iexact=term_name
                        )
                        .select_related("term", "product")
                        .order_by("-is_default", "product__name")
                    )

                    if not term_mappings.exists():
                        return Response(
                            {"error": f"No term mappings found for term '{term_name}'"},
                            status=status.HTTP_404_NOT_FOUND,
                        )

                    term = term_mappings.first().term

                    # Build grouped response in same format as list view
                    grouped_data = {
                        "term": {"id": term.id, "name": term.name},
                        "products": [],
                    }

                    for mapping in term_mappings:
                        grouped_data["products"].append(
                            {
                                "id": mapping.id,
                                "product_id": mapping.product.id,
                                "product_name": mapping.product.name,
                                "is_default": mapping.is_default,
                                "placeholder_name": mapping.placeholder_name,
                            }
                        )

                    return Response(grouped_data)
            else:
                # Workplace is in current schema
                # Get term mappings for this workplace and term name
                term_mappings = (
                    self.get_queryset()
                    .filter(term__name__iexact=term_name)
                    .select_related("term", "product")
                    .order_by("-is_default", "product__name")
                )

                if not term_mappings.exists():
                    return Response(
                        {"error": f"No term mappings found for term '{term_name}'"},
                        status=status.HTTP_404_NOT_FOUND,
                    )

                term = term_mappings.first().term

                # Build grouped response in same format as list view
                grouped_data = {
                    "term": {"id": term.id, "name": term.name},
                    "products": [],
                }

                for mapping in term_mappings:
                    grouped_data["products"].append(
                        {
                            "id": mapping.id,
                            "product_id": mapping.product.id,
                            "product_name": mapping.product.name,
                            "is_default": mapping.is_default,
                            "placeholder_name": mapping.placeholder_name,
                        }
                    )

                return Response(grouped_data)

        except Exception as e:  # pylint: disable = broad-exception-caught
            return Response(
                {"error": f"Error retrieving term mappings: {str(e)}"},
                status=status.HTTP_500_INTERNAL_SERVER_ERROR,
            )

    @action(detail=False, methods=["get"], url_path="by-term/(?P<term_id>[^/.]+)")
    def retrieve_by_term(self, request, workplace_pk=None, term_id=None):
        """Retrieve term mappings by term ID with workplace from user context."""
        workplace_pk = self.kwargs.get("workplace_pk")
        if not workplace_pk:
            return Response(
                {"error": "Workplace ID is required"},
                status=status.HTTP_400_BAD_REQUEST,
            )

        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        try:
            # If workplace is in a tenant schema, switch context
            if tenant_schema and tenant_schema != connection.schema_name:
                with schema_context(tenant_schema):
                    # Get workplace again in tenant schema context to ensure it's from the correct DB
                    workplace = Workplace.objects.get(pk=workplace.id)
                    # Get the term
                    term = get_object_or_404(GenericTerm, id=term_id)

                    # Get all mappings for this term and workplace
                    term_mappings = (
                        WorkplaceTermMapping.objects.filter(
                            workplace=workplace, term=term
                        )
                        .select_related("term", "product")
                        .order_by("-is_default", "product__name")
                    )

                    if not term_mappings.exists():
                        return Response(
                            {
                                "error": f"No mappings found for term {term_id} in workplace {workplace.id}"
                            },
                            status=status.HTTP_404_NOT_FOUND,
                        )

                    # Build grouped response in same format as list view
                    grouped_data = {
                        "term": {"id": term.id, "name": term.name},
                        "products": [],
                    }

                    for mapping in term_mappings:
                        grouped_data["products"].append(
                            {
                                "id": mapping.id,
                                "product_id": mapping.product.id,
                                "product_name": mapping.product.name,
                                "is_default": mapping.is_default,
                                "placeholder_name": mapping.placeholder_name,
                            }
                        )

                    return Response(grouped_data)
            else:
                # Workplace is in current schema
                # Get the term
                term = get_object_or_404(GenericTerm, id=term_id)

                # Get all mappings for this term and workplace
                term_mappings = (
                    WorkplaceTermMapping.objects.filter(
                        workplace__id=workplace.id, term=term
                    )
                    .select_related("term", "product")
                    .order_by("-is_default", "product__name")
                )

                if not term_mappings.exists():
                    return Response(
                        {
                            "error": f"No mappings found for term {term_id} in workplace {workplace_pk}"
                        },
                        status=status.HTTP_404_NOT_FOUND,
                    )

                # Build grouped response in same format as list view
                grouped_data = {
                    "term": {"id": term.id, "name": term.name},
                    "products": [],
                }

                for mapping in term_mappings:
                    grouped_data["products"].append(
                        {
                            "id": mapping.id,
                            "product_id": mapping.product.id,
                            "product_name": mapping.product.name,
                            "is_default": mapping.is_default,
                            "placeholder_name": mapping.placeholder_name,
                        }
                    )

                return Response(grouped_data)

        except GenericTerm.DoesNotExist:
            return Response(
                {"error": f"Term {term_id} not found"}, status=status.HTTP_404_NOT_FOUND
            )

    def update(self, request, *args, **kwargs):
        """Update a term mapping with support for tenant schemas."""
        workplace_pk = self.kwargs.get("workplace_pk")
        _, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                return super().update(request, *args, **kwargs)
        return super().update(request, *args, **kwargs)

    def partial_update(self, request, *args, **kwargs):
        """Partially update a term mapping with support for tenant schemas."""
        workplace_pk = self.kwargs.get("workplace_pk")
        _, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                return super().partial_update(request, *args, **kwargs)
        return super().partial_update(request, *args, **kwargs)

    def destroy(self, request, *args, **kwargs):
        """Delete a term mapping with support for tenant schemas."""
        workplace_pk = self.kwargs.get("workplace_pk")
        _, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                return super().destroy(request, *args, **kwargs)
        return super().destroy(request, *args, **kwargs)

    def get_object(self):
        """Ensure detail actions like GET, PUT, DELETE use the correct schema context."""
        workplace_pk = self.kwargs.get("workplace_pk")
        _, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                return super().get_object()
        return super().get_object()

    def perform_create(self, serializer):
        """Associate the new mapping with the workplace from the URL."""
        workplace_pk = self.kwargs.get("workplace_pk")
        if not workplace_pk:

            raise NotFound("No Workplace matches the given query.")

        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_pk)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        # Check permissions on the workplace itself
        self.check_object_permissions(self.request, workplace)

        # If workplace is in a tenant schema, switch context before saving
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                # Get workplace again in tenant schema context to ensure it's from the correct DB
                workplace = Workplace.objects.get(pk=workplace.id)
                serializer.save(workplace=workplace)
        else:
            # Workplace is in current schema
            serializer.save(workplace=workplace)


class WorkplacePreferenceViewSet(viewsets.ViewSet):
    """
    Retrieve or update the preferences for a specific workplace.
    """

    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]
    serializer_class = WorkplacePreferenceSerializer
    pagination_class = StandardResultsSetPagination

    def _find_workplace_in_tenant_schemas(self, workplace_id):
        """
        Find workplace across tenant schemas using the centralized utility.
        """
        return find_workplace_by_id(
            workplace_id, self.request.user, self.request.query_params
        )

    def retrieve(self, request, workplace_id=None):
        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_id)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        # If workplace is in a tenant schema, switch context
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                # Get workplace again in tenant schema context to ensure it's from the correct DB
                workplace = Workplace.objects.get(pk=workplace.id)
                self.check_object_permissions(request, workplace)
                preferences, _ = WorkplacePreference.objects.get_or_create(
                    workplace=workplace
                )
                serializer = self.serializer_class(
                    preferences, context={"workplace": workplace}
                )
                return Response(serializer.data)
        else:
            # Workplace is in current schema
            self.check_object_permissions(request, workplace)
            preferences, _ = WorkplacePreference.objects.get_or_create(
                workplace=workplace
            )
            serializer = self.serializer_class(
                preferences, context={"workplace": workplace}
            )
            return Response(serializer.data)

    def update(self, request, workplace_id=None, partial=False):
        # Find workplace and determine tenant schema
        workplace, tenant_schema = self._find_workplace_in_tenant_schemas(workplace_id)

        if not workplace:

            raise NotFound("No Workplace matches the given query.")

        # If workplace is in a tenant schema, switch context
        if tenant_schema and tenant_schema != connection.schema_name:
            with schema_context(tenant_schema):
                # Get workplace again in tenant schema context to ensure it's from the correct DB
                workplace = Workplace.objects.get(pk=workplace.id)
                self.check_object_permissions(request, workplace)
                preferences, _ = WorkplacePreference.objects.get_or_create(
                    workplace=workplace
                )
                serializer = self.serializer_class(
                    preferences,
                    data=request.data,
                    partial=partial,
                    context={"workplace": workplace},
                )
                if serializer.is_valid():
                    serializer.save()
                    return Response(serializer.data)
                return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)
        else:
            # Workplace is in current schema
            self.check_object_permissions(request, workplace)
            preferences, _ = WorkplacePreference.objects.get_or_create(
                workplace=workplace
            )
            serializer = self.serializer_class(
                preferences,
                data=request.data,
                partial=partial,
                context={"workplace": workplace},
            )
            if serializer.is_valid():
                serializer.save()
                return Response(serializer.data)
            return Response(serializer.errors, status=status.HTTP_400_BAD_REQUEST)

    def partial_update(self, request, workplace_id=None):
        return self.update(request, workplace_id, partial=True)


class KeywordLayoutPreferenceViewSet(viewsets.ModelViewSet):
    """
    Manage user-specific keyword layout preferences.
    Stored in public schema, accessible from any tenant context.
    """

    serializer_class = KeywordLayoutPreferenceSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        # Always operate on the current user's preference
        return KeywordLayoutPreference.objects.filter(user=self.request.user)

    def get_object(self):
        # Get or create the preference for the user from public schema
        public_schema = get_public_schema_name()
        with schema_context(public_schema):
            pref, _ = KeywordLayoutPreference.objects.get_or_create(
                user=self.request.user
            )
            return pref

    def list(self, request, *args, **kwargs):
        # Override list to return a single object (since it's a 1-to-1 relationship)
        instance = self.get_object()
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    def perform_create(self, serializer):
        # Ensure user is set to request.user
        serializer.save(user=self.request.user)


class ProductViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    API endpoint for managing products.
    - Super Admins: Full access (create, read, update, delete)
    - Tenant Admins: Read-only access (for preferences mapping)
    """

    serializer_class = ProductSerializer
    permission_classes = [permissions.IsAuthenticated]
    pagination_class = StandardResultsSetPagination

    def get_permissions(self):
        """
        Allow Tenant Admin read access, but block create/update/delete.
        Super Admin has full access.
        """
        if self.action in ["list", "retrieve", "all"]:
            # Allow read access for all authenticated users (including Tenant Admin)
            return [permissions.IsAuthenticated()]

        return [IsAdminUser()]

    def get_queryset(self):
        """Return products from the global catalogue with optional search.

        Behaviour:
        - In public schema: query Product in the current schema.
        - In tenant schemas: switch to the public schema so all tenants
          see the same up-to-date product list (names, manufacturers,
          and categories).
        """

        current_schema = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        def base_qs():
            return (
                Product.objects.select_related("manufacturer")
                .prefetch_related("category")
                .all()
                .order_by("name")
            )

        # Read catalogue from public schema when in a tenant
        if current_schema and current_schema != public_schema:
            with schema_context(public_schema):
                queryset = base_qs()
        else:
            queryset = base_qs()

        search_query = self.request.query_params.get("q", None)
        if search_query:
            queryset = queryset.filter(
                Q(name__icontains=search_query)
                | Q(manufacturer__name__icontains=search_query)
                | Q(category__name__icontains=search_query)
            ).distinct()
        return queryset

    @swagger_auto_schema(request_body=ProductSerializer)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @swagger_auto_schema(request_body=ProductSerializer)
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @swagger_auto_schema(request_body=ProductSerializer)
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)

    @action(detail=False, methods=["get"])
    def all(self, request):
        """
        Return all products without pagination for preferences page.
        This endpoint is optimized for bulk data fetching.
        """
        current_schema = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        with connection.cursor() as cursor:
            cursor.execute(
                "SELECT current_database(), COUNT(*) FROM public.core_product;"
            )
            _db_name, _row_count = cursor.fetchone()

        def base_qs():
            return (
                Product.objects.select_related("manufacturer")
                .prefetch_related("category")
                .all()
                .order_by("name")
            )

        # Always read the master product list from public schema when in tenant
        if current_schema and current_schema != public_schema:
            with schema_context(public_schema):
                queryset = list(base_qs())
        else:
            queryset = list(base_qs())

        serializer = self.get_serializer(queryset, many=True)
        return Response(serializer.data)


class ManufacturerViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    API endpoint for managing product manufacturers.
    Restricted to Super Admins only - Tenant Admins cannot access.
    """

    queryset = Manufacturer.objects.all()
    serializer_class = ManufacturerSerializer
    permission_classes = [permissions.IsAuthenticated, TenantAdminPermission]

    @swagger_auto_schema(request_body=ManufacturerSerializer)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @swagger_auto_schema(request_body=ManufacturerSerializer)
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @swagger_auto_schema(request_body=ManufacturerSerializer)
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)


class GenericTermViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """
    API endpoint for managing product categories (Generic Terms).
    Restricted to Super Admins only - Tenant Admins cannot access.
    """

    queryset = GenericTerm.objects.all()
    serializer_class = GenericTermSerializer
    permission_classes = [permissions.IsAuthenticated, TenantAdminPermission]

    @swagger_auto_schema(request_body=GenericTermSerializer)
    def create(self, request, *args, **kwargs):
        return super().create(request, *args, **kwargs)

    @swagger_auto_schema(request_body=GenericTermSerializer)
    def update(self, request, *args, **kwargs):
        return super().update(request, *args, **kwargs)

    @swagger_auto_schema(request_body=GenericTermSerializer)
    def partial_update(self, request, *args, **kwargs):
        return super().partial_update(request, *args, **kwargs)

    def get_queryset(self):
        current_schema = getattr(connection, "schema_name", None)
        public_schema = get_public_schema_name()

        if current_schema and current_schema != public_schema:
            # In tenant schema → fetch from public schema
            with schema_context(public_schema):
                return GenericTerm.objects.all()
        # In public schema → normal
        return GenericTerm.objects.all()


class WorkplaceEmailConfirmationView(APIView):
    """Handle workplace email confirmation via secure token."""

    permission_classes = []  # No authentication required for email confirmation

    def get(self, request, token):
        """Confirm workplace email using the provided token."""
        # Verify the token
        workplace_id, email = verify_workplace_confirmation_token(token)

        if workplace_id is None or email is None:
            return HttpResponse(
                """
                <html>
                <head><title>Invalid Confirmation Link</title></head>
                <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                    <h1 style="color: #dc3545;">Invalid or Expired Link</h1>
                    <p>This confirmation link is invalid or has expired.</p>
                    <p>Please request a new confirmation email from your workplace settings.</p>
                </body>
                </html>
                """,
                content_type="text/html",
                status=400,
            )

        try:
            # Get the workplace and verify the email matches
            workplace = get_object_or_404(Workplace, id=workplace_id)

            if workplace.notification_email != email:
                return HttpResponse(
                    """
                    <html>
                    <head><title>Email Mismatch</title></head>
                    <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                        <h1 style="color: #dc3545;">Email Mismatch</h1>
                        <p>The email address in this link does not match the current workplace email.</p>
                        <p>Please request a new confirmation email from your workplace settings.</p>
                    </body>
                    </html>
                    """,
                    content_type="text/html",
                    status=400,
                )

            # Mark email as confirmed
            workplace.email_confirmed = False
            workplace.save()

            return HttpResponse(
                f"""
                <html>
                <head><title>Email Confirmed</title></head>
                <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                    <h1 style="color: #28a745;">Email Confirmed Successfully!</h1>
                    <p>The email address <strong>{email}</strong> has been confirmed for workplace <strong>{workplace.name}</strong>.</p>
                    <p>You can now close this window.</p>
                </body>
                </html>
                """,
                content_type="text/html",
            )

        except Exception:  # pylint: disable=broad-except
            return HttpResponse(
                """
                <html>
                <head><title>Confirmation Error</title></head>
                <body style="font-family: Arial, sans-serif; text-align: center; padding: 50px;">
                    <h1 style="color: #dc3545;">Confirmation Error</h1>
                    <p>An error occurred while confirming your email address.</p>
                    <p>Please try again or contact support if the problem persists.</p>
                </body>
                </html>
                """,
                content_type="text/html",
                status=500,
            )


@xframe_options_exempt
def serve_info_sheet_pdf(  # pylint: disable = too-many-return-statements, too-many-branches
    request, sheet_id
):  # pylint: disable = too-many-return-statements
    """Serve info-sheet PDFs, with tenant + public schema support.

    When called from a tenant domain, this will first try to find the
    PostOperativeInstruction in the tenant schema and, if not found,
    will look in the public schema so that global info sheets are
    accessible from tenants.
    """
    try:
        # Try current schema first
        try:
            info_sheet = PostOperativeInstruction.objects.get(id=sheet_id)
        except PostOperativeInstruction.DoesNotExist:
            # If we're in a tenant schema, fall back to public schema
            if connection.schema_name != get_public_schema_name():
                with schema_context(get_public_schema_name()):
                    info_sheet = PostOperativeInstruction.objects.get(id=sheet_id)
            else:
                raise

        # Basic permission check: if the info sheet is scoped to a workplace,
        # ensure the current user is allowed to access it.
        workplace = getattr(info_sheet, "workplace", None)
        user = getattr(request, "user", None)
        if workplace and user is not None:
            if not (
                getattr(user, "is_staff", False)
                or getattr(user, "is_superuser", False)
                or workplace.members.filter(id=user.pk).exists()
            ):
                return HttpResponse(
                    "You do not have permission to access this PDF.",
                    status=403,
                )

        if not info_sheet.pdf_file:
            return HttpResponse("PDF not found", status=404)

        file_name = info_sheet.pdf_file.name

        try:
            logger.info(
                "Serving info-sheet PDF",
                extra={
                    "storage_backend": type(default_storage).__name__,
                    "file_name": file_name,
                    "storage_location": getattr(default_storage, "location", None),
                    "bucket_name": getattr(default_storage, "bucket_name", None),
                },
            )
        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.warning("Error in core views: %s", e, exc_info=True)

        if not file_name:
            return HttpResponse("PDF not found", status=404)

        try:
            exists = default_storage.exists(file_name)
        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.error(
                "Error checking existence of info-sheet PDF %s: %s",
                file_name,
                e,
                exc_info=True,
            )
            return HttpResponse(
                "Error checking PDF in storage. Please contact support.",
                status=500,
            )

        if not exists:
            logger.warning("Info-sheet PDF not found in storage: %s", file_name)
            return HttpResponse("PDF file not found on server", status=404)

        # Open the file via storage; for GCS this streams from the bucket.
        try:
            pdf_file = default_storage.open(file_name, "rb")
        except Exception as e:  # pylint: disable=broad-exception-caught
            logger.error(
                "Error opening info-sheet PDF %s from storage: %s",
                file_name,
                e,
                exc_info=True,
            )
            return HttpResponse(
                "Failed to load PDF from storage. Please contact support.",
                status=500,
            )

        # Use FileResponse with as_attachment=False for inline display
        response = FileResponse(
            pdf_file,
            content_type="application/pdf",
        )

        # Set Content-Disposition to inline to allow display in iframe
        response["Content-Disposition"] = (
            f'inline; filename="{os.path.basename(file_name)}"'
        )

        # Enable browser caching to make subsequent previews faster
        response["Cache-Control"] = "public, max-age=86400"  # 1 day

        # Simple ETag based on version (if present) or primary key
        version = getattr(info_sheet, "version", None)
        etag_value = str(version or info_sheet.pk)
        response["ETag"] = f'"{etag_value}"'

        return response

    except PostOperativeInstruction.DoesNotExist:
        return HttpResponse("Info sheet not found", status=404)
    except Exception as e:  # pylint: disable = broad-exception-caught
        return HttpResponse("Error serving PDF: %s", e, status=500)


class InfoSheetSearchView(APIView):
    """
    Search patient information sheets (post-op instructions) that are
    linked to a given note template and optionally scoped to a workplace.
    """

    permission_classes = [permissions.IsAuthenticated, HasVerifiedWorkplaceAccess]

    def post(self, request, *args, **kwargs):  # pylint: disable = too-many-locals
        data = request.data or {}

        query = (data.get("query") or "").strip()
        workplace_id = data.get("workplace")
        template_id = data.get("template_id")
        try:
            limit = int(data.get("limit") or 20)
        except (TypeError, ValueError):
            limit = 20

        # --- Build tenant-local queryset ---
        tenant_qs = PostOperativeInstruction.objects.all()

        # If a template_id is provided, restrict to instructions linked to that template
        if template_id:
            try:
                template = NoteTemplate.objects.get(id=template_id)
                tenant_qs = template.linked_post_operative_instructions.all()
            except NoteTemplate.DoesNotExist:
                tenant_qs = PostOperativeInstruction.objects.none()

        # Filter by workplace if provided (include global + workplace-specific)
        if workplace_id:
            tenant_qs = tenant_qs.filter(
                Q(workplace__isnull=True) | Q(workplace_id=workplace_id)
            )

        # Apply search query across relevant fields
        if query:
            tenant_qs = tenant_qs.filter(
                Q(title__icontains=query)
                | Q(content__icontains=query)
                | Q(procedure_type__icontains=query)
            )

        # Materialise tenant-local results for potential merging
        tenant_results = list(tenant_qs.distinct().order_by("title")[:limit])

        # --- If in tenant schema, also pull global instructions from public schema ---
        public_schema = get_public_schema_name()
        current_schema = getattr(connection, "schema_name", public_schema)

        public_results = []
        if current_schema != public_schema:
            try:
                with schema_context(public_schema):
                    public_qs = PostOperativeInstruction.objects.filter(
                        workplace__isnull=True
                    )

                    if query:
                        public_qs = public_qs.filter(
                            Q(title__icontains=query)
                            | Q(content__icontains=query)
                            | Q(procedure_type__icontains=query)
                        )

                    public_results = list(
                        public_qs.distinct().order_by("title")[:limit]
                    )
            except Exception as e:  # pylint: disable = broad-exception-caught
                logger.warning(
                    "Error fetching global info sheets from public schema: %s",
                    e,
                    exc_info=True,
                )

        # Combine tenant and public results, de-duplicate by id, and re-apply limit
        all_results = tenant_results + public_results
        seen_ids = set()
        deduped_results = []
        for obj in all_results:
            if obj.id not in seen_ids:
                seen_ids.add(obj.id)
                deduped_results.append(obj)

        deduped_results = deduped_results[:limit]

        serializer = InfoSheetSerializer(
            deduped_results, many=True, context={"request": request}
        )
        return Response(serializer.data)


class PostOpInstructionPDFView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    @xframe_options_exempt
    def get(self, request, pk):
        # First try to fetch instruction from current schema
        try:
            instruction = PostOperativeInstruction.objects.get(pk=pk)
        except PostOperativeInstruction.DoesNotExist:
            if connection.schema_name != get_public_schema_name():
                try:
                    with schema_context(get_public_schema_name()):
                        instruction = PostOperativeInstruction.objects.get(pk=pk)
                except PostOperativeInstruction.DoesNotExist:
                    return Response(
                        {"detail": "Info sheet not found."},
                        status=status.HTTP_404_NOT_FOUND,
                    )
            else:
                return Response(
                    {"detail": "Info sheet not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        workplace = getattr(instruction, "workplace", None)
        user = request.user
        if workplace and not (
            user.is_staff
            or user.is_superuser
            or workplace.members.filter(id=user.pk).exists()
        ):
            return Response(
                {"detail": "You do not have permission to access this PDF."},
                status=status.HTTP_403_FORBIDDEN,
            )

        if not instruction.pdf_file:
            return Response(
                {"detail": "No PDF file is associated with this instruction."},
                status=status.HTTP_404_NOT_FOUND,
            )

        pdf_file = instruction.pdf_file
        file_handle = pdf_file.open("rb")
        filename = os.path.basename(pdf_file.name) or f"instruction_{pk}.pdf"

        response = FileResponse(file_handle, content_type="application/pdf")
        response["Content-Disposition"] = f'inline; filename="{filename}"'
        response["Cache-Control"] = "private, max-age=3600"
        return response


class DentistViewSet(viewsets.ModelViewSet):  # pylint: disable=too-many-ancestors
    """Tenant-level management of dentist profiles.

    Backed by the User model, but restricted to users that represent
    dentists (via dentist_category). Only Tenant Admins or Billing
    Managers may create, update, or delete dentists.
    """

    serializer_class = DentistSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_queryset(self):
        """Return dentists within the current tenant.

        For now we return all users in this schema whose dentist_category
        is set. Access to this list is restricted to users who may manage
        dentists.
        """

        user = self.request.user
        if getattr(self, "swagger_fake_view", False):
            return User.objects.none()

        if not user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can view dentist profiles."
            )

        # Optional workplace filter: /api/dentists/?workplace=<id>
        workplace_id = self.request.query_params.get("workplace")

        qs = User.objects.filter(dentist_category__isnull=False).exclude(
            dentist_category=""
        )

        if workplace_id is not None and str(workplace_id).strip() != "":
            # Cast to int defensively; if invalid, ignore the filter gracefully
            try:
                workplace_id_int = int(workplace_id)
            except (TypeError, ValueError):
                workplace_id_int = None

            if workplace_id_int is not None:
                # Only dentists who are members of this workplace
                qs = qs.filter(workplaces__id=workplace_id_int)

        return qs.distinct()

    def perform_create(self, serializer):
        """Create a new dentist profile as a regular User.

        - role is forced to "User" so dentists never gain admin power.
        - status is set to Inactive so onboarding/OTP can activate later.
        - username defaults to email for login consistency.
        """

        request_user = self.request.user
        if not request_user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can create dentist profiles."
            )

        # --- Subscription and Plan Validation ---
        tenant_schema = connection.schema_name
        public_schema = get_public_schema_name()

        if tenant_schema != public_schema:
            # Look up tenant details in public schema
            with schema_context(public_schema):
                try:
                    tenant = Tenant.objects.get(schema_name=tenant_schema)
                    sub_status = tenant.subscription_status
                    sub_plan = tenant.subscription_plan
                except Tenant.DoesNotExist as exc:
                    raise PermissionDenied(
                        "Tenant subscription information not found."
                    ) from exc

            # Rule 1: Subscription must be Active or Trial
            if sub_status not in ["active", "trial"]:
                raise PermissionDenied(
                    f"Your subscription is currently {sub_status}. "
                    "An active or trial subscription is required to add dentists."
                )

            # Rule 2: Plan-based limits (only enforced for ACTIVE subscriptions)
            # Trial users get full functionality without restrictions
            if sub_status == "active":
                # Count existing dentists in current tenant
                current_dentist_count = (
                    User.objects.filter(dentist_category__isnull=False)
                    .exclude(dentist_category="")
                    .count()
                )

                # Solo Plan: Limited to 1 dentist
                if (
                    sub_plan in ["Solo Pro", "Solo Plan", "Dentist Pro"]
                    and current_dentist_count >= 1
                ):
                    raise PermissionDenied(
                        f"Your {sub_plan} only supports 1 dentist profile. "
                        "Please upgrade your plan or use the 'Add Dentist with Billing' "
                        "option to add additional dentist seats ($110/month per dentist)."
                    )

                # Pro Plan and above: Unlimited dentists (no restriction)
                # If you want to add limits for Pro plan in the future, add logic here

        email = serializer.validated_data["email"]

        dentist = serializer.save(
            role="User",
            username=email,
            status="Inactive",
        )

        # Create an unusable password for now; onboarding flow can set it.
        dentist.set_unusable_password()
        dentist.save()

        # Attach dentist to at least one workplace owned by the manager, if any.
        primary_workplace = request_user.workplaces.first()
        if primary_workplace is not None:
            primary_workplace.members.add(dentist)

    def perform_update(self, serializer):
        request_user = self.request.user
        if not request_user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can update dentist profiles."
            )
        serializer.save()

    def perform_destroy(self, instance):  # type: ignore[override]
        request_user = self.request.user
        if not request_user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can delete dentist profiles."
            )
        instance.delete()

    # --- Manager OTP endpoints ---

    @action(detail=False, methods=["post"], url_path="manager/request-otp")
    def manager_request_otp(self, request):
        """Generate and send an OTP to the manager's mobile number.

        This is used to authorize sensitive dentist actions (add/edit/delete).
        The OTP is sent via SMS using the existing Twilio helper and a
        ManagerAuthorizationLog row is created for later verification.
        """

        user = request.user
        if not user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can request manager OTPs."
            )

        # Map simple action codes from frontend to enum values
        raw_action = request.data.get("action", "ADD").upper()
        action_map = {
            "ADD": ManagerAuthorizationLog.Action.ADD_DENTIST,
            "EDIT": ManagerAuthorizationLog.Action.EDIT_DENTIST,
            "DELETE": ManagerAuthorizationLog.Action.DELETE_DENTIST,
        }
        action_value = action_map.get(raw_action)
        if action_value is None:
            return Response(
                {"error": "Invalid action. Use one of: ADD, EDIT, DELETE."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        workplace_id = request.data.get("workplace_id")
        workplace = None
        if workplace_id is not None:
            try:
                workplace = Workplace.objects.get(id=workplace_id)
            except Workplace.DoesNotExist:
                return Response(
                    {"error": "Workplace not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )
        else:
            # Fallback: use the manager's first workplace, if any
            workplace = user.workplaces.first()

        target_dentist = None
        target_dentist_id = request.data.get("target_dentist_id")
        if target_dentist_id is not None:
            try:
                target_dentist = User.objects.get(id=target_dentist_id)
            except User.DoesNotExist:
                return Response(
                    {"error": "Target dentist not found."},
                    status=status.HTTP_404_NOT_FOUND,
                )

        if not user.mobile_phone_number:
            return Response(
                {"error": "Manager does not have a mobile phone number configured."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        otp = generate_otp()

        auth_log = ManagerAuthorizationLog.objects.create(
            user=user,
            workplace=workplace,
            action=action_value,
            target_dentist=target_dentist,
            otp=otp,
            otp_created_at=timezone.now(),
            verified_at=None,
        )

        # Send SMS asynchronously to avoid blocking the request
        def send_sms_async():
            try:
                send_sms_otp(user.mobile_phone_number, otp)
            except Exception:  # pylint: disable=broad-exception-caught
                logger.exception("Failed to send manager authorization OTP via SMS")

        sms_thread = Thread(target=send_sms_async)
        sms_thread.daemon = True
        sms_thread.start()

        return Response(
            {
                "message": "Authorization code sent to manager mobile.",
                "authorization_id": auth_log.id,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="manager/verify-otp")
    def manager_verify_otp(self, request):
        """Verify a manager OTP against the most recent pending log.

        Frontend should post:
        - otp: the 6-digit code entered by the manager
        - action: one of ADD, EDIT, DELETE
        - optional workplace_id to narrow the search

        On success we mark the log as verified and echo back the resolved
        action plus any target_dentist id so the UI can continue the flow.
        """

        user = request.user
        if not user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can verify manager OTPs."
            )

        otp = request.data.get("otp")
        raw_action = request.data.get("action", "ADD").upper()
        workplace_id = request.data.get("workplace_id")

        if not otp:
            return Response(
                {"error": "otp is required."}, status=status.HTTP_400_BAD_REQUEST
            )

        action_map = {
            "ADD": ManagerAuthorizationLog.Action.ADD_DENTIST,
            "EDIT": ManagerAuthorizationLog.Action.EDIT_DENTIST,
            "DELETE": ManagerAuthorizationLog.Action.DELETE_DENTIST,
        }
        action_value = action_map.get(raw_action)
        if action_value is None:
            return Response(
                {"error": "Invalid action. Use one of: ADD, EDIT, DELETE."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        logs = ManagerAuthorizationLog.objects.filter(
            user=user,
            action=action_value,
            verified_at__isnull=True,
        )

        if workplace_id is not None:
            logs = logs.filter(workplace_id=workplace_id)

        auth_log = logs.order_by("-otp_created_at").first()
        if auth_log is None:
            return Response(
                {"error": "No pending authorization request found for this action."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if auth_log.is_expired():
            return Response(
                {"error": "OTP has expired. Please request a new code."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        if auth_log.otp != otp:
            return Response(
                {"error": "Invalid OTP."}, status=status.HTTP_400_BAD_REQUEST
            )

        # Mark this authorization as verified
        auth_log.verified_at = timezone.now()
        auth_log.save(update_fields=["verified_at"])

        return Response(
            {
                "message": "Manager authorization verified.",
                "action": raw_action,
                "target_dentist_id": auth_log.target_dentist_id,
                "workplace_id": auth_log.workplace_id,
                "authorization_id": auth_log.id,
            },
            status=status.HTTP_200_OK,
        )

    @action(detail=False, methods=["post"], url_path="manager/resend-otp")
    def manager_resend_otp(self, request):
        """Resend a manager OTP for an existing pending authorization.

        Frontend can either pass:

        - authorization_id: explicit ManagerAuthorizationLog id, OR
        - action (+ optional workplace_id): we will pick the latest
          unverified authorization for that combination.
        """

        user = request.user
        if not user.can_manage_dentists():
            raise PermissionDenied(
                "Only Tenant Admin or Billing Manager can resend manager OTPs."
            )

        if not user.mobile_phone_number:
            return Response(
                {"error": "Manager does not have a mobile phone number configured."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        authorization_id = request.data.get("authorization_id")
        auth_log = None

        if authorization_id is not None:
            try:
                auth_log = ManagerAuthorizationLog.objects.get(
                    id=authorization_id, user=user, verified_at__isnull=True
                )
            except ManagerAuthorizationLog.DoesNotExist:
                return Response(
                    {"error": "Pending authorization not found for this id."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
        else:
            raw_action = request.data.get("action", "ADD").upper()
            workplace_id = request.data.get("workplace_id")

            action_map = {
                "ADD": ManagerAuthorizationLog.Action.ADD_DENTIST,
                "EDIT": ManagerAuthorizationLog.Action.EDIT_DENTIST,
                "DELETE": ManagerAuthorizationLog.Action.DELETE_DENTIST,
            }
            action_value = action_map.get(raw_action)
            if action_value is None:
                return Response(
                    {"error": "Invalid action. Use one of: ADD, EDIT, DELETE."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

            logs = ManagerAuthorizationLog.objects.filter(
                user=user,
                action=action_value,
                verified_at__isnull=True,
            )
            if workplace_id is not None:
                logs = logs.filter(workplace_id=workplace_id)

            auth_log = logs.order_by("-otp_created_at").first()

            if auth_log is None:
                return Response(
                    {"error": "No pending authorization request found to resend."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        # Send SMS asynchronously
        def send_sms_async():
            try:
                send_sms_otp(user.mobile_phone_number, auth_log.otp)
            except Exception:  # pylint: disable=broad-exception-caught
                logger.exception("Failed to resend manager authorization OTP via SMS")

        sms_thread = Thread(target=send_sms_async)
        sms_thread.daemon = True
        sms_thread.start()

        return Response(
            {
                "message": "A new authorization code has been sent to manager mobile.",
                "authorization_id": auth_log.id,
            },
            status=status.HTTP_200_OK,
        )
