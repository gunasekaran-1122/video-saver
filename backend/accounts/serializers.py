from django.contrib.auth.models import User
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from django.db.models import Count
from rest_framework import serializers

from .models import AuditLog, PendingRegistration, Profile

MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_AVATAR_TYPES = {"image/jpeg", "image/png", "image/webp", "image/gif"}


def validate_avatar_file(image):
    """Shared validation for registration and profile-update uploads."""
    if image is None:
        return image
    if image.size > MAX_AVATAR_BYTES:
        raise serializers.ValidationError("Profile photo must be 5 MB or smaller.")
    content_type = getattr(image, "content_type", "") or ""
    if content_type and content_type not in ALLOWED_AVATAR_TYPES:
        raise serializers.ValidationError("Profile photo must be a JPG, PNG, WEBP or GIF image.")
    return image


class RegisterSerializer(serializers.Serializer):
    username = serializers.CharField(max_length=150)
    email = serializers.EmailField()
    password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)
    profile_photo = serializers.ImageField(required=False, allow_null=True, write_only=True)

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Username is required.")
        if User.objects.filter(username__iexact=value).exists():
            raise serializers.ValidationError("That username is already taken.")
        return value

    def validate_profile_photo(self, value):
        return validate_avatar_file(value)

    def validate_email(self, value):
        value = value.strip().lower()
        # NOTE: we intentionally do NOT block registration just because the email
        # was used by a *deactivated* account — re-registration after account
        # deletion/deactivation is allowed by design (see PRIVACY / re-register spec).
        if User.objects.filter(email__iexact=value, is_active=True).exists():
            raise serializers.ValidationError("An active account with this email already exists.")
        return value

    def validate(self, attrs):
        if attrs["password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"password": list(exc.messages)})

        # A username "reserved" by an unverified signup for a different email is
        # still taken; allow the same email to retry/update its own signup.
        pending_username_taken = (
            PendingRegistration.objects.filter(username__iexact=attrs["username"])
            .exclude(email__iexact=attrs["email"])
            .exists()
        )
        if pending_username_taken:
            raise serializers.ValidationError({"username": "That username is already taken."})
        return attrs


class LoginSerializer(serializers.Serializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True)


class VerifyOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(max_length=6, min_length=6)


class ResendOTPSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ForgotPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()


class ResetPasswordSerializer(serializers.Serializer):
    email = serializers.EmailField()
    code = serializers.CharField(max_length=6, min_length=6)
    new_password = serializers.CharField(write_only=True)
    confirm_password = serializers.CharField(write_only=True)

    def validate(self, attrs):
        if attrs["new_password"] != attrs["confirm_password"]:
            raise serializers.ValidationError({"confirm_password": "Passwords do not match."})
        try:
            validate_password(attrs["new_password"])
        except DjangoValidationError as exc:
            raise serializers.ValidationError({"new_password": list(exc.messages)})
        return attrs


class MeSerializer(serializers.ModelSerializer):
    """The authenticated user's own profile. Only self-editable fields are writable."""

    total_downloads = serializers.SerializerMethodField()
    account_status = serializers.SerializerMethodField()
    role = serializers.CharField(source="profile.role", read_only=True)
    email_verified = serializers.BooleanField(source="profile.email_verified", read_only=True)
    avatar_url = serializers.SerializerMethodField()
    avatar = serializers.ImageField(required=False, allow_null=True, write_only=True)
    created_at = serializers.DateTimeField(source="date_joined", read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name",
            "created_at", "account_status", "total_downloads", "role",
            "email_verified", "avatar", "avatar_url",
        ]
        read_only_fields = ["id", "created_at", "account_status", "total_downloads", "role"]

    def get_total_downloads(self, obj):
        return obj.download_history.count()

    def get_account_status(self, obj):
        return "Active" if obj.is_active else "Inactive"

    def get_avatar_url(self, obj):
        profile = getattr(obj, "profile", None)
        avatar = getattr(profile, "avatar", None)
        if not avatar:
            return ""
        try:
            url = avatar.url
        except (ValueError, AttributeError):
            return ""
        request = self.context.get("request")
        return request.build_absolute_uri(url) if request else url

    def validate_username(self, value):
        value = value.strip()
        if not value:
            raise serializers.ValidationError("Username is required.")
        qs = User.objects.filter(username__iexact=value)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("That username is already taken.")
        return value

    def validate_email(self, value):
        value = value.strip().lower()
        if not value:
            raise serializers.ValidationError("Email address is required.")
        qs = User.objects.filter(email__iexact=value, is_active=True)
        if self.instance is not None:
            qs = qs.exclude(pk=self.instance.pk)
        if qs.exists():
            raise serializers.ValidationError("An active account with this email already exists.")
        return value

    def validate_avatar(self, value):
        return validate_avatar_file(value)

    def update(self, instance, validated_data):
        avatar = validated_data.pop("avatar", serializers.empty)
        email_changed = (
            "email" in validated_data
            and (validated_data["email"] or "").lower() != (instance.email or "").lower()
        )

        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()

        profile = instance.profile
        update_fields = []
        if avatar is not serializers.empty:
            profile.avatar = avatar
            update_fields.append("avatar")
        if email_changed:
            # A new address must be re-verified through the same OTP flow used
            # during signup. The old address is no longer authoritative.
            profile.email_verified = False
            update_fields.append("email_verified")
        if update_fields:
            profile.save(update_fields=update_fields)
        return instance


class VerifyEmailCodeSerializer(serializers.Serializer):
    code = serializers.CharField(max_length=6, min_length=6)


class AdminUserListSerializer(serializers.ModelSerializer):
    """Row shown in the admin user-management table. Uses annotated counts (no N+1)."""

    total_downloads = serializers.IntegerField(read_only=True)
    account_status = serializers.SerializerMethodField()
    role = serializers.CharField(source="profile.role", read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name",
            "date_joined", "account_status", "total_downloads", "role", "is_active",
        ]

    def get_account_status(self, obj):
        return "Active" if obj.is_active else "Inactive"

    @staticmethod
    def annotate_queryset(queryset):
        return queryset.annotate(total_downloads=Count("download_history"))


class AdminUserDetailSerializer(serializers.ModelSerializer):
    total_downloads = serializers.SerializerMethodField()
    successful_downloads = serializers.SerializerMethodField()
    failed_downloads = serializers.SerializerMethodField()
    account_status = serializers.SerializerMethodField()
    role = serializers.CharField(source="profile.role", read_only=True)

    class Meta:
        model = User
        fields = [
            "id", "username", "email", "first_name", "last_name",
            "date_joined", "last_login", "account_status",
            "total_downloads", "successful_downloads", "failed_downloads", "role",
        ]

    def get_total_downloads(self, obj):
        return obj.download_history.count()

    def get_successful_downloads(self, obj):
        return obj.download_history.filter(status="COMPLETED").count()

    def get_failed_downloads(self, obj):
        return obj.download_history.filter(status="FAILED").count()

    def get_account_status(self, obj):
        return "Active" if obj.is_active else "Inactive"


class AdminUserEditSerializer(serializers.ModelSerializer):
    """Fields an admin is allowed to edit. Role changes go through a dedicated
    field so they're explicit and always audit-logged."""

    role = serializers.ChoiceField(choices=Profile.Role.choices, required=False)

    class Meta:
        model = User
        fields = ["first_name", "last_name", "email", "is_active", "role"]

    def update(self, instance, validated_data):
        role = validated_data.pop("role", None)
        for attr, value in validated_data.items():
            setattr(instance, attr, value)
        instance.save()
        if role is not None:
            instance.profile.role = role
            instance.profile.save(update_fields=["role"])
        return instance


class AuditLogSerializer(serializers.ModelSerializer):
    admin_username = serializers.CharField(source="admin_user.username", read_only=True, default=None)
    target_username = serializers.CharField(source="target_user.username", read_only=True, default=None)

    class Meta:
        model = AuditLog
        fields = [
            "id", "admin_username", "action", "target_username",
            "target_object_id", "description", "ip_address", "created_at",
        ]
