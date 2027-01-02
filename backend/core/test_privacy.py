"""
Privacy tests: who may see donor details, uploaded files and issue reports.
"""
import tempfile

from django.core import mail
from django.core.files.base import ContentFile
from django.core.files.storage import default_storage
from django.core.files.uploadedfile import SimpleUploadedFile
from django.test import override_settings

from core.models import (
    CommunityIssueReport,
    DocumentUpload,
    Donation,
    NewsBroadcast,
)
from core.test_security import PASSWORD, SecurityTestBase

MEDIA = tempfile.TemporaryDirectory()
PDF = b"%PDF-1.4\n" + b"x" * 2000
ATTACK = '<img src=x onerror="alert(1)">'


class DonorPrivacyTests(SecurityTestBase):
    def test_only_system_admin_can_list_donors(self):
        for user, expected in (
            (self.admin_a, 403),
            (self.donor, 403),
            (self.system_admin, 200),
        ):
            self.login_as(user)
            self.assertEqual(
                self.client.get("/api/donors/").status_code, expected, user.username
            )

    def test_public_pages_never_show_a_full_donor_name(self):
        for status in ("PENDING", "CANCELLED", "CONFIRMED", "FULFILLED"):
            Donation.objects.create(
                need_item=self.need_a,
                quantity=1,
                status=status,
                donor_type="private",
                donor_name="Nimal Perera",
            )
        for url in ("/api/donations/public_impact/", "/api/donations/public_recent/"):
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200)
            self.assertNotContains(response, "Perera")
            self.assertContains(response, "Nimal")
            self.assertEqual(
                {d["status"] for d in response.json()}, {"CONFIRMED", "FULFILLED"}
            )

    def test_admin_usernames_are_not_public(self):
        self.section_a.created_by = self.admin_a
        self.section_a.save()
        NewsBroadcast.objects.create(
            title="News", content="Text", audience="ALL", created_by=self.system_admin
        )
        urls = (
            "/api/organizations/?all=true",
            f"/api/organizations/{self.org_a.id}/",
            "/api/sections/",
            "/api/needs/?all=true",
            "/api/search/?q=hospital",
            "/api/broadcasts/",
            "/api/theme/",
        )
        for user in (None, self.donor):
            self.login_as(user)
            for url in urls:
                text = self.client.get(url).content.decode()
                self.assertNotIn("admin_a", text, url)
                self.assertNotIn("sysadmin", text, url)

        self.login_as(self.admin_a)
        own = self.client.get(f"/api/organizations/{self.org_a.id}/").data
        self.assertEqual(own["admins"], ["admin_a"])
        self.assertEqual(own["sections"][0]["created_by_username"], "admin_a")
        self.assertEqual(own["sections"][0]["created_by_role"], "ORG_ADMIN")

    def test_rejection_reason_needs_the_right_password(self):
        self.make_user(
            "refused",
            "ORG_ADMIN",
            approval_status="REJECTED",
            rejection_reason="private reason",
        )

        def login(password):
            return self.client.post(
                "/api/auth/login/",
                {"username": "refused", "password": password},
                format="json",
            )

        wrong = login("wrong-password")
        self.assertEqual(wrong.status_code, 401)
        self.assertNotContains(wrong, "private reason", status_code=401)
        right = login(PASSWORD)
        self.assertEqual(right.status_code, 403)
        self.assertEqual(right.data["rejection_reason"], "private reason")


