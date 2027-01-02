"""
Tests for reading documents with Google's Gemini. Google itself is never contacted.
"""
import io
import json
import urllib.error
from unittest.mock import patch

from django.core.files.base import ContentFile
from django.test import override_settings

from core.models import DocumentUpload
from core.test_security import SecurityTestBase

ITEMS = {"sections": [{"name": "Pharmacy", "items": [{"name": "Saline", "quantity_required": 5}]}]}


def gemini_answer(text, reason="STOP"):
    return {"candidates": [{"content": {"parts": [
        {"text": "thinking aloud", "thought": True}, {"text": text},
    ]}, "finishReason": reason}]}


@override_settings(GEMINI_API_KEY="test-key", GEMINI_MODEL="test-model")
class GeminiTests(SecurityTestBase):
    def process(self, answer=None, error=None, pdf_text="Saline bottles 5 units needed in the pharmacy. " * 3):
        self.document = DocumentUpload.objects.create(
            organization=self.org_a, uploaded_by=self.admin_a, file=ContentFile(b"%PDF-1.4", name="needs.pdf"),
        )
        self.addCleanup(self.document.file.delete, save=False)
        self.login_as(self.admin_a)
        reply = io.BytesIO(json.dumps(answer).encode())
        with patch("core.ai_service.AIDocumentProcessor.extract_text_from_pdf", return_value=pdf_text), \
                patch("core.ai_service.urllib.request.urlopen", side_effect=error, return_value=reply) as self.urlopen:
            response = self.client.post(f"/api/documents/{self.document.id}/process_with_ai/")
        self.document.refresh_from_db()
        return response

    def assert_failed(self, response, words):
        self.assertEqual(response.status_code, 400)
        self.assertIn(words, response.data["error"])
        self.assertEqual(self.document.status, "FAILED")

    def test_items_are_read_and_the_key_stays_out_of_the_address(self):
        response = self.process(gemini_answer(json.dumps(ITEMS)))
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.document.status, "PROCESSED")
        self.assertEqual(self.document.ai_extracted_json["data"], ITEMS)
        request = self.urlopen.call_args.args[0]
        self.assertTrue(request.full_url.endswith("/models/test-model:generateContent"))
        self.assertNotIn("test-key", request.full_url)
        self.assertEqual(request.get_header("X-goog-api-key"), "test-key")
        self.assertIn("Saline bottles", json.loads(request.data)["contents"][0]["parts"][0]["text"])

    @override_settings(GEMINI_API_KEY="")
    def test_missing_key(self):
        self.assert_failed(self.process({}), "key is missing")
        self.urlopen.assert_not_called()

    def test_google_errors_are_explained_without_details(self):
        for code, words in ((429, "usage limit"), (503, "busy"), (404, "refused"), (400, "refused")):
            error = urllib.error.HTTPError("https://x", code, "no", {}, io.BytesIO(b"secret details"))
            with self.assertLogs("core.ai_service", "ERROR"):
                response = self.process(error=error)
            self.assert_failed(response, words)
            self.assertNotIn("secret", str(response.data))

    def test_no_answer_in_time(self):
        with self.assertLogs("core.ai_service", "ERROR"):
            self.assert_failed(self.process(error=TimeoutError("slow")), "did not answer")

    def test_unusable_answers(self):
        with self.assertLogs("core.ai_service", "ERROR"):
            self.assert_failed(self.process({"promptFeedback": {"blockReason": "SAFETY"}}), "could not read")
            self.assert_failed(self.process(gemini_answer("not json")), "could not be understood")
        self.assert_failed(self.process(gemini_answer('{"sections": [', "MAX_TOKENS")), "too long")

    def test_scanned_pdf(self):
        self.assert_failed(self.process({}, pdf_text="  "), "almost no readable text")
        self.urlopen.assert_not_called()
