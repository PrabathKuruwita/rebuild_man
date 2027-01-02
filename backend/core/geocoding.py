"""Finds the map position of an organization with the free OpenStreetMap service."""
import json
import logging
import time
import urllib.parse
import urllib.request

from django.conf import settings

logger = logging.getLogger(__name__)


def find_coordinates(name, address, district):
    """Return (latitude, longitude), or None if the service does not know the place."""
    # From the most exact question to the least exact one
    queries = [
        f'{name}, {address}, {district}, Sri Lanka',
        f'{name}, {district}, Sri Lanka',
        f'{address}, {district}, Sri Lanka',
        f'{district}, Sri Lanka',
    ]
    for query in queries:
        parameters = urllib.parse.urlencode({'q': ' '.join(query.split()), 'format': 'json', 'limit': 1})
        request = urllib.request.Request(
            f'https://nominatim.openstreetmap.org/search?{parameters}', headers={'User-Agent': 'NeedTracker/1.0'}
        )
        try:
            places = json.loads(urllib.request.urlopen(request, timeout=5).read().decode('utf-8'))
            if places:
                return float(places[0]['lat']), float(places[0]['lon'])
        except Exception as error:
            logger.warning('Map lookup failed: %s', error)
        finally:
            time.sleep(1)  # The service allows one question per second
    return None


def locate_organization(organization_id):
    """Fill in missing coordinates. Until then the map shows the centre of the district."""
    from .models import Organization

    if not settings.MAP_LOOKUPS_ENABLED:
        return
    organization = Organization.objects.filter(pk=organization_id).first()
    if organization is None or None not in (organization.latitude, organization.longitude):
        return
    place = (organization.name, organization.address, organization.district)
    found = find_coordinates(*place)
    if found:
        # Skip the result if somebody entered coordinates or a new address meanwhile
        Organization.objects.filter(
            pk=organization_id, name=place[0], address=place[1], district=place[2],
            latitude=organization.latitude, longitude=organization.longitude,
        ).update(latitude=found[0], longitude=found[1])
