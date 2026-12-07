"""
Privacy / ownership / RBAC tests (spec section "VERY IMPORTANT PRIVACY TESTS").

Run with: python manage.py test
Requires a reachable PostgreSQL instance configured via .env — Django creates
and destroys a throwaway `test_<DB_NAME>` database automatically.
"""
from django.contrib.auth.models import User
from django.urls import reverse
from rest_framework import status
from rest_framework.test import APITestCase

from accounts.models import AuditLog, OTP, Profile
from .models import DownloadHistory


def make_user(username, email=None, role=Profile.Role.USER, is_active=True):
    user = User.objects.create_user(username=username, email=email or f"{username}@example.com",
                                     password="StrongPassw0rd!", is_active=is_active)
    # signal (accounts/signals.py) already created a Profile — fetch & update it,
    # don't create a second one.
    profile = user.profile
    profile.role = role
    profile.email_verified = True
    profile.save(update_fields=["role", "email_verified"])
    return user


class OwnershipIsolationTests(APITestCase):
    """Tests 1-7: User A can never see/touch User B's data."""

    def setUp(self):
        self.user_a = make_user("alice")
        self.user_b = make_user("bob")
        self.download_a = DownloadHistory.objects.create(user=self.user_a, file_name="a.mp4", platform="YouTube")
        self.download_b = DownloadHistory.objects.create(user=self.user_b, file_name="b.mp4", platform="YouTube")
        self.client.force_authenticate(user=self.user_a)

    def test_01_cannot_see_other_users_history(self):
        resp = self.client.get(reverse("history_list"))
        ids = [row["id"] for row in resp.data["results"]]
        self.assertIn(self.download_a.id, ids)
        self.assertNotIn(self.download_b.id, ids)

    def test_02_cannot_access_other_users_download_by_id(self):
        resp = self.client.get(reverse("history_detail", args=[self.download_b.id]))
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)

    def test_03_cannot_delete_other_users_download(self):
        resp = self.client.delete(reverse("history_detail", args=[self.download_b.id]))
        self.assertEqual(resp.status_code, status.HTTP_404_NOT_FOUND)
        self.assertTrue(DownloadHistory.objects.filter(id=self.download_b.id).exists())

    def test_04_clear_history_only_clears_own(self):
        self.client.post(reverse("history_clear"))
        self.assertFalse(DownloadHistory.objects.filter(id=self.download_a.id).exists())
        self.assertTrue(DownloadHistory.objects.filter(id=self.download_b.id).exists())

    def test_05_cannot_access_admin_user_list(self):
        resp = self.client.get(reverse("admin_users_list"))
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_06_cannot_access_admin_analytics(self):
        resp = self.client.get(reverse("admin_analytics"))
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_07_cannot_access_other_users_profile(self):
        # /api/me/ only ever returns request.user — there is no <id> in the URL
        # to manipulate, which is itself the control here.
        resp = self.client.get(reverse("me"))
        self.assertEqual(resp.data["username"], self.user_a.username)
        self.assertNotEqual(resp.data["username"], self.user_b.username)


class AdminAccessTests(APITestCase):
    """Tests 8-9: Admin can see everything."""

    def setUp(self):
        self.admin = make_user("admin1", role=Profile.Role.ADMIN)
        self.user_a = make_user("alice2")
        DownloadHistory.objects.create(user=self.user_a, file_name="a.mp4", platform="YouTube")
        DownloadHistory.objects.create(user=self.user_a, file_name="a2.mp4", platform="Instagram")
        self.client.force_authenticate(user=self.admin)

    def test_08_admin_can_see_all_users(self):
        resp = self.client.get(reverse("admin_users_list"))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        usernames = [u["username"] for u in resp.data["results"]]
        self.assertIn(self.user_a.username, usernames)
        self.assertIn(self.admin.username, usernames)

    def test_09_admin_can_see_selected_users_full_history(self):
        resp = self.client.get(reverse("admin_user_downloads", args=[self.user_a.id]))
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["count"], 2)


