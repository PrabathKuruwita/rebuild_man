"""Emails and map lookups must not keep the visitor waiting, and must not get lost easily."""
import smtplib
import threading
from unittest.mock import patch

from django.core import mail
from django.db import transaction
from django.test import TransactionTestCase, override_settings

from core import background
from core.email_service import send_email_later
from core.geocoding import locate_organization
from core.models import Organization, User
from core.test_security import SecurityTestBase


def wait_for(queue):
    """Wait until everything queued so far is finished."""
    workers = background._queues[queue]._max_workers
    barrier = threading.Barrier(workers + 1)
    for _ in range(workers):
        background._queues[queue].submit(barrier.wait, 10)
    barrier.wait(10)


@override_settings(RUN_TASKS_IMMEDIATELY=False)
class QueueTests(TransactionTestCase):
    def test_password_reset_does_not_wait_for_the_mail_server(self):
        User.objects.create_user('donor', 'donor@example.test', 'Lotus-Pond-7731')
        mail_server_answers = threading.Event()
        sent = []

        def slow_send(*args, **kwargs):
            self.assertTrue(mail_server_answers.wait(10))
            sent.append(args[3])

        with patch('core.email_service.send_mail', slow_send):
            response = self.client.post('/api/auth/forgot-password/', {'email': 'donor@example.test'})
            self.assertEqual(response.status_code, 200)
            self.assertEqual(sent, [])
            mail_server_answers.set()
            wait_for('email')
        self.assertEqual(sent, [['donor@example.test']])

    def test_nothing_is_sent_for_a_change_that_was_undone(self):
        try:
            with transaction.atomic():
                send_email_later('Hello', 'Text', 'donor@example.test')
                raise ValueError
        except ValueError:
            pass
        wait_for('email')
        self.assertEqual(mail.outbox, [])

    def test_a_broadcast_does_not_hold_up_other_emails(self):
        finish_broadcast = threading.Event()
        background.run_later('broadcast', finish_broadcast.wait, 10)
        send_email_later('Hello', 'Text', 'donor@example.test')
        wait_for('email')
        self.assertEqual(len(mail.outbox), 1)
        finish_broadcast.set()
        wait_for('broadcast')


class EmailRetryTests(SecurityTestBase):
    def test_a_failed_email_is_tried_once_more(self):
        with patch('core.email_service.time.sleep'), patch('core.email_service.send_mail') as send_mail:
            send_mail.side_effect = [smtplib.SMTPServerDisconnected('gone'), 1]
            send_email_later('Hello', 'Text', 'donor@example.test')
            self.assertEqual(send_mail.call_count, 2)

    def test_log_does_not_contain_the_reset_link(self):
        with patch('core.email_service.time.sleep'), patch('core.email_service.send_mail', side_effect=OSError('down')):
            with self.assertLogs('core') as logs:
                response = self.client.post('/api/auth/forgot-password/', {'email': self.donor.email})
        self.assertEqual(response.status_code, 200)
        self.assertNotIn('token=', ''.join(logs.output))

    def test_rejection_without_a_working_mail_server_is_still_saved(self):
        applicant = self.make_user('applicant', 'ORG_ADMIN', approval_status='PENDING')
        self.login_as(self.system_admin)
        with patch('core.email_service.time.sleep'), patch('core.email_service.send_mail', side_effect=OSError('down')):
            response = self.client.post(
                f'/api/admin/approvals/{applicant.id}/reject/',
                {'rejection_reason': 'No documents', 'reason': 'No documents'}, format='json',
            )
        self.assertEqual(response.status_code, 200, response.data)
        applicant.refresh_from_db()
        self.assertEqual(applicant.approval_status, 'REJECTED')


@override_settings(MAP_LOOKUPS_ENABLED=True)
class MapLookupTests(SecurityTestBase):
    def setUp(self):
        super().setUp()
        Organization.objects.filter(pk=self.org_a.pk).update(latitude=None, longitude=None)

    def locate(self, meanwhile=None):
        def lookup(*args):
            if meanwhile:
                Organization.objects.filter(pk=self.org_a.pk).update(**meanwhile)
            return 7.5, 80.5

        with patch('core.geocoding.find_coordinates', lookup):
            locate_organization(self.org_a.pk)
        self.org_a.refresh_from_db()
        return self.org_a.latitude, self.org_a.longitude

    def test_missing_coordinates_are_filled_in(self):
        self.assertEqual(self.locate(), (7.5, 80.5))

    def test_coordinates_entered_meanwhile_are_kept(self):
        self.assertEqual(self.locate({'latitude': 6.1, 'longitude': 79.9}), (6.1, 79.9))

    def test_result_for_an_old_address_is_ignored(self):
        self.assertEqual(self.locate({'address': 'New Road 1'}), (None, None))

    def test_deleted_organization_is_not_a_problem(self):
        organization_id = self.org_a.pk
        Organization.objects.filter(pk=organization_id).delete()
        locate_organization(organization_id)
