import threading

from django.contrib.auth import authenticate
from django.contrib.auth.hashers import make_password
from django.contrib.auth.models import User
from django.core.mail import EmailMultiAlternatives
from django.conf import settings
from django.db import IntegrityError, transaction
from django.db.models import Q
from django.shortcuts import get_object_or_404
from django.template.loader import render_to_string
from django.utils import timezone

from rest_framework import generics, permissions, status, viewsets, filters
from rest_framework.response import Response
from rest_framework.views import APIView
from rest_framework_simplejwt.tokens import RefreshToken, TokenError
from rest_framework_simplejwt.exceptions import TokenError as SimpleJWTTokenError
from django_filters.rest_framework import DjangoFilterBackend

from .models import AuditLog, OTP, PendingRegistration, Profile
from .permissions import IsAdminRole
from .serializers import (
    AdminUserDetailSerializer,
    AdminUserEditSerializer,
    AdminUserListSerializer,
    AuditLogSerializer,
    ForgotPasswordSerializer,
    LoginSerializer,
    MeSerializer,
    RegisterSerializer,
    ResendOTPSerializer,
    ResetPasswordSerializer,
    VerifyEmailCodeSerializer,
    VerifyOTPSerializer,
)


# ─── helpers ────────────────────────────────────────────────────────────

def _send_otp_email(email, code, purpose):
    """Deliver the OTP email without blocking the API response.

    Gmail SMTP (connect + TLS + send) can take several seconds. Registration
    and resend only need the code to exist in the database, so hand delivery
    to a short-lived daemon thread and respond immediately.
    """
    threading.Thread(
        target=_deliver_otp_email,
        args=(email, code, purpose),
        daemon=True,
        name="otp-email",
    ).start()


def _deliver_otp_email(email, code, purpose):
    subjects = {
        "signup": "Your VideoSaver verification code",
        "reset": "Your VideoSaver password reset code",
        "email_change": "Your VideoSaver email verification code",
    }
    subject = subjects.get(purpose, "Your VideoSaver verification code")
    context = {"code": code, "purpose": purpose, "minutes": 2}
    try:
        text_body = render_to_string("accounts/emails/otp_email.txt", context)
        html_body = render_to_string("accounts/emails/otp_email.html", context)
        msg = EmailMultiAlternatives(subject, text_body, settings.DEFAULT_FROM_EMAIL, [email])
        msg.attach_alternative(html_body, "text/html")
        msg.send(fail_silently=True)
    except Exception:
        # Never let email delivery failures leak internal errors to the client.
        pass


def _tokens_for(user):
    refresh = RefreshToken.for_user(user)
    return {"access": str(refresh.access_token), "refresh": str(refresh)}


# ─── AUTH ───────────────────────────────────────────────────────────────

class RegisterView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_register"

    def post(self, request):
        serializer = RegisterSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        data = serializer.validated_data

        # Do NOT create the User yet: hold the signup (password already hashed)
        # until the emailed code is verified. Re-registering with the same email
        # replaces the older pending attempt.
        PendingRegistration.objects.update_or_create(
            email=data["email"],
            defaults={
                "username": data["username"],
                "password_hash": make_password(data["password"]),
                "avatar": data.get("profile_photo"),
            },
        )

        otp = OTP.create_for(data["email"], purpose="signup")
        _send_otp_email(data["email"], otp.code, "signup")

        return Response(
            {"detail": "Verification code sent. Check your email to finish creating your account."},
            status=status.HTTP_201_CREATED,
        )


class VerifyOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_otp"

    def post(self, request):
        serializer = VerifyOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        code = serializer.validated_data["code"]

        pending = PendingRegistration.objects.filter(email__iexact=email).first()
        # Backward compatibility: accounts created by the old flow (User row with
        # is_active=False, waiting for OTP) must still be verifiable.
        legacy_user = None
        if pending is None:
            legacy_user = User.objects.filter(email__iexact=email, is_active=False).first()

        if pending is None and legacy_user is None:
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)

        if pending is not None:
            # The email/username may have been claimed while this signup was pending.
            if User.objects.filter(email__iexact=pending.email, is_active=True).exists():
                return Response(
                    {"detail": "An active account with this email already exists."},
                    status=status.HTTP_400_BAD_REQUEST,
                )
            if User.objects.filter(username__iexact=pending.username).exists():
                return Response(
                    {"detail": "That username is no longer available. Please register again."},
                    status=status.HTTP_400_BAD_REQUEST,
                )

        otp = OTP.objects.filter(email__iexact=email, purpose="signup", is_used=False).first()
        if not otp or not otp.is_valid():
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)
        if otp.code != code:
            otp.attempts += 1
            otp.save(update_fields=["attempts"])
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)

        try:
            with transaction.atomic():
                otp.is_used = True
                otp.save(update_fields=["is_used"])

                if pending is not None:
                    # Create the account only now that the code is confirmed.
                    # User.save() allocates a brand-new PK, so a re-registration
                    # after deactivation never inherits the old account's data.
                    user = User(
                        username=pending.username,
                        email=pending.email,
                        password=pending.password_hash,
                        is_active=True,
                    )
                    user.save()
                    profile = user.profile
                    profile.role = Profile.Role.USER
                    profile.email_verified = True
                    if pending.avatar:
                        profile.avatar.name = pending.avatar.name
                    profile.save()
                    pending.delete()
                else:
                    user = legacy_user
                    user.is_active = True
                    user.save(update_fields=["is_active"])
                    user.profile.email_verified = True
                    user.profile.save(update_fields=["email_verified"])
        except IntegrityError:
            # Username was claimed between the pre-check and the insert.
            return Response(
                {"detail": "That username is no longer available. Please register again."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        return Response({"detail": "Account created and verified.", "tokens": _tokens_for(user)})


class ResendOTPView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_otp"

    def post(self, request):
        serializer = ResendOTPSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        # Always return the same generic response, whether or not the email exists,
        # so this endpoint can't be used to enumerate registered accounts.
        has_pending_signup = PendingRegistration.objects.filter(email__iexact=email).exists()
        has_legacy_signup = User.objects.filter(email__iexact=email, is_active=False).exists()
        if has_pending_signup or has_legacy_signup:
            otp = OTP.create_for(email, purpose="signup")
            _send_otp_email(email, otp.code, "signup")
        return Response({"detail": "If that account exists, a new code has been sent."})


class LoginView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_login"

    def post(self, request):
        serializer = LoginSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        username = serializer.validated_data["username"]
        password = serializer.validated_data["password"]

        # Check whether the account exists and is deactivated.
        existing_user = User.objects.filter(username=username).first()
        if existing_user and not existing_user.is_active:
            return Response(
                {"detail": "This account is deactivated."},
                status=status.HTTP_403_FORBIDDEN
            )

        user = authenticate(request, username=username, password=password)

        if user is None:
            return Response(
                {"detail": "Invalid credentials."},
                status=status.HTTP_401_UNAUTHORIZED
            )

        # Return the profile alongside the tokens so the frontend can skip the
        # extra round-trip to /api/me/ right after logging in.
        user = User.objects.select_related("profile").get(pk=user.pk)
        profile = MeSerializer(user, context={"request": request}).data

        return Response({"tokens": _tokens_for(user), "user": profile})


class LogoutView(APIView):
    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        refresh_token = request.data.get("refresh")
        if refresh_token:
            try:
                RefreshToken(refresh_token).blacklist()
            except (TokenError, SimpleJWTTokenError):
                pass  # already invalid/expired — logout still succeeds
        return Response(status=status.HTTP_204_NO_CONTENT)


class ForgotPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = ForgotPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        email = serializer.validated_data["email"].strip().lower()
        user = User.objects.filter(email__iexact=email, is_active=True).first()
        if user:
            otp = OTP.create_for(email, purpose="reset")
            _send_otp_email(email, otp.code, "reset")
        # Generic response either way — don't reveal whether the email exists.
        return Response({"detail": "If that account exists, a reset code has been sent."})


class ResetPasswordView(APIView):
    permission_classes = [permissions.AllowAny]
    throttle_scope = "auth_password_reset"

    def post(self, request):
        serializer = ResetPasswordSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        d = serializer.validated_data
        email = d["email"].strip().lower()

        otp = OTP.objects.filter(email__iexact=email, purpose="reset", is_used=False).first()
        if not otp or not otp.is_valid() or otp.code != d["code"]:
            if otp:
                otp.attempts += 1
                otp.save(update_fields=["attempts"])
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)

        user = get_object_or_404(User, email__iexact=email, is_active=True)
        user.set_password(d["new_password"])
        user.save(update_fields=["password"])
        otp.is_used = True
        otp.save(update_fields=["is_used"])
        return Response({"detail": "Password updated. You can now log in."})


# ─── PROFILE (self) ───────────────────────────────────────────────────────

class MeView(generics.RetrieveUpdateAPIView):
    """GET/PATCH /api/me/ — a user can only ever see/edit their own profile."""

    serializer_class = MeSerializer
    permission_classes = [permissions.IsAuthenticated]

    def get_object(self):
        return self.request.user

    def update(self, request, *args, **kwargs):
        old_email = (request.user.email or "").strip().lower()
        response = super().update(request, *args, **kwargs)

        new_email = (request.user.email or "").strip().lower()
        if new_email and new_email != old_email:
            # Re-use the existing OTP infrastructure: the new address must be
            # confirmed before it can be treated as verified.
            otp = OTP.create_for(new_email, purpose="email_change")
            _send_otp_email(new_email, otp.code, "email_change")
            response.data["email_verification_required"] = True
            response.data["detail"] = (
                "Profile updated. We sent a verification code to your new email address."
            )
        return response


class VerifyEmailChangeView(APIView):
    """POST /api/me/email/verify/ — confirm a newly added email address."""

    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "auth_otp"

    def post(self, request):
        serializer = VerifyEmailCodeSerializer(data=request.data)
        serializer.is_valid(raise_exception=True)
        code = serializer.validated_data["code"]
        email = (request.user.email or "").strip().lower()
        if not email:
            return Response({"detail": "No email address on this account."}, status=status.HTTP_400_BAD_REQUEST)

        otp = OTP.objects.filter(email__iexact=email, purpose="email_change", is_used=False).first()
        if not otp or not otp.is_valid():
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)
        if otp.code != code:
            otp.attempts += 1
            otp.save(update_fields=["attempts"])
            return Response({"detail": "Invalid or expired code."}, status=status.HTTP_400_BAD_REQUEST)

        otp.is_used = True
        otp.save(update_fields=["is_used"])
        request.user.profile.email_verified = True
        request.user.profile.save(update_fields=["email_verified"])
        return Response({"detail": "Email address verified."})


