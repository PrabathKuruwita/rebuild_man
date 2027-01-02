"""
Login limits, ending old sessions, and email changes.
"""
import re

from django.contrib.auth import get_user_model
from django.core import mail
from django.core.cache import cache
from rest_framework.test import APIClient

from .test_security import PASSWORD, SecurityTestBase

User = get_user_model()
NEW_PASSWORD = 'Fresh-harbour-62'


class AccountTestBase(SecurityTestBase):
    def setUp(self):
        super().setUp()
        cache.clear()
        self.addCleanup(cache.clear)
        self.donor.email = 'donor@example.test'
        self.donor.save()
        self.http = APIClient()

    def log_in(self, username='donor', password=PASSWORD, ip='8.8.8.8'):
        return self.http.post(
            '/api/auth/login/', {'username': username, 'password': password},
            format='json', HTTP_X_FORWARDED_FOR=ip,
        )

    def refresh(self, token):
        return self.http.post('/api/auth/refresh/', {'refresh': token}, format='json')

    def me(self, access):
        return self.http.get('/api/auth/me/', HTTP_AUTHORIZATION=f'Bearer {access}')

    def update_me(self, access, **data):
        return self.http.patch('/api/auth/me/', data, format='json', HTTP_AUTHORIZATION=f'Bearer {access}')

    def forgot(self, email, ip='8.8.8.8'):
        return self.http.post('/api/auth/forgot-password/', {'email': email}, format='json', HTTP_X_FORWARDED_FOR=ip)


class LoginLimitTests(AccountTestBase):
    def test_password_guessing_is_stopped(self):
        for _ in range(5):
            self.assertEqual(self.log_in(password='wrong').status_code, 401)
        # Even the right password must wait now, otherwise guessing would still work
        response = self.log_in()
        self.assertEqual(response.status_code, 429)
        self.assertIn('Too many', response.data['detail'])

    def test_username_and_email_share_one_limit(self):
        for name in ('donor', 'donor@example.test', 'donor', 'DONOR@example.test', 'donor'):
            self.log_in(name, 'wrong')
        self.assertEqual(self.log_in('donor@example.test').status_code, 429)

    def test_attacker_does_not_lock_out_the_owner_elsewhere(self):
        for _ in range(6):
            self.log_in(password='wrong', ip='9.9.9.9')
        self.assertEqual(self.log_in(ip='8.8.8.8').status_code, 200)

    def test_successful_login_resets_the_count(self):
        for _ in range(3):
            for _ in range(4):
                self.assertEqual(self.log_in(password='wrong').status_code, 401)
            self.assertEqual(self.log_in().status_code, 200)

    def test_trying_many_accounts_from_one_address_is_stopped(self):
        for number in range(50):
            self.assertEqual(self.log_in(f'nobody{number}', 'wrong').status_code, 401)
        self.assertEqual(self.log_in().status_code, 429)

    def test_hidden_client_addresses_do_not_lock_everyone_out(self):
        # An internal address means a proxy hides the real one, so all visitors share it
        for number in range(55):
            self.log_in(f'nobody{number}', 'wrong', ip='10.42.0.1')
        self.assertEqual(self.log_in(ip='10.42.0.1').status_code, 200)

    def test_invalid_login_values_are_not_a_server_error(self):
        self.assertEqual(self.log_in(['donor'], {'a': 1}).status_code, 400)

    def test_reset_emails_are_limited(self):
        for _ in range(3):
            self.assertEqual(self.forgot('donor@example.test').status_code, 200)
        self.assertEqual(self.forgot('donor@example.test').status_code, 429)
        self.assertEqual(len(mail.outbox), 3)
        # Unknown addresses behave the same, so the limit does not reveal accounts
        for _ in range(3):
            self.assertEqual(self.forgot('nobody@example.test').status_code, 200)
        self.assertEqual(self.forgot('nobody@example.test').status_code, 429)

    def test_current_password_cannot_be_guessed_from_an_open_session(self):
        access = self.log_in().data['access']
        for _ in range(5):
            response = self.update_me(access, current_password='wrong', new_password=NEW_PASSWORD, new_password2=NEW_PASSWORD)
            self.assertEqual(response.status_code, 400)
        response = self.update_me(access, current_password=PASSWORD, new_password=NEW_PASSWORD, new_password2=NEW_PASSWORD)
        self.assertEqual(response.status_code, 429)