@override_settings(MEDIA_ROOT=MEDIA.name)
class UploadedFileTests(SecurityTestBase):
    def setUp(self):
        super().setUp()
        self.admin_b = self.make_user("admin_b", "ORG_ADMIN", organization=self.org_b)
        self.other_donor = self.make_user("other_donor", "DONOR")
        self.document = DocumentUpload.objects.create(
            uploaded_by=self.admin_a,
            organization=self.org_a,
            file=ContentFile(PDF, name="needs.pdf"),
        )
        self.donation = Donation.objects.create(
            donor=self.donor,
            need_item=self.need_a,
            quantity=5,
            donation_letter_file=ContentFile(PDF, name="letter.pdf"),
        )

    def assert_access(self, url, allowed, refused):
        for user in allowed:
            self.login_as(user)
            response = self.client.get(url)
            self.assertEqual(response.status_code, 200, user.username)
            self.assertEqual(b"".join(response.streaming_content), PDF)
            self.assertIn("attachment", response["Content-Disposition"])
            self.assertIn("no-store", response["Cache-Control"])
        for user in refused:
            self.login_as(user)
            self.assertIn(self.client.get(url).status_code, (401, 403, 404))

    def test_private_files_have_no_public_address(self):
        for user in (None, self.donor, self.system_admin):
            self.login_as(user)
            for field in (self.document.file, self.donation.donation_letter_file):
                for path in (field.name, f"broadcast_images/../{field.name}"):
                    response = self.client.get(f"/media/{path}")
                    self.assertEqual(response.status_code, 404, path)

    def test_who_can_download_a_document(self):
        self.login_as(self.admin_a)
        url = self.client.get(f"/api/documents/{self.document.id}/").data["file"]
        self.assertNotIn("/media/", url)
        self.assert_access(
            url,
            allowed=(self.admin_a, self.system_admin),
            refused=(None, self.donor, self.admin_b),
        )

    def test_who_can_download_a_donation_letter(self):
        self.login_as(self.donor)
        url = self.client.get(f"/api/donations/{self.donation.id}/").data[
            "donation_letter_file"
        ]
        self.assertNotIn("/media/", url)
        self.assert_access(
            url,
            allowed=(self.donor, self.admin_a, self.system_admin),
            refused=(None, self.other_donor, self.admin_b),
        )

    def test_missing_file_is_a_404(self):
        default_storage.delete(self.document.file.name)
        self.login_as(self.admin_a)
        response = self.client.get(f"/api/documents/{self.document.id}/file/")
        self.assertEqual(response.status_code, 404)

    def test_letter_must_be_a_real_pdf_or_image(self):
        self.login_as(self.donor)
        url = f"/api/donations/{self.donation.id}/"

        def upload(name, content):
            return self.client.patch(
                url,
                {"donation_letter_file": SimpleUploadedFile(name, content)},
                format="multipart",
            ).status_code

        html = b"<script>alert(1)</script>" + b" " * 2000
        self.assertEqual(upload("letter.html", html), 400)
        self.assertEqual(upload("letter.pdf", html), 400)
        self.assertEqual(upload("letter.pdf", PDF), 200)
        self.assertEqual(upload("letter.png", b"\x89PNG\r\n\x1a\n" + b"0" * 50), 200)

    def test_document_must_be_a_real_pdf(self):
        self.login_as(self.admin_a)

        def upload(content):
            return self.client.post(
                "/api/documents/",
                {
                    "organization": self.org_a.id,
                    "file": SimpleUploadedFile("needs.pdf", content),
                },
                format="multipart",
            ).status_code

        self.assertEqual(upload(b"<script>alert(1)</script>" + b" " * 2000), 400)
        self.assertEqual(upload(PDF), 201)

    def test_public_images_still_work_but_pages_do_not(self):
        image = default_storage.save("broadcast_images/a.png", ContentFile(b"png"))
        page = default_storage.save("broadcast_images/a.html", ContentFile(b"<p>"))
        photo = default_storage.save("issue_reports/b.webp", ContentFile(b"webp"))
        for name in (image, photo):
            response = self.client.get(f"/media/{name}")
            self.assertEqual(response.status_code, 200, name)
            self.assertIn("sandbox", response["Content-Security-Policy"])
        self.assertEqual(self.client.get(f"/media/{page}").status_code, 404)