class ResendEmailChangeOTPView(APIView):
    """POST /api/me/email/resend/ — resend the email-change verification code."""

    permission_classes = [permissions.IsAuthenticated]
    throttle_scope = "auth_otp"

    def post(self, request):
        email = (request.user.email or "").strip().lower()
        if not email:
            return Response({"detail": "No email address on this account."}, status=status.HTTP_400_BAD_REQUEST)
        if request.user.profile.email_verified:
            return Response({"detail": "This email address is already verified."})
        otp = OTP.create_for(email, purpose="email_change")
        _send_otp_email(email, otp.code, "email_change")
        return Response({"detail": "A new verification code has been sent."})


class DeleteMyAccountView(APIView):
    """Soft-delete: deactivate + blacklist all outstanding refresh tokens."""

    permission_classes = [permissions.IsAuthenticated]

    def post(self, request):
        user = request.user
        user.is_active = False
        user.save(update_fields=["is_active"])
        try:
            from rest_framework_simplejwt.token_blacklist.models import OutstandingToken, BlacklistedToken
            for token in OutstandingToken.objects.filter(user=user):
                BlacklistedToken.objects.get_or_create(token=token)
        except Exception:
            pass
        return Response({"detail": "Account deactivated."}, status=status.HTTP_200_OK)