class DeactivationAndReRegistrationTests(APITestCase):
    """Tests 10-12: deactivation blocks login; new accounts get new IDs and no
    visibility into the old account's downloads."""

    def test_10_deactivated_user_cannot_login(self):
        make_user("charlie", is_active=False)
        resp = self.client.post(reverse("auth_login"), {"username": "charlie", "password": "StrongPassw0rd!"})
        self.assertEqual(resp.status_code, status.HTTP_403_FORBIDDEN)

    def test_11_new_registration_gets_new_user_id(self):
        old_user = make_user("dana", email="dana@example.com", is_active=False)  # simulates a deactivated old account
        resp = self.client.post(reverse("auth_register"), {
            "username": "dana2", "email": "dana@example.com",
            "password": "AnotherStrongPass1!", "confirm_password": "AnotherStrongPass1!",
        })
        self.assertEqual(resp.status_code, status.HTTP_201_CREATED)
        # The account is only created once the emailed code is verified.
        self.assertFalse(User.objects.filter(username="dana2").exists())
        otp = OTP.objects.get(email="dana@example.com", purpose="signup")
        verify = self.client.post(reverse("auth_verify_otp"), {
            "email": "dana@example.com", "code": otp.code,
        })
        self.assertEqual(verify.status_code, status.HTTP_200_OK)
        new_user = User.objects.get(username="dana2")
        self.assertNotEqual(new_user.id, old_user.id)

    def test_12_new_account_cannot_see_old_accounts_downloads(self):
        old_user = make_user("erin_old", email="erin@example.com", is_active=False)
        DownloadHistory.objects.create(user=old_user, file_name="old.mp4", platform="YouTube")

        new_user = make_user("erin_new", email="erin@example.com")
        self.client.force_authenticate(user=new_user)
        resp = self.client.get(reverse("history_list"))
        self.assertEqual(resp.data["count"], 0)


class AuditLogTests(APITestCase):
    """Test 13: admin actions create audit logs."""

    def setUp(self):
        self.admin = make_user("admin2", role=Profile.Role.ADMIN)
        self.target = make_user("frank")
        self.client.force_authenticate(user=self.admin)

    def test_13_admin_actions_create_audit_logs(self):
        self.client.patch(reverse("admin_user_detail", args=[self.target.id]), {"is_active": False}, format="json")
        self.assertTrue(
            AuditLog.objects.filter(admin_user=self.admin, target_user=self.target, action=AuditLog.Action.USER_DEACTIVATED).exists()
        )


class PaginationFilteringOwnershipTests(APITestCase):
    """Test 14: pagination/filtering never bypasses ownership."""

    def setUp(self):
        self.user_a = make_user("gina")
        self.user_b = make_user("hank")
        for i in range(25):
            DownloadHistory.objects.create(user=self.user_a, file_name=f"a{i}.mp4", platform="YouTube")
        DownloadHistory.objects.create(user=self.user_b, file_name="secret.mp4", platform="YouTube")
        self.client.force_authenticate(user=self.user_a)

    def test_14_pagination_never_leaks_other_users_rows(self):
        seen_ids = set()
        url = reverse("history_list") + "?page=1"
        for page in ("1", "2"):
            resp = self.client.get(reverse("history_list"), {"page": page})
            if resp.status_code != status.HTTP_200_OK:
                break
            seen_ids.update(row["id"] for row in resp.data["results"])
        self.assertEqual(seen_ids, set(DownloadHistory.objects.filter(user=self.user_a).values_list("id", flat=True)))

        # A search/filter query string can't be abused to reach into another user's rows.
        resp = self.client.get(reverse("history_list"), {"search": "secret"})
        self.assertEqual(resp.data["count"], 0)


class DownloadStatusAndCancellationTests(APITestCase):
    """Tests for status behavior: no PENDING or CANCELLED, cancellation marks record as FAILED."""

    def setUp(self):
        self.user = make_user("status_user")
        self.admin = make_user("status_admin", role=Profile.Role.ADMIN)

    def test_only_allowed_statuses_exist(self):
        allowed = {"PROCESSING", "DOWNLOADING", "COMPLETED", "FAILED"}
        self.assertEqual(set(DownloadHistory.Status.values), allowed)

    def test_cancel_marks_record_as_failed(self):
        self.client.force_authenticate(user=self.user)
        item = DownloadHistory.objects.create(
            user=self.user,
            file_name="https://www.youtube.com/watch?v=example",
            platform="YouTube",
            status=DownloadHistory.Status.DOWNLOADING,
        )
        resp = self.client.post("/api/me/downloads/cancel/", {"id": item.id})
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertEqual(resp.data["status"], "FAILED")

        item.refresh_from_db()
        self.assertEqual(item.status, DownloadHistory.Status.FAILED)
        self.assertIn("cancelled", item.error_message.lower())
        self.assertIsNotNone(item.completed_at)
        self.assertEqual(item.file_name, "https://www.youtube.com/watch?v=example")

    def test_analytics_exclude_pending_and_cancelled(self):
        # User analytics
        self.client.force_authenticate(user=self.user)
        resp = self.client.get("/api/me/analytics/")
        self.assertEqual(resp.status_code, status.HTTP_200_OK)
        self.assertNotIn("pending", resp.data)
        self.assertNotIn("cancelled", resp.data)

        # Admin analytics
        self.client.force_authenticate(user=self.admin)
        resp_admin = self.client.get("/api/admin/analytics/")
        self.assertEqual(resp_admin.status_code, status.HTTP_200_OK)
        self.assertNotIn("pending_downloads", resp_admin.data)
        self.assertNotIn("cancelled_downloads", resp_admin.data)