class SessionTests(AccountTestBase):
    def reset_password(self):
        self.forgot('donor@example.test')
        uid, token = re.search(r'uid=([^&]+)&token=(\S+)', mail.outbox[-1].body).groups()
        return self.http.post(
            '/api/auth/reset-password/', {'uid': uid, 'token': token, 'new_password': NEW_PASSWORD}, format='json'
        )

    def test_password_reset_ends_every_old_session(self):
        old = self.log_in().data
        self.assertEqual(self.reset_password().status_code, 200)
        self.assertEqual(self.refresh(old['refresh']).status_code, 401)
        self.assertEqual(self.me(old['access']).status_code, 401)
        self.assertEqual(self.log_in(password=NEW_PASSWORD).status_code, 200)

    def test_password_reset_lets_a_locked_out_owner_back_in(self):
        for _ in range(6):
            self.log_in(password='wrong', ip='127.0.0.1')
        self.assertEqual(self.reset_password().status_code, 200)
        self.assertEqual(self.log_in(password=NEW_PASSWORD, ip='127.0.0.1').status_code, 200)

    def test_password_change_keeps_this_session_and_ends_the_others(self):
        other, mine = self.log_in().data, self.log_in().data
        response = self.update_me(
            mine['access'], current_password=PASSWORD, new_password=NEW_PASSWORD, new_password2=NEW_PASSWORD
        )
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.refresh(other['refresh']).status_code, 401)
        self.assertEqual(self.me(other['access']).status_code, 401)
        self.assertEqual(self.me(response.data['tokens']['access']).status_code, 200)
        self.assertEqual(self.refresh(response.data['tokens']['refresh']).status_code, 200)

    def test_logout_ends_the_session_on_the_server(self):
        session = self.log_in().data
        response = self.http.post('/api/auth/logout/', {'refresh': session['refresh']}, format='json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.refresh(session['refresh']).status_code, 401)

    def test_refresh_token_works_only_once(self):
        session = self.log_in().data
        renewed = self.refresh(session['refresh'])
        self.assertEqual(renewed.status_code, 200)
        self.assertEqual(self.me(renewed.data['access']).status_code, 200)
        self.assertEqual(self.refresh(session['refresh']).status_code, 401)
        self.assertEqual(self.refresh(renewed.data['refresh']).status_code, 200)

    def test_refresh_for_a_deleted_user_is_refused(self):
        session = self.log_in().data
        self.donor.delete()
        self.assertEqual(self.refresh(session['refresh']).status_code, 401)


class EmailChangeTests(AccountTestBase):
    def setUp(self):
        super().setUp()
        self.access = self.log_in().data['access']

    def test_email_change_needs_the_current_password(self):
        response = self.update_me(self.access, email='new@example.test')
        self.assertEqual(response.status_code, 400)
        self.assertIn('current_password', response.data)
        response = self.update_me(self.access, email='new@example.test', current_password='wrong')
        self.assertEqual(response.status_code, 400)
        self.donor.refresh_from_db()
        self.assertEqual(self.donor.email, 'donor@example.test')

        response = self.update_me(self.access, email='new@example.test', current_password=PASSWORD)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['email'], 'new@example.test')
        self.assertEqual(self.me(self.access).status_code, 200)

    def test_email_of_another_user_is_refused(self):
        self.admin_a.email = 'hospital@example.test'
        self.admin_a.save()
        response = self.update_me(self.access, email='Hospital@Example.test', current_password=PASSWORD)
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_email_cannot_be_removed(self):
        response = self.update_me(self.access, email='', current_password=PASSWORD)
        self.assertEqual(response.status_code, 400)
        self.assertIn('email', response.data)

    def test_other_details_do_not_need_a_password(self):
        response = self.update_me(self.access, first_name='Nimal', email='donor@example.test')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['first_name'], 'Nimal')

    def test_username_equal_to_another_email_does_not_block_that_login(self):
        self.make_user('intruder', 'DONOR')
        User.objects.filter(username='intruder').update(username='donor@example.test', id=0)
        intruder = User.objects.get(id=0)
        intruder.set_password('Something-else-7')
        intruder.save()
        response = self.log_in('donor@example.test')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.data['user']['id'], self.donor.id)

    def test_login_and_reset_ignore_capital_letters_in_email(self):
        self.assertEqual(self.log_in('Donor@Example.test').status_code, 200)
        self.forgot('DONOR@example.test')
        # Always sent to the saved address, never to the one that was typed
        self.assertEqual(mail.outbox[-1].to, ['donor@example.test'])
