from django.test import SimpleTestCase


class HealthCheckTests(SimpleTestCase):
    def test_answers_without_login_or_database(self):
        # SimpleTestCase fails if the view touches the database
        response = self.client.get('/healthz')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.content, b'ok')