class IssueReportPrivacyTests(SecurityTestBase):
    def setUp(self):
        super().setUp()
        self.reporter = self.make_user("reporter", "DONOR", first_name="Nimal")
        self.helper = self.make_user(
            "helper", "DONOR", first_name="Kamal", last_name="Silva"
        )
        self.report = CommunityIssueReport.objects.create(
            organization=self.org_a,
            title="Broken bed",
            message="Ward 3",
            status="IN_PROGRESS",
            reported_by=self.reporter,
            reporter_name="Nimal Perera",
            reporter_contact="0779998887",
            reporter_email="nimal@example.test",
            reviewed_by=self.admin_a,
            review_notes="internal note",
            pledged_by=self.helper,
            pledge_note="Call me on 0712223334",
        )
        self.url = f"/api/issue-reports/{self.report.id}/"

    def see(self, user):
        self.login_as(user)
        response = self.client.get(self.url)
        self.assertEqual(response.status_code, 200)
        return response.content.decode()

    def test_other_donors_do_not_see_personal_details(self):
        text = self.see(self.donor)
        for private in (
            "Perera",
            "0779998887",
            "nimal@example.test",
            "Silva",
            "0712223334",
            "helper",
            "admin_a",
            "internal note",
        ):
            self.assertNotIn(private, text)
        self.assertIsNone(self.client.get(self.url).data["reported_by_username"])
        self.assertIn("Broken bed", text)
        self.assertIn("Nimal", text)

    def test_people_involved_see_what_they_need(self):
        for manager in (self.admin_a, self.system_admin):
            text = self.see(manager)
            for detail in ("Nimal Perera", "0779998887", "Kamal Silva", "0712223334"):
                self.assertIn(detail, text)
        self.assertIn("0779998887", self.see(self.reporter))
        self.assertNotIn("0712223334", self.see(self.reporter))
        self.assertIn("0712223334", self.see(self.helper))
        self.assertNotIn("0779998887", self.see(self.helper))

    def test_donor_cannot_search_by_reporter_name(self):
        self.login_as(self.donor)
        self.assertEqual(
            len(self.client.get("/api/issue-reports/?search=Perera").data), 0
        )
        self.assertEqual(
            len(self.client.get("/api/issue-reports/?search=Broken").data), 1
        )
        self.login_as(self.admin_a)
        self.assertEqual(
            len(self.client.get("/api/issue-reports/?search=Perera").data), 1
        )

    def test_nobody_can_rewrite_a_report(self):
        for user in (self.donor, self.reporter, self.admin_a):
            self.login_as(user)
            for method in (self.client.patch, self.client.put):
                response = method(self.url, {"title": "HACKED"}, format="json")
                self.assertEqual(response.status_code, 405)
        self.report.refresh_from_db()
        self.assertEqual(self.report.title, "Broken bed")

    def test_donor_cannot_replace_another_donors_pledge(self):
        self.login_as(self.donor)
        response = self.client.post(
            self.url + "contribute/", {"pledge_note": "Mine now"}, format="json"
        )
        self.assertEqual(response.status_code, 400)
        self.report.refresh_from_db()
        self.assertEqual(self.report.pledged_by, self.helper)

        self.login_as(self.helper)
        response = self.client.post(
            self.url + "contribute/", {"pledge_note": "On Friday"}, format="json"
        )
        self.assertEqual(response.status_code, 200)


class AmountTextTests(SecurityTestBase):
    """People read "2 boxes", not the code "2 BOX(s)"."""

    def test_amounts_in_words(self):
        for unit, one, many in (("UNIT", "1 unit", "2 units"), ("BOX", "1 box", "2 boxes"),
                                ("KG", "1 kilogram", "2 kilograms"), ("LITER", "1 liter", "2 liters")):
            self.need_a.unit = unit
            self.assertEqual((self.need_a.amount(1), self.need_a.amount(2)), (one, many))

    def test_notification_and_email_use_words(self):
        self.need_a.unit = "BOX"
        self.need_a.save()
        donation = Donation.objects.create(
            need_item=self.need_a, donor=self.donor, quantity=2, donor_type="private", donor_email="d@example.test"
        )
        self.login_as(self.admin_a)
        response = self.client.post(f"/api/donations/{donation.id}/confirm/")
        self.assertEqual(response.status_code, 200)
        email = mail.outbox[-1]
        for text in (email.body, email.alternatives[0][0], self.donor.notifications.latest("id").message):
            self.assertIn("2 boxes", text)
            self.assertNotIn("BOX", text)


class EmailEscapingTests(SecurityTestBase):
    """Names typed by users must appear as text in HTML emails."""

    def sent_html(self):
        return mail.outbox[-1].alternatives[0][0]

    def assert_escaped(self, html):
        self.assertNotIn("<img", html)
        self.assertIn("&lt;img", html)

    def test_donation_emails(self):
        self.org_a.name = self.need_a.name = self.section_a.name = ATTACK
        for item in (self.org_a, self.section_a, self.need_a):
            item.save()
        for action in ("confirm", "receive", "cancel"):
            donation = Donation.objects.create(
                need_item=self.need_a,
                quantity=2,
                status="CONFIRMED" if action == "receive" else "PENDING",
                donor_type="private",
                donor_name=ATTACK,
                donor_email="d@example.test",
            )
            self.login_as(self.admin_a)
            mail.outbox = []
            response = self.client.post(
                f"/api/donations/{donation.id}/{action}/",
                {"cancellation_reason": ATTACK, "reason": ATTACK},
                format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assert_escaped(self.sent_html())

    def test_approval_and_rejection_emails(self):
        for action in ("approve", "reject"):
            applicant = self.make_user(
                f"new_{action}",
                "ORG_ADMIN",
                approval_status="PENDING",
                first_name=ATTACK,
                requested_organization_name=ATTACK,
            )
            self.login_as(self.system_admin)
            mail.outbox = []
            response = self.client.post(
                f"/api/admin/approvals/{applicant.id}/{action}/",
                {"rejection_reason": ATTACK, "reason": ATTACK},
                format="json",
            )
            self.assertEqual(response.status_code, 200, response.data)
            self.assert_escaped(self.sent_html())
