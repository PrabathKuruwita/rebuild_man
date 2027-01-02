"""
Tests for search, password strength and the AI document approval flow.
"""
from unittest.mock import patch

from django.contrib.auth import get_user_model
from django.contrib.auth.tokens import default_token_generator
from django.utils.encoding import force_bytes
from django.utils.http import urlsafe_base64_encode

from core.models import DocumentUpload, NeedItem, Section
from core.test_security import SecurityTestBase

User = get_user_model()

COMMON_PASSWORDS = ("password", "password1", "qwertyuiop")
STRONG_PASSWORD = "Blue-kettle-47"


class SearchTests(SecurityTestBase):
    def search(self, **params):
        return self.client.get("/api/search/", params)

    def test_every_search_type_works(self):
        everything = self.search(q="hospital")
        self.assertEqual(everything.status_code, 200)
        self.assertEqual(len(everything.data["organizations"]), 2)

        organizations = self.search(q="Hospital A", type="organization")
        self.assertEqual(organizations.status_code, 200)
        self.assertEqual(
            [o["name"] for o in organizations.data["organizations"]], ["Hospital A"]
        )
        self.assertEqual(organizations.data["needs"], [])

        needs = self.search(q="gloves", type="need")
        self.assertEqual(needs.status_code, 200)
        self.assertEqual([n["name"] for n in needs.data["needs"]], ["Gloves"])

    def test_bad_paging_values_give_a_clear_error(self):
        for params in ({"limit": "abc"}, {"offset": "abc"}, {"offset": "-1"}, {"limit": "0"}):
            response = self.search(q="hospital", **params)
            self.assertEqual(response.status_code, 400, params)
            self.assertIn("error", response.data)

    def test_paging_returns_each_result_once(self):
        first = self.search(q="hospital", type="organization", limit=1)
        second = self.search(q="hospital", type="organization", limit=1, offset=1)
        names = [r.data["organizations"][0]["name"] for r in (first, second)]
        self.assertEqual(names, ["Hospital A", "Hospital B"])


class PasswordStrengthTests(SecurityTestBase):
    def register(self, username, password):
        return self.client.post(
            "/api/auth/register/",
            {
                "username": username,
                "email": f"{username}@example.test",
                "password": password,
                "password2": password,
                "phone_number": "+94771234567",
                "first_name": "Test",
                "last_name": "Person",
            },
            format="json",
        )

    def test_registration(self):
        for password in COMMON_PASSWORDS:
            self.assertEqual(self.register("newbie", password).status_code, 400, password)
        response = self.register("newbie", STRONG_PASSWORD)
        self.assertEqual(response.status_code, 201, response.data)

    def test_password_reset(self):
        def reset(password):
            return self.client.post(
                "/api/auth/reset-password/",
                {
                    "uid": urlsafe_base64_encode(force_bytes(self.donor.pk)),
                    "token": default_token_generator.make_token(self.donor),
                    "new_password": password,
                },
                format="json",
            )

        for password in COMMON_PASSWORDS:
            self.assertEqual(reset(password).status_code, 400, password)
        self.assertEqual(reset(STRONG_PASSWORD).status_code, 200)

    def test_invited_admin(self):
        self.login_as(self.admin_a)

        def invite(password):
            return self.client.post(
                f"/api/organizations/{self.org_a.id}/invite_admin/",
                {
                    "username": "colleague",
                    "email": "colleague@example.test",
                    "password": password,
                },
                format="json",
            )

        for password in (*COMMON_PASSWORDS, "abc"):
            response = invite(password)
            self.assertEqual(response.status_code, 400, password)
            self.assertIn("detail", response.data)
        self.assertEqual(invite(STRONG_PASSWORD).status_code, 201)


class DocumentApprovalTests(SecurityTestBase):
    def make_document(self, items, status="PROCESSED"):
        return DocumentUpload.objects.create(
            uploaded_by=self.admin_a,
            organization=self.org_a,
            file="needs_pdfs/test.pdf",
            status=status,
            ai_extracted_json={
                "status": "success",
                "data": {"sections": [{"name": "Pharmacy", "items": items}]},
            },
        )

    def approve(self, document):
        self.login_as(self.admin_a)
        return self.client.post(f"/api/documents/{document.id}/approve_and_create_needs/")

    def test_approval_creates_the_items_once(self):
        document = self.make_document(
            [
                {
                    "name": "Saline",
                    "priority": "CRITICAL",
                    "quantity_required": 40,
                    "unit": "BOX",
                    "description": "500ml",
                }
            ]
        )
        response = self.approve(document)
        self.assertEqual(response.status_code, 201, response.data)
        self.assertEqual(response.data["items_created"], 1)
        need = NeedItem.objects.get(name="Saline")
        self.assertEqual(need.section.organization, self.org_a)
        self.assertEqual(need.section.created_by, self.admin_a)
        self.assertEqual((need.quantity_required, need.unit), (40, "BOX"))

        self.assertEqual(self.approve(document).status_code, 400)
        self.assertEqual(NeedItem.objects.filter(name="Saline").count(), 1)

    def test_bad_ai_values_are_cleaned(self):
        document = self.make_document(
            [
                {"name": "Masks", "priority": "urgent!", "quantity_required": "-5", "unit": "PALLET"},
                {"name": "Drips", "priority": "critical", "quantity_required": "1,200", "unit": "box"},
                {"name": "Rice", "quantity_required": None, "description": None},
                {"name": "  "},
                "not an item",
            ]
        )
        # The review screen must show the same values that approval creates.
        self.login_as(self.admin_a)
        shown = self.client.get(f"/api/documents/{document.id}/").data["review_sections"]
        self.assertEqual(
            [(i["name"], i["quantity_required"]) for i in shown[0]["items"]],
            [("Masks", 1), ("Drips", 1200), ("Rice", 1)],
        )
        response = self.approve(document)
        self.assertEqual(response.status_code, 201, response.data)
        made = {
            n.name: (n.priority, n.quantity_required, n.unit)
            for n in NeedItem.objects.filter(section__name="Pharmacy")
        }
        self.assertEqual(
            made,
            {
                "Masks": ("ESSENTIAL", 1, "UNIT"),
                "Drips": ("CRITICAL", 1200, "BOX"),
                "Rice": ("ESSENTIAL", 1, "UNIT"),
            },
        )

    def test_failure_part_way_creates_nothing(self):
        document = self.make_document([{"name": "Saline"}, {"name": "Drips"}])
        real_create = NeedItem.objects.create

        def fail_on_second(**values):
            if values["name"] == "Drips":
                raise ValueError("boom")
            return real_create(**values)

        with patch.object(NeedItem.objects, "create", side_effect=fail_on_second):
            self.assertEqual(self.approve(document).status_code, 500)
        self.assertFalse(NeedItem.objects.filter(name="Saline").exists())
        self.assertFalse(Section.objects.filter(name="Pharmacy").exists())
        document.refresh_from_db()
        self.assertEqual(document.status, "PROCESSED")

    def test_document_without_items_is_not_approved(self):
        document = self.make_document([])
        self.assertEqual(self.approve(document).status_code, 400)
        document.refresh_from_db()
        self.assertEqual(document.status, "PROCESSED")

    def test_approved_document_cannot_be_processed_again(self):
        document = self.make_document([{"name": "Saline"}], status="APPROVED")
        self.login_as(self.admin_a)
        response = self.client.post(f"/api/documents/{document.id}/process_with_ai/")
        self.assertEqual(response.status_code, 400)
        document.refresh_from_db()
        self.assertEqual(document.status, "APPROVED")
