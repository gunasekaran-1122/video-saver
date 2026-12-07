from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from .models import OTP, Profile
from downloader.tests import make_user


class RoleTrustTests(APITestCase):
    """The backend must never trust a client-submitted role/admin flag."""

    def test_register_ignores_any_client_supplied_role(self):
        resp = self.client.post(reverse("auth_register"), {
            "username": "sneaky", "email": "sneaky@example.com",
            "password": "StrongPassw0rd!", "confirm_password": "StrongPassw0rd!",
            "role": "ADMIN", "is_staff": True,  # attacker-supplied, must be ignored
        })
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        # Account creation is deferred until the OTP is verified.
        self.assertFalse(User.objects.filter(username="sneaky").exists())
        otp = OTP.objects.get(email="sneaky@example.com", purpose="signup")
        verify = self.client.post(reverse("auth_verify_otp"), {
            "email": "sneaky@example.com", "code": otp.code,
        })
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        user = User.objects.get(username="sneaky")
        self.assertEqual(user.profile.role, Profile.Role.USER)
        self.assertFalse(user.is_staff)

    def test_normal_user_cannot_promote_self_via_admin_edit_endpoint(self):
        user = make_user("plain_user")
        self.client.force_authenticate(user=user)
        resp = self.client.patch(reverse("admin_user_detail", args=[user.id]), {"role": "ADMIN"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)


class DeferredRegistrationTests(APITestCase):
    """A User row must only be created after the emailed code is verified."""

    def setUp(self):
        self.payload = {
            "username": "deferred_user",
            "email": "deferred@example.com",
            "password": "StrongPassw0rd!",
            "confirm_password": "StrongPassw0rd!",
        }

    def register(self):
        return self.client.post(reverse("auth_register"), self.payload)

    def latest_code(self):
        return OTP.objects.filter(
            email="deferred@example.com", purpose="signup"
        ).order_by("-created_at").first().code

    def test_registration_does_not_create_a_user(self):
        resp = self.register()
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        self.assertFalse(User.objects.filter(username="deferred_user").exists())
        self.assertFalse(User.objects.filter(email="deferred@example.com").exists())

    def test_wrong_code_does_not_create_a_user(self):
        self.register()
        resp = self.client.post(reverse("auth_verify_otp"), {
            "email": "deferred@example.com", "code": "000000",
        })
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertFalse(User.objects.filter(username="deferred_user").exists())

    def test_verification_creates_active_verified_user_who_can_login(self):
        self.register()
        resp = self.client.post(reverse("auth_verify_otp"), {
            "email": "deferred@example.com", "code": self.latest_code(),
        })
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertIn("tokens", resp.data)
        user = User.objects.get(username="deferred_user")
        self.assertTrue(user.is_active)
        self.assertTrue(user.profile.email_verified)
        self.assertTrue(user.check_password("StrongPassw0rd!"))
        login = self.client.post(reverse("auth_login"), {
            "username": "deferred_user", "password": "StrongPassw0rd!",
        })
        self.assertEqual(login.status_code, status.HTTP_200_OK)

    def test_resend_issues_a_new_code_before_the_account_exists(self):
        self.register()
        old = OTP.objects.filter(
            email="deferred@example.com", purpose="signup", is_used=False
        ).first()
        resp = self.client.post(reverse("auth_resend_otp"), {"email": "deferred@example.com"})
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        old.refresh_from_db()
        self.assertTrue(old.is_used)
        self.assertTrue(
            OTP.objects.filter(
                email="deferred@example.com", purpose="signup", is_used=False
            ).exists()
        )
        self.assertFalse(User.objects.filter(username="deferred_user").exists())


class AdminSelfProtectionTests(APITestCase):
    def setUp(self):
        self.admin = make_user("root_admin", role=Profile.Role.ADMIN)
        self.client.force_authenticate(user=self.admin)

    def test_admin_cannot_deactivate_self(self):
        resp = self.client.patch(reverse("admin_user_detail", args=[self.admin.id]), {"is_active": False}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)

    def test_admin_cannot_delete_self(self):
        resp = self.client.delete(reverse("admin_user_detail", args=[self.admin.id]))
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)


class StrongPasswordRegistrationTests(APITestCase):
    def test_weak_password_is_rejected(self):
        resp = self.client.post(reverse("auth_register"), {
            "username": "weakling",
            "email": "weakling@example.com",
            "password": "alllowercase1",
            "confirm_password": "alllowercase1",
        })
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("password", resp.data)
        self.assertFalse(User.objects.filter(username="weakling").exists())

    def test_mismatched_confirmation_is_rejected(self):
        resp = self.client.post(reverse("auth_register"), {
            "username": "mismatch",
            "email": "mismatch@example.com",
            "password": "StrongPassw0rd!",
            "confirm_password": "DifferentPassw0rd!",
        })
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("confirm_password", resp.data)


class ProfileUpdateTests(APITestCase):
    def setUp(self):
        self.user = make_user("editable")
        self.client.force_authenticate(user=self.user)

    def test_update_username_persists(self):
        resp = self.client.patch(reverse("me"), {"username": "renamed_user"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.user.refresh_from_db()
        self.assertEqual(self.user.username, "renamed_user")
        self.assertEqual(resp.data["username"], "renamed_user")

    def test_cannot_take_another_users_username(self):
        make_user("already_taken")
        resp = self.client.patch(reverse("me"), {"username": "already_taken"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("username", resp.data)

    def test_email_change_requires_new_verification_code(self):
        resp = self.client.patch(reverse("me"), {"email": "new-address@example.com"}, format="json")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data.get("email_verification_required"))
        self.user.refresh_from_db()
        self.assertEqual(self.user.email, "new-address@example.com")
        self.user.profile.refresh_from_db()
        self.assertFalse(self.user.profile.email_verified)

        from .models import OTP
        otp = OTP.objects.get(email="new-address@example.com", purpose="email_change")
        verify = self.client.post(reverse("me_email_verify"), {"code": otp.code}, format="json")
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        self.user.profile.refresh_from_db()
        self.assertTrue(self.user.profile.email_verified)

    def test_avatar_upload_is_saved_and_exposed(self):
        from django.core.files.uploadedfile import SimpleUploadedFile
        import base64

        # 1x1 transparent PNG
        png = base64.b64decode(
            "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk"
            "YAAAAAYAAjCB0C8AAAAASUVORK5CYII="
        )
        upload = SimpleUploadedFile("avatar.png", png, content_type="image/png")
        resp = self.client.patch(reverse("me"), {"avatar": upload}, format="multipart")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertTrue(resp.data["avatar_url"].endswith(".png"))
        self.user.profile.refresh_from_db()
        self.assertTrue(self.user.profile.avatar.name)

    def test_rejects_oversized_avatar(self):
        from django.core.files.uploadedfile import SimpleUploadedFile

        big = SimpleUploadedFile("big.png", b"x" * (5 * 1024 * 1024 + 1), content_type="image/png")
        resp = self.client.patch(reverse("me"), {"avatar": big}, format="multipart")
        self.assertEqual(resp.status_code, status.HTTP_400_BAD_REQUEST)
        self.assertIn("avatar", resp.data)
