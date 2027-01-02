"""
Security regression tests.

Each class covers one hole that was confirmed in the security review.
If one of these fails, do not deploy.
"""
import os
from datetime import date, timedelta
from io import StringIO
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.core.management import call_command
from rest_framework.test import APITestCase
from rest_framework_simplejwt.tokens import RefreshToken

from core.models import DocumentUpload, Donation, NeedItem, Organization, Section

User = get_user_model()

PASSWORD = "Scratch-pass-91"


class SecurityTestBase(APITestCase):
    def setUp(self):
        self.org_a = self.make_org("Hospital A", "REG-A")
        self.org_b = self.make_org("Hospital B", "REG-B")
        self.section_a = Section.objects.create(organization=self.org_a, name="OPD")
        self.section_b = Section.objects.create(organization=self.org_b, name="ICU")
        self.need_a = self.make_need(self.section_a, "Gloves")
        self.need_b = self.make_need(self.section_b, "Masks")

        self.system_admin = self.make_user("sysadmin", "ADMIN")
        self.admin_a = self.make_user("admin_a", "ORG_ADMIN", organization=self.org_a)
        self.donor = self.make_user("donor", "DONOR")

    @staticmethod
    def make_org(name, reg):
        # Coordinates are given so saving never calls the geocoding service.
        return Organization.objects.create(
            name=name,
            registration_number=reg,
            address="1 Test Road",
            district="Colombo",
            latitude=6.9,
            longitude=79.8,
        )

    @staticmethod
    def make_need(section, name):
        return NeedItem.objects.create(
            section=section, name=name, priority="CRITICAL", quantity_required=100
        )

    @staticmethod
    def make_user(username, role, **extra):
        return User.objects.create_user(
            username=username,
            email=f"{username}@example.test",
            password=PASSWORD,
            role=role,
            **extra,
        )

    def login_as(self, user):
        self.client.force_authenticate(user=user)