# ─── ADMIN: USER MANAGEMENT ─────────────────────────────────────────────

class AdminUserViewSet(viewsets.ModelViewSet):
    """
    /api/admin/users/            GET (list, search/filter/paginate), POST (unused)
    /api/admin/users/<id>/       GET, PATCH, DELETE
    /api/admin/users/<id>/downloads/  (see AdminUserDownloadsView below)

    Admin-only. Role is verified server-side via IsAdminRole for every request —
    never inferred from anything the client sends.
    """

    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    filter_backends = [DjangoFilterBackend, filters.SearchFilter, filters.OrderingFilter]
    filterset_fields = ["is_active"]
    search_fields = ["username", "email"]
    ordering_fields = ["date_joined", "total_downloads", "username"]
    ordering = ["-date_joined"]
    http_method_names = ["get", "patch", "delete", "head", "options"]

    def get_queryset(self):
        qs = User.objects.select_related("profile").all()
        return AdminUserListSerializer.annotate_queryset(qs)

    def get_serializer_class(self):
        if self.action == "retrieve":
            return AdminUserDetailSerializer
        if self.action == "partial_update":
            return AdminUserEditSerializer
        return AdminUserListSerializer

    def retrieve(self, request, *args, **kwargs):
        instance = self.get_object()
        AuditLog.record(
            admin_user=request.user, action=AuditLog.Action.USER_VIEWED,
            target_user=instance, description=f"Viewed details for user #{instance.id}", request=request,
        )
        serializer = self.get_serializer(instance)
        return Response(serializer.data)

    def partial_update(self, request, *args, **kwargs):
        instance = self.get_object()

        # Guard: an admin cannot accidentally deactivate/delete themselves via this endpoint.
        deactivating_self = (
            instance == request.user and request.data.get("is_active") is False
        )
        if deactivating_self:
            return Response(
                {"detail": "You cannot deactivate your own account through the admin API."},
                status=status.HTTP_400_BAD_REQUEST,
            )

        was_active = instance.is_active
        serializer = self.get_serializer(instance, data=request.data, partial=True)
        serializer.is_valid(raise_exception=True)
        serializer.save()

        if "is_active" in request.data and was_active and not instance.is_active:
            action = AuditLog.Action.USER_DEACTIVATED
        elif "is_active" in request.data and (not was_active) and instance.is_active:
            action = AuditLog.Action.USER_REACTIVATED
        else:
            action = AuditLog.Action.USER_EDITED

        AuditLog.record(
            admin_user=request.user, action=action, target_user=instance,
            description=f"Updated user #{instance.id}: {list(request.data.keys())}", request=request,
        )
        return Response(AdminUserDetailSerializer(instance).data)

    def destroy(self, request, *args, **kwargs):
        instance = self.get_object()
        if instance == request.user:
            return Response(
                {"detail": "You cannot delete your own account through the admin API."},
                status=status.HTTP_400_BAD_REQUEST,
            )
        if instance.is_superuser and not request.user.is_superuser:
            return Response({"detail": "Only a superuser can delete another superuser."}, status=status.HTTP_403_FORBIDDEN)

        AuditLog.record(
            admin_user=request.user, action=AuditLog.Action.USER_DELETED, target_user=None,
            target_object_id=instance.id,
            description=f"Permanently deleted user #{instance.id} ({instance.username})",
            request=request,
        )
        # Downloads cascade-delete with the user (on_delete=CASCADE) — see downloader.models.
        instance.delete()
        return Response(status=status.HTTP_204_NO_CONTENT)


class AuditLogListView(generics.ListAPIView):
    serializer_class = AuditLogSerializer
    permission_classes = [permissions.IsAuthenticated, IsAdminRole]
    filter_backends = [DjangoFilterBackend, filters.OrderingFilter]
    filterset_fields = ["action", "admin_user", "target_user"]
    ordering = ["-created_at"]
    queryset = AuditLog.objects.select_related("admin_user", "target_user").all()
