import random
from datetime import timedelta

from django.conf import settings
from django.db import models
from django.utils import timezone


class Profile(models.Model):
    """Extra fields on top of Django's built-in User: role (RBAC) + verification flag."""

    class Role(models.TextChoices):
        USER = "USER", "User"
        ADMIN = "ADMIN", "Admin"

    user = models.OneToOneField(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="profile")
    role = models.CharField(max_length=10, choices=Role.choices, default=Role.USER)
    email_verified = models.BooleanField(default=False)
    avatar = models.ImageField(upload_to="avatars/%Y/%m/", blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"Profile<{self.user.username}:{self.role}>"

    @property
    def is_admin(self):
        # Authoritative admin check: DB-backed role OR Django's own staff/superuser flags.
        # Never trust a role claimed by the client — this is always read from the DB.
        return self.role == self.Role.ADMIN or self.user.is_staff or self.user.is_superuser


class OTP(models.Model):
    PURPOSE_CHOICES = [
        ("signup", "Signup verification"),
        ("reset", "Password reset"),
        ("email_change", "Email change verification"),
    ]

    email = models.EmailField()
    code = models.CharField(max_length=6)
    purpose = models.CharField(max_length=12, choices=PURPOSE_CHOICES)
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    is_used = models.BooleanField(default=False)
    attempts = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"OTP({self.email}, {self.purpose})"

    @staticmethod
    def generate_code():
        return f"{random.randint(0, 999999):06d}"

    @classmethod
    def create_for(cls, email, purpose, valid_minutes=2):
        cls.objects.filter(email=email, purpose=purpose, is_used=False).update(is_used=True)
        return cls.objects.create(
            email=email,
            code=cls.generate_code(),
            purpose=purpose,
            expires_at=timezone.now() + timedelta(minutes=valid_minutes),
        )

    def is_valid(self):
        return (not self.is_used) and self.attempts < 5 and timezone.now() <= self.expires_at


class PendingRegistration(models.Model):
    """Signup data held until the emailed OTP is verified.

    A User row is only created after a successful verification, so abandoned
    or failed registrations never leave an account behind. The password is
    already hashed when stored here — the raw password is never persisted.
    """

    username = models.CharField(max_length=150)
    email = models.EmailField(unique=True)
    password_hash = models.CharField(max_length=128)
    avatar = models.ImageField(upload_to="pending_avatars/%Y/%m/", blank=True, null=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"PendingRegistration({self.email})"


class AuditLog(models.Model):
    """Tracks admin actions for accountability. Never store credentials/tokens here."""

    class Action(models.TextChoices):
        USER_VIEWED = "USER_VIEWED", "Viewed user details"
        USER_EDITED = "USER_EDITED", "Edited user"
        USER_DEACTIVATED = "USER_DEACTIVATED", "Deactivated user"
        USER_REACTIVATED = "USER_REACTIVATED", "Reactivated user"
        USER_DELETED = "USER_DELETED", "Deleted user"
        DOWNLOAD_DELETED = "DOWNLOAD_DELETED", "Deleted a download record"
        DOWNLOAD_VIEWED = "DOWNLOAD_VIEWED", "Viewed a user's downloads"

    admin_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        related_name="audit_logs_performed",
    )
    action = models.CharField(max_length=30, choices=Action.choices)
    target_user = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name="audit_logs_targeting_me",
    )
    target_object_id = models.CharField(max_length=50, blank=True, default="")
    description = models.CharField(max_length=500, blank=True, default="")
    ip_address = models.GenericIPAddressField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ["-created_at"]

    def __str__(self):
        return f"{self.action} by {self.admin_user_id} @ {self.created_at:%Y-%m-%d %H:%M}"

    @classmethod
    def record(cls, admin_user, action, target_user=None, target_object_id="", description="", request=None):
        ip = None
        if request is not None:
            xff = request.META.get("HTTP_X_FORWARDED_FOR")
            ip = xff.split(",")[0].strip() if xff else request.META.get("REMOTE_ADDR")
        return cls.objects.create(
            admin_user=admin_user,
            action=action,
            target_user=target_user,
            target_object_id=str(target_object_id),
            description=description,
            ip_address=ip,
        )
