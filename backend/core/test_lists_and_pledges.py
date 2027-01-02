"""
Complete lists (more than one page) and pledges that are counted once.
"""
import uuid
from datetime import date, timedelta

from django.db import connection
from django.test.utils import CaptureQueriesContext

from core.models import Donation, NeedItem, Notification, Organization, Section, User

from .test_security import SecurityTestBase


class CompleteListTests(SecurityTestBase):
    """setUp already creates 2 organizations, 2 sections, 2 needs and 1 donor."""

    def add_many(self, count=28):
        Organization.objects.bulk_create([
            Organization(name=f'Clinic {n}', registration_number=f'C-{n}', district='Galle', latitude=6, longitude=80)
            for n in range(count)
        ])
        Section.objects.bulk_create([Section(organization=self.org_a, name=f'Ward {n}') for n in range(count)])
        NeedItem.objects.bulk_create([
            NeedItem(section=self.section_a, name=f'Item {n}', priority='NICE', quantity_required=5) for n in range(count)
        ])
        User.objects.bulk_create([User(username=f'd{n}', role='DONOR') for n in range(count)])

    def test_a_larger_page_returns_everything(self):
        self.add_many()
        self.login_as(self.system_admin)
        for path, total in (('organizations', 30), ('sections', 30), ('needs', 30), ('donors', 29)):
            with self.subTest(path):
                data = self.client.get(f'/api/{path}/?page_size=100').data
                self.assertEqual(data['count'], total)
                self.assertEqual(len(data['results']), total)
                self.assertIsNone(data['next'])

    def test_page_size_has_a_limit(self):
        self.add_many(120)
        data = self.client.get('/api/needs/?page_size=100000').data
        self.assertEqual(len(data['results']), 100)
        self.assertIsNotNone(data['next'])

    def test_default_page_size_is_unchanged(self):
        self.add_many()
        self.assertEqual(len(self.client.get('/api/needs/').data['results']), 20)

    def test_every_list_has_a_fixed_order(self):
        # Without one, the database may repeat or skip rows between pages
        from core import views
        for view in (views.SectionViewSet, views.NeedItemViewSet, views.OrganizationViewSet, views.DonorUserViewSet):
            with self.subTest(view.__name__):
                request = type('Request', (), {'user': self.system_admin, 'query_params': {}})()
                queryset = view(request=request, action='list').get_queryset()
                self.assertTrue(queryset.ordered)
                self.assertIn('id', queryset.query.order_by[-1])

    def test_organization_list_does_not_query_once_per_row(self):
        def count_queries(path):
            with CaptureQueriesContext(connection) as queries:
                self.assertEqual(self.client.get(path).status_code, 200)
            return len(queries)

        for path in ('/api/organizations/?page_size=100', '/api/sections/?page_size=100'):
            with self.subTest(path):
                before = count_queries(path)
                self.add_rows_for(path)
                self.assertEqual(count_queries(path), before)

    def add_rows_for(self, path):
        for n in range(3):
            org = self.make_org(f'Extra {path} {n}', f'X-{path[5:9]}-{n}')
            section = Section.objects.create(organization=org, name='OPD', created_by=self.system_admin)
            self.make_need(section, 'Gauze')
            self.make_need(section, 'Syringes')

    def test_confirmed_quantity_is_right_inside_organizations(self):
        for status, quantity in (('CONFIRMED', 7), ('FULFILLED', 5), ('PENDING', 50), ('CANCELLED', 50)):
            Donation.objects.create(need_item=self.need_a, donor=self.donor, quantity=quantity, status=status)
        data = self.client.get(f'/api/organizations/{self.org_a.id}/').data
        need = data['sections'][0]['needs'][0]
        self.assertEqual(need['quantity_confirmed'], 12)
        self.assertEqual(need['section_detail']['organization_name'], 'Hospital A')


class PledgeOnceTests(SecurityTestBase):
    def setUp(self):
        super().setUp()
        self.key = str(uuid.uuid4())
        self.login_as(self.donor)

    def pledge(self, **changes):
        data = {
            'need_item': self.need_a.id, 'quantity': 10, 'donor_type': 'private',
            'estimated_delivery_date': str(date.today() + timedelta(days=5)),
            'donor_name': 'Nimal Perera', 'donor_email': 'n@example.test',
            'donor_phone': '+94771234567', 'donor_address': '1 Lake Road',
            'submission_key': self.key, **changes,
        }
        return self.client.post('/api/donations/', data, format='json')

    def test_sending_the_same_pledge_again_counts_once(self):
        first, second = self.pledge(), self.pledge()
        self.assertEqual(first.status_code, 201)
        self.assertEqual(second.status_code, 200)
        self.assertEqual(second.data['id'], first.data['id'])
        self.assertEqual(Donation.objects.count(), 1)
        self.assertEqual(Notification.objects.filter(recipient=self.admin_a).count(), 1)

    def test_organization_pledge_again_counts_once(self):
        details = {
            'donor_type': 'organization', 'organization_name': 'Lions Club', 'organization_officer_name': 'Kamal',
            'organization_officer_designation': 'Head', 'organization_officer_contact': '+94771234567',
            'organization_email': 'l@example.test',
        }
        self.assertEqual(self.pledge(**details).status_code, 201)
        self.assertEqual(self.pledge(**details).status_code, 200)
        self.assertEqual(Donation.objects.count(), 1)

    def test_changed_pledge_is_not_silently_ignored(self):
        self.pledge()
        response = self.pledge(quantity=25)
        self.assertEqual(response.status_code, 409)
        self.assertIn('10', response.data['detail'])
        self.assertEqual(Donation.objects.get().quantity, 10)

    def test_a_second_real_pledge_still_works(self):
        self.pledge()
        self.assertEqual(self.pledge(submission_key=str(uuid.uuid4())).status_code, 201)
        self.assertEqual(Donation.objects.count(), 2)

    def test_pledges_without_a_key_still_work(self):
        self.assertEqual(self.pledge(submission_key=None).status_code, 201)
        self.assertEqual(self.pledge(submission_key=None).status_code, 201)

    def test_another_donor_cannot_see_a_pledge_through_its_key(self):
        first = self.pledge()
        self.login_as(self.make_user('other', 'DONOR'))
        response = self.pledge()
        self.assertEqual(response.status_code, 201)
        self.assertNotEqual(response.data['id'], first.data['id'])

    def test_invalid_key_is_refused(self):
        self.assertEqual(self.pledge(submission_key='abc').status_code, 400)
        self.assertEqual(self.pledge(submission_key={'a': 1}).status_code, 400)

    def test_key_cannot_be_changed_by_editing(self):
        pledge = self.pledge().data
        self.client.patch(f"/api/donations/{pledge['id']}/", {'submission_key': str(uuid.uuid4())}, format='json')
        self.assertEqual(self.pledge().data['id'], pledge['id'])
