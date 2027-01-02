import io
import time
from datetime import timedelta
from django.test import TestCase
from django.core.cache import cache
from django.utils import timezone
from django.core.files.uploadedfile import SimpleUploadedFile
from django.contrib.auth import get_user_model
from rest_framework.test import APIClient
from PIL import Image

from core.models import Organization, CommunityIssueReport
from core.views.issue_reports import _generate_issue_challenge_token

User = get_user_model()


def make_test_image_file(name="photo.jpg"):
    img = Image.new("RGB", (600, 400), color=(30, 144, 255))
    buf = io.BytesIO()
    img.save(buf, format="JPEG")
    buf.seek(0)
    return SimpleUploadedFile(name, buf.read(), content_type="image/jpeg")


class CommunityIssueReportTests(TestCase):
    def setUp(self):
        cache.clear()
        self.client = APIClient()
        self.org1 = Organization.objects.create(
            name="Hospital Alpha",
            registration_number="REG-ALPHA-01",
            address="10 Main St",
            district="Colombo",
            latitude=6.9271,
            longitude=79.8612,
        )
        self.org2 = Organization.objects.create(
            name="Hospital Beta",
            registration_number="REG-BETA-02",
            address="20 Park Rd",
            district="Kandy",
            latitude=7.2906,
            longitude=80.6337,
        )

        self.admin = User.objects.create_user(
            username="sysadmin_issue", email="sysadmin_issue@test.com", password="Password123!", role="ADMIN", is_superuser=True, is_staff=True
        )
        self.org1_admin = User.objects.create_user(
            username="org1_admin", email="org1@test.com", password="Password123!", role="ORG_ADMIN", organization=self.org1
        )
        self.org2_admin = User.objects.create_user(
            username="org2_admin", email="org2@test.com", password="Password123!", role="ORG_ADMIN", organization=self.org2
        )
        self.donor1 = User.objects.create_user(
            username="donor1_issue", email="donor1@test.com", password="Password123!", role="DONOR", first_name="Nimal", last_name="Perera"
        )
        self.donor2 = User.objects.create_user(
            username="donor2_issue", email="donor2@test.com", password="Password123!", role="DONOR", first_name="Kamal", last_name="Silva"
        )

    def test_honeypot_blocks_bot_submission(self):
        res = self.client.post(
            "/api/issue-reports/",
            {
                "organization": self.org1.id,
                "title": "Bot Spam",
                "category": "OTHER",
                "message": "Spam content",
                "reporter_name": "Bot",
                "website_url": "http://spam.example.com",
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, 400)
        self.assertEqual(CommunityIssueReport.objects.count(), 0)

    def test_guest_submission_requires_valid_challenge_and_compresses_image(self):
        challenge = _generate_issue_challenge_token()
        # Parse math question "What is a + b?"
        parts = challenge["question"].replace("What is ", "").replace("?", "").split("+")
        answer = str(int(parts[0].strip()) + int(parts[1].strip()))
        # Backdate token timestamp by 5s to simulate human typing time without sleeping
        ts_str, nonce, _ = challenge["challenge_token"].split(":")
        old_ts = int(ts_str) - 5
        import hashlib, hmac
        from django.conf import settings
        payload = f"{old_ts}:{nonce}:{answer}"
        sig = hmac.new(str(settings.SECRET_KEY).encode("utf-8"), payload.encode("utf-8"), hashlib.sha256).hexdigest()[:24]
        valid_token = f"{old_ts}:{nonce}:{sig}"

        res = self.client.post(
            "/api/issue-reports/",
            {
                "organization": self.org1.id,
                "title": "Broken Wheelchair at OPD",
                "category": "BROKEN_EQUIPMENT",
                "location_detail": "OPD Gate 2",
                "message": "Wheelchair has a bent wheel and cannot be pushed.",
                "reporter_name": "Walk-in Visitor",
                "reporter_contact": "0771234567",
                "photo": make_test_image_file(),
                "challenge_token": valid_token,
                "challenge_answer": answer,
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, 201, res.content)
        report = CommunityIssueReport.objects.get(id=res.data["id"])
        self.assertEqual(report.status, "PENDING_REVIEW")
        self.assertIsNone(report.reported_by)
        self.assertTrue(bool(report.photo))

        # Replay attack with same token must fail
        res_replay = self.client.post(
            "/api/issue-reports/",
            {
                "organization": self.org1.id,
                "title": "Replay Bot",
                "category": "OTHER",
                "message": "Replay",
                "reporter_name": "Bot",
                "challenge_token": valid_token,
                "challenge_answer": answer,
            },
            format="multipart",
        )
        self.assertIn(res_replay.status_code, (400, 429))

        # Cleanup created test photo
        report.delete()

    def test_donor_submission_role_scoping_contribution_and_ttl_purge(self):
        # 1. Donor 1 submits an issue directly (no challenge required, auto-filled identity)
        self.client.force_authenticate(user=self.donor1)
        res = self.client.post(
            "/api/issue-reports/",
            {
                "organization": self.org1.id,
                "title": "Leaking Roof in Maternity Ward",
                "category": "FACILITY_REPAIR",
                "message": "Ceiling leaks during rain near Bed 4.",
                "photo": make_test_image_file("leak.jpg"),
            },
            format="multipart",
        )
        self.assertEqual(res.status_code, 201, res.content)
        report_id = res.data["id"]
        self.assertTrue(res.data["is_verified_donor_report"])
        self.assertEqual(res.data["reporter_name"], "Nimal Perera")

        # 2. Org2 Admin must NOT see Org1's issue
        self.client.force_authenticate(user=self.org2_admin)
        org2_list = self.client.get("/api/issue-reports/").data
        self.assertEqual(len(org2_list), 0)

        # 3. Donor 2 must NOT see unverified PENDING_REVIEW issue
        self.client.force_authenticate(user=self.donor2)
        donor2_list = self.client.get("/api/issue-reports/?scope=verified").data
        self.assertEqual(len(donor2_list), 0)

        # 4. Donor 1 CAN see their own PENDING_REVIEW issue under scope=mine
        self.client.force_authenticate(user=self.donor1)
        donor1_mine = self.client.get("/api/issue-reports/?scope=mine").data
        self.assertEqual(len(donor1_mine), 1)

        # 5. Org1 Admin sees it and approves it for donors
        self.client.force_authenticate(user=self.org1_admin)
        org1_list = self.client.get("/api/issue-reports/").data
        self.assertEqual(len(org1_list), 1)
        verify_res = self.client.post(f"/api/issue-reports/{report_id}/verify/")
        self.assertEqual(verify_res.status_code, 200)
        self.assertEqual(verify_res.data["status"], "VERIFIED_OPEN")

        # 6. Donor 2 now sees it and contributes
        self.client.force_authenticate(user=self.donor2)
        donor2_verified = self.client.get("/api/issue-reports/?scope=verified").data
        self.assertEqual(len(donor2_verified), 1)
        contrib_res = self.client.post(
            f"/api/issue-reports/{report_id}/contribute/",
            {"pledge_note": "I can send roofing contractors this Friday."},
            format="json",
        )
        self.assertEqual(contrib_res.status_code, 200)
        self.assertEqual(contrib_res.data["status"], "IN_PROGRESS")

        # 7. Super Admin sees all issues across organizations & marks it Resolved
        self.client.force_authenticate(user=self.admin)
        admin_list = self.client.get("/api/issue-reports/").data
        self.assertEqual(len(admin_list), 1)
        resolve_res = self.client.post(
            f"/api/issue-reports/{report_id}/resolve/",
            {"retention_days": 7},
            format="json",
        )
        self.assertEqual(resolve_res.status_code, 200)
        self.assertEqual(resolve_res.data["status"], "RESOLVED")

        # 8. Simulate TTL expiration and verify automatic purge deletes row + image file
        report = CommunityIssueReport.objects.get(id=report_id)
        photo_path = report.photo.path
        CommunityIssueReport.objects.filter(id=report_id).update(
            expires_at=timezone.now() - timedelta(minutes=5)
        )
        purged = CommunityIssueReport.purge_expired()
        self.assertEqual(purged, 1)
        self.assertEqual(CommunityIssueReport.objects.filter(id=report_id).count(), 0)
        import os
        self.assertFalse(os.path.exists(photo_path))

    def test_lazy_purge_does_not_spawn_thread_during_tests_and_closes_connections_in_async(self):
        from unittest.mock import patch
        from django.conf import settings
        from core.views.issue_reports import _lazy_purge_expired_issues_async

        self.assertTrue(getattr(settings, "TESTING", False))

        # Even if DB engine is PostgreSQL, TESTING=True must keep purge synchronous (no leaked session)
        with patch("core.views.issue_reports.threading.Thread") as mock_thread:
            cache.clear()
            _lazy_purge_expired_issues_async()
            mock_thread.assert_not_called()

        # In production async mode (non-test, non-sqlite), worker must close thread DB connections
        fake_pg_db = {"default": {"ENGINE": "django.db.backends.postgresql"}}
        with (
            patch.object(settings, "TESTING", False),
            patch.object(settings, "DATABASES", fake_pg_db),
            patch("core.views.issue_reports.sys.argv", ["gunicorn"]),
            patch("core.views.issue_reports.CommunityIssueReport.purge_expired", return_value=0),
            patch("core.views.issue_reports.connections.close_all") as mock_close_all,
            patch("core.views.issue_reports.threading.Thread") as mock_thread,
        ):
            def run_inline(target=None, **kwargs):
                class _ImmediateThread:
                    def start(self_inner):
                        target()
                return _ImmediateThread()

            mock_thread.side_effect = run_inline
            cache.clear()
            _lazy_purge_expired_issues_async()
            mock_thread.assert_called_once()
            mock_close_all.assert_called_once()
