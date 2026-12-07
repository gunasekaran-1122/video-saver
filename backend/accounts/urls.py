from django.urls import path
from rest_framework_simplejwt.views import TokenRefreshView

from . import views

urlpatterns = [
    # ── auth ──────────────────────────────────────────────
    path("auth/register/", views.RegisterView.as_view(), name="auth_register"),
    path("auth/verify-otp/", views.VerifyOTPView.as_view(), name="auth_verify_otp"),
    path("auth/resend-otp/", views.ResendOTPView.as_view(), name="auth_resend_otp"),
    path("auth/login/", views.LoginView.as_view(), name="auth_login"),
    path("auth/refresh/", TokenRefreshView.as_view(), name="auth_refresh"),
    path("auth/logout/", views.LogoutView.as_view(), name="auth_logout"),
    path("auth/forgot-password/", views.ForgotPasswordView.as_view(), name="auth_forgot_password"),
    path("auth/reset-password/", views.ResetPasswordView.as_view(), name="auth_reset_password"),

    # ── self ──────────────────────────────────────────────
    path("me/", views.MeView.as_view(), name="me"),
    path("me/email/verify/", views.VerifyEmailChangeView.as_view(), name="me_email_verify"),
    path("me/email/resend/", views.ResendEmailChangeOTPView.as_view(), name="me_email_resend"),
    path("me/delete/", views.DeleteMyAccountView.as_view(), name="me_delete"),

    # ── admin ─────────────────────────────────────────────
    path("admin/users/", views.AdminUserViewSet.as_view({"get": "list"}), name="admin_users_list"),
    path(
        "admin/users/<int:pk>/",
        views.AdminUserViewSet.as_view({"get": "retrieve", "patch": "partial_update", "delete": "destroy"}),
        name="admin_user_detail",
    ),
    path("admin/audit-logs/", views.AuditLogListView.as_view(), name="admin_audit_logs"),
]
