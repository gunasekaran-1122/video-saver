from django.contrib import admin
from .models import AuditLog, OTP, Profile


@admin.register(Profile)
class ProfileAdmin(admin.ModelAdmin):
    list_display = ("user", "role", "email_verified", "avatar", "created_at")
    list_filter = ("role", "email_verified")
    search_fields = ("user__username", "user__email")


@admin.register(OTP)
class OTPAdmin(admin.ModelAdmin):
    list_display = ("email", "purpose", "code", "is_used", "created_at", "expires_at")
    list_filter = ("purpose", "is_used")
    search_fields = ("email",)
    readonly_fields = ("code", "created_at")


@admin.register(AuditLog)
class AuditLogAdmin(admin.ModelAdmin):
    list_display = ("created_at", "admin_user", "action", "target_user", "ip_address")
    list_filter = ("action",)
    search_fields = ("admin_user__username", "target_user__username", "description")
    readonly_fields = [f.name for f in AuditLog._meta.fields]

    def has_add_permission(self, request):
        return False  # audit logs are only ever created by the app itself