class ApprovalBypassTests(SecurityTestBase):
    """A stranger must not be able to take over a hospital."""

    def setUp(self):
        super().setUp()
        self.applicant = self.make_user(
            "applicant",
            "ORG_ADMIN",
            approval_status="PENDING",
            requested_organization=self.org_b,
        )

    def use_real_token(self, user):
        token = RefreshToken.for_user(user).access_token
        self.client.credentials(HTTP_AUTHORIZATION=f"Bearer {token}")

    def test_login_without_approval_check_is_gone(self):
        response = self.client.post(
            "/api/auth/login-jwt/",
            {"username": "applicant", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 404)

    def test_pending_admin_cannot_login(self):
        response = self.client.post(
            "/api/auth/login/",
            {"username": "applicant", "password": PASSWORD},
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_approved_users_can_still_login(self):
        for user in (self.system_admin, self.admin_a, self.donor):
            response = self.client.post(
                "/api/auth/login/",
                {"username": user.username, "password": PASSWORD},
                format="json",
            )
            self.assertEqual(response.status_code, 200, user.username)

    def test_token_of_unapproved_admin_is_refused_everywhere(self):
        for approval_status in ("PENDING", "REJECTED"):
            self.applicant.approval_status = approval_status
            self.applicant.save()
            self.use_real_token(self.applicant)
            self.assertEqual(self.client.get("/api/auth/me/").status_code, 401)
            self.assertEqual(self.client.get("/api/donors/").status_code, 401)
            self.assertEqual(self.client.get("/api/issue-reports/").status_code, 401)

    def test_token_of_approved_admin_works(self):
        self.use_real_token(self.admin_a)
        self.assertEqual(self.client.get("/api/auth/me/").status_code, 200)

    def test_unapproved_admin_cannot_create_organization(self):
        self.login_as(self.applicant)
        response = self.client.post(
            "/api/organizations/",
            {
                "name": "Fake Hospital",
                "registration_number": "FAKE",
                "address": "x",
                "district": "Colombo",
                "latitude": 6.9,
                "longitude": 79.8,
            },
            format="json",
        )
        self.assertEqual(response.status_code, 403)

    def test_only_system_admin_can_use_approvals(self):
        url = f"/api/admin/approvals/{self.applicant.id}/approve/"
        for user in (self.applicant, self.admin_a, self.donor):
            self.login_as(user)
            self.assertEqual(self.client.post(url).status_code, 403, user.username)
            self.assertEqual(self.client.get("/api/admin/approvals/").status_code, 403)
        self.applicant.refresh_from_db()
        self.assertEqual(self.applicant.approval_status, "PENDING")

        self.login_as(self.system_admin)
        self.assertEqual(self.client.get("/api/admin/approvals/").status_code, 200)
        self.assertEqual(self.client.post(url).status_code, 200)
        self.applicant.refresh_from_db()
        self.assertEqual(self.applicant.approval_status, "APPROVED")
        self.assertEqual(self.applicant.organization, self.org_b)


class OrganizationOwnershipTests(SecurityTestBase):
    """An organization admin may only change their own organization."""

    def test_cannot_edit_or_delete_another_organization(self):
        self.login_as(self.admin_a)
        for url in (
            f"/api/organizations/{self.org_b.id}/?all=true",
            f"/api/needs/{self.need_b.id}/?all=true",
            f"/api/sections/{self.section_b.id}/?all=true",
        ):
            self.assertIn(
                self.client.patch(url, {"name": "HACKED"}, format="json").status_code,
                (403, 404),
                url,
            )
            self.assertIn(self.client.delete(url).status_code, (403, 404), url)
        self.org_b.refresh_from_db()
        self.need_b.refresh_from_db()
        self.assertEqual(self.org_b.name, "Hospital B")
        self.assertEqual(self.need_b.name, "Masks")

    def test_cannot_create_inside_another_organization(self):
        self.login_as(self.admin_a)
        section = self.client.post(
            "/api/sections/",
            {"organization": self.org_b.id, "name": "Planted"},
            format="json",
        )
        need = self.client.post(
            "/api/needs/",
            {
                "section": self.section_b.id,
                "name": "Planted",
                "priority": "CRITICAL",
                "quantity_required": 5,
            },
            format="json",
        )
        self.assertEqual(section.status_code, 403)
        self.assertEqual(need.status_code, 403)

    def test_cannot_move_own_records_into_another_organization(self):
        self.login_as(self.admin_a)
        section = self.client.patch(
            f"/api/sections/{self.section_a.id}/",
            {"organization": self.org_b.id},
            format="json",
        )
        need = self.client.patch(
            f"/api/needs/{self.need_a.id}/",
            {"section": self.section_b.id},
            format="json",
        )
        self.assertEqual(section.status_code, 403)
        self.assertEqual(need.status_code, 403)

    def test_cannot_act_on_another_organizations_document(self):
        document = DocumentUpload.objects.create(
            uploaded_by=self.system_admin,
            organization=self.org_b,
            file="needs_pdfs/test.pdf",
            status="PROCESSED",
            ai_extracted_json={"sections": []},
        )
        self.login_as(self.admin_a)
        base = f"/api/documents/{document.id}/"
        self.assertEqual(self.client.get(base).status_code, 404)
        self.assertEqual(self.client.get("/api/documents/").data["results"], [])
        self.assertEqual(self.client.post(base + "process_with_ai/").status_code, 404)
        self.assertEqual(
            self.client.post(base + "approve_and_create_needs/").status_code, 404
        )
        self.assertEqual(self.client.delete(base).status_code, 404)

        self.login_as(self.donor)
        self.assertEqual(self.client.get("/api/documents/").status_code, 403)
        self.login_as(self.system_admin)
        self.assertEqual(len(self.client.get("/api/documents/").data["results"]), 1)

    def test_own_organization_still_works(self):
        self.login_as(self.admin_a)
        org = self.client.patch(
            f"/api/organizations/{self.org_a.id}/",
            {"description": "Updated"},
            format="json",
        )
        section = self.client.post(
            "/api/sections/",
            {"organization": self.org_a.id, "name": "New ward"},
            format="json",
        )
        need = self.client.post(
            "/api/needs/",
            {
                "section": self.section_a.id,
                "name": "Beds",
                "priority": "ESSENTIAL",
                "quantity_required": 5,
            },
            format="json",
        )
        self.assertEqual(org.status_code, 200)
        self.assertEqual(section.status_code, 201)
        self.assertEqual(need.status_code, 201)
        self.assertEqual(
            self.client.patch(
                f"/api/needs/{need.data['id']}/",
                {"quantity_required": 8},
                format="json",
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.delete(f"/api/needs/{need.data['id']}/").status_code, 204
        )
        self.assertEqual(
            self.client.delete(f"/api/sections/{section.data['id']}/").status_code, 204
        )

    def test_new_org_admin_can_create_and_then_manage_their_organization(self):
        newcomer = self.make_user("newcomer", "ORG_ADMIN")
        self.login_as(newcomer)
        created = self.client.post(
            "/api/organizations/",
            {
                "name": "Hospital C",
                "registration_number": "REG-C",
                "address": "x",
                "district": "Colombo",
                "latitude": 6.9,
                "longitude": 79.8,
            },
            format="json",
        )
        self.assertEqual(created.status_code, 201, created.data)
        newcomer.refresh_from_db()
        self.login_as(newcomer)
        section = self.client.post(
            "/api/sections/",
            {"organization": created.data["id"], "name": "OPD"},
            format="json",
        )
        self.assertEqual(section.status_code, 201)

    def test_system_admin_can_manage_every_organization(self):
        self.login_as(self.system_admin)
        self.assertEqual(
            self.client.patch(
                f"/api/organizations/{self.org_b.id}/",
                {"description": "By admin"},
                format="json",
            ).status_code,
            200,
        )
        self.assertEqual(
            self.client.post(
                "/api/sections/",
                {"organization": self.org_b.id, "name": "By admin"},
                format="json",
            ).status_code,
            201,
        )
        self.assertEqual(
            self.client.delete(f"/api/organizations/{self.org_b.id}/").status_code, 204
        )

    def test_public_can_still_read(self):
        for url in ("/api/organizations/", "/api/sections/", "/api/needs/?all=true"):
            self.assertEqual(self.client.get(url).status_code, 200, url)


class DonationIntegrityTests(SecurityTestBase):
    """Donors must not control the status of their donation."""

    def payload(self, **extra):
        return {
            "need_item": self.need_a.id,
            "quantity": 10,
            "estimated_delivery_date": str(date.today() + timedelta(days=7)),
            "donor_type": "private",
            "donor_name": "Test Donor",
            "donor_email": "donor@example.test",
            "donor_phone": "+94771234567",
            "donor_address": "1 Test Road",
            **extra,
        }

    def create(self, **extra):
        self.login_as(self.donor)
        return self.client.post("/api/donations/", self.payload(**extra), format="json")

    def test_donor_cannot_set_protected_fields(self):
        response = self.create(
            status="FULFILLED", donor=self.system_admin.id, cancellation_reason="x"
        )
        self.assertEqual(response.status_code, 201, response.data)
        donation = Donation.objects.get(pk=response.data["id"])
        self.assertEqual(donation.status, "PENDING")
        self.assertEqual(donation.donor, self.donor)
        self.assertFalse(donation.cancellation_reason)

        url = f"/api/donations/{donation.id}/"
        self.client.patch(url, {"status": "FULFILLED"}, format="json")
        donation.refresh_from_db()
        self.need_a.refresh_from_db()
        self.assertEqual(donation.status, "PENDING")
        self.assertEqual(self.need_a.quantity_received, 0)

    def test_quantity_must_be_at_least_one(self):
        for quantity in (-50, 0):
            self.assertEqual(self.create(quantity=quantity).status_code, 400, quantity)
        donation_id = self.create().data["id"]
        response = self.client.patch(
            f"/api/donations/{donation_id}/", {"quantity": -50}, format="json"
        )
        self.assertEqual(response.status_code, 400)

    def test_donor_cannot_move_pledge_to_another_need(self):
        donation_id = self.create().data["id"]
        self.client.patch(
            f"/api/donations/{donation_id}/",
            {"need_item": self.need_b.id},
            format="json",
        )
        self.assertEqual(
            Donation.objects.get(pk=donation_id).need_item, self.need_a
        )

    def test_donor_can_still_edit_a_pending_pledge(self):
        donation_id = self.create().data["id"]
        response = self.client.patch(
            f"/api/donations/{donation_id}/",
            {"quantity": 25, "message": "More", "donor_phone": "+94777654321"},
            format="json",
        )
        self.assertEqual(response.status_code, 200, response.data)
        donation = Donation.objects.get(pk=donation_id)
        self.assertEqual(donation.quantity, 25)
        self.assertEqual(donation.message, "More")

    def test_confirm_and_receive_still_work(self):
        donation_id = self.create().data["id"]
        self.login_as(self.admin_a)
        base = f"/api/donations/{donation_id}/"
        bad = self.client.post(
            base + "confirm/", {"confirmed_quantity": "abc"}, format="json"
        )
        self.assertEqual(bad.status_code, 400)
        self.assertEqual(self.client.post(base + "confirm/").status_code, 200)
        self.assertEqual(self.client.post(base + "receive/").status_code, 200)
        self.need_a.refresh_from_db()
        self.assertEqual(self.need_a.quantity_received, 10)

    def test_a_failed_notification_is_logged_and_does_not_stop_the_pledge(self):
        donation_id = self.create().data["id"]
        self.login_as(self.admin_a)
        with (
            patch("core.models.Notification.objects.create", side_effect=ValueError("no notification")),
            self.assertLogs("core.views", "ERROR") as logs,
        ):
            response = self.client.post(f"/api/donations/{donation_id}/confirm/")
        self.assertEqual(response.status_code, 200)
        self.assertEqual(Donation.objects.get(pk=donation_id).status, "CONFIRMED")
        self.assertIn(f"donation {donation_id}", logs.output[0])


class DefaultAdminCommandTests(APITestCase):
    """The first admin's password comes from the environment, never from the code."""

    def run_command(self, **env):
        out = StringIO()
        env = {"DEFAULT_ADMIN_PASSWORD": "", **env}
        with patch.dict(os.environ, env):
            call_command("create_default_admin", stdout=out, stderr=out)
        return out.getvalue()

    def test_no_password_means_no_account(self):
        output = self.run_command()
        self.assertFalse(User.objects.filter(role="ADMIN").exists())
        self.assertIn("DEFAULT_ADMIN_PASSWORD", output)

    def test_account_uses_environment_password_and_never_prints_it(self):
        output = self.run_command(DEFAULT_ADMIN_PASSWORD="A-long-Secret-77")
        admin = User.objects.get(username="admin")
        self.assertEqual(admin.role, "ADMIN")
        self.assertTrue(admin.check_password("A-long-Secret-77"))
        self.assertNotIn("A-long-Secret-77", output)

    def test_weak_password_is_refused(self):
        self.run_command(DEFAULT_ADMIN_PASSWORD="1234567")
        self.assertFalse(User.objects.filter(username="admin").exists())

    def test_normal_user_named_admin_is_not_promoted(self):
        User.objects.create_user(
            username="admin", email="x@example.test", password=PASSWORD, role="DONOR"
        )
        self.run_command(DEFAULT_ADMIN_PASSWORD="A-long-Secret-77")
        self.assertEqual(User.objects.get(username="admin").role, "DONOR")

    def test_existing_admin_keeps_their_password(self):
        User.objects.create_superuser(
            username="admin",
            email="admin@example.test",
            password="Already-set-55",
            role="ADMIN",
        )
        self.run_command(DEFAULT_ADMIN_PASSWORD="A-long-Secret-77")
        admin = User.objects.get(username="admin")
        self.assertTrue(admin.check_password("Already-set-55"))
