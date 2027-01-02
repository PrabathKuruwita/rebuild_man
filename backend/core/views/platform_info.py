"""Public statistics and the color theme."""
from django.contrib.auth import get_user_model
from django.utils import timezone

from rest_framework import status
from rest_framework.decorators import api_view, permission_classes
from rest_framework.permissions import AllowAny
from rest_framework.response import Response

from ..models import Donation, Organization, PlatformTheme
from ..serializers import PlatformThemeSerializer

User = get_user_model()


@api_view(['GET'])
@permission_classes([AllowAny])
def system_stats(request):
    """
    Get system-wide statistics for the landing page.
    """
    # 1. Count unique provinces covered
    district_to_province = {
        # Western
        'colombo': 'Western', 'gampaha': 'Western', 'kalutara': 'Western',
        # Central
        'kandy': 'Central', 'matale': 'Central', 'nuwara eliya': 'Central',
        # Southern
        'galle': 'Southern', 'matara': 'Southern', 'hambantota': 'Southern',
        # Northern
        'jaffna': 'Northern', 'kilinochchi': 'Northern', 'mannar': 'Northern',
        'mullaitivu': 'Northern', 'vavuniya': 'Northern',
        # Eastern
        'trincomalee': 'Eastern', 'batticaloa': 'Eastern', 'ampara': 'Eastern',
        # North Western
        'kurunegala': 'North Western', 'puttalam': 'North Western',
        # North Central
        'anuradhapura': 'North Central', 'polonnaruwa': 'North Central',
        # Uva
        'badulla': 'Uva', 'moneragala': 'Uva',
        # Sabaragamuwa
        'ratnapura': 'Sabaragamuwa', 'kegalle': 'Sabaragamuwa'
    }

    provinces = {
        'western', 'central', 'southern', 'northern', 'eastern', 
        'north western', 'north central', 'uva', 'sabaragamuwa'
    }

    districts = Organization.objects.values_list('district', flat=True).distinct()
    unique_provinces = set()
    for d in districts:
        if d:
            d_norm = d.strip().lower()
            if d_norm in district_to_province:
                unique_provinces.add(district_to_province[d_norm])
            elif d_norm in provinces:
                unique_provinces.add(d.strip().title())
            else:
                unique_provinces.add(d.strip().title())

    provinces_count = len(unique_provinces)

    # 2. Count verified hospitals (organizations)
    verified_hospitals = Organization.objects.count()

    # 3. Count unique active donors (registered donors + unique direct donors in donations)
    registered_donors = set(User.objects.filter(role='DONOR').values_list('id', flat=True))
    linked_donors = set(Donation.objects.filter(donor__isnull=False).values_list('donor_id', flat=True))
    try:
        guest_donors = set(Donation.objects.filter(donor__isnull=True).exclude(
            donor_email='', donor_name='', donor_organization='', organization_email='', organization_name=''
        ).values_list('donor_email', 'donor_name', 'donor_organization', 'organization_email', 'organization_name'))
    except Exception:
        guest_donors = set(Donation.objects.filter(donor__isnull=True).exclude(
            donor_email='', donor_name='', donor_organization=''
        ).values_list('donor_email', 'donor_name', 'donor_organization'))

    donors_count = len(registered_donors | linked_donors) + len(guest_donors)
    if donors_count == 0 and User.objects.filter(role='DONOR').exists():
        donors_count = User.objects.filter(role='DONOR').count()

    # 4. Calculate delivery success rate based on real platform donations
    fulfilled = Donation.objects.filter(status='FULFILLED').count()

    # Filter out cancellations that are NOT donor delivery failures (e.g. surplus, met by other means, duplicate)
    from django.db.models import Q
    cancelled_failures = Donation.objects.filter(status='CANCELLED').exclude(
        Q(cancellation_reason__icontains='surplus') |
        Q(cancellation_reason__icontains='exceeding') |
        Q(cancellation_reason__icontains='already met') |
        Q(cancellation_reason__icontains='already fulfilled') |
        Q(cancellation_reason__icontains='no longer needed') |
        Q(cancellation_reason__icontains='change in requirement') |
        Q(cancellation_reason__icontains='duplicate')
    ).count()

    total_relevant = fulfilled + cancelled_failures
    if total_relevant > 0:
        delivery_success_rate = round((fulfilled / total_relevant) * 100)
    else:
        delivery_success_rate = 100 if Donation.objects.exists() else 100

    # 5. Monthly donation volume trends for the last 6 calendar months
    from django.db.models import Sum
    now = timezone.now()
    monthly_trends = []
    for i in range(5, -1, -1):
        year = now.year
        month = now.month - i
        while month <= 0:
            month += 12
            year -= 1

        month_start = timezone.datetime(year, month, 1, tzinfo=timezone.get_current_timezone())
        if month == 12:
            next_month_start = timezone.datetime(year + 1, 1, 1, tzinfo=timezone.get_current_timezone())
        else:
            next_month_start = timezone.datetime(year, month + 1, 1, tzinfo=timezone.get_current_timezone())

        month_label = month_start.strftime('%b')

        # Count of pledged donations in this month across all registered donors
        pledged_count = Donation.objects.filter(
            created_at__gte=month_start,
            created_at__lt=next_month_start
        ).count()

        # Count of fulfilled donations in this month across all registered donors
        fulfilled_count = Donation.objects.filter(
            status='FULFILLED',
            created_at__gte=month_start,
            created_at__lt=next_month_start
        ).count()

        monthly_trends.append({
            'month': month_label,
            'donations': pledged_count,
            'fulfilled': fulfilled_count
        })

    return Response({
        'provinces_covered': provinces_count,
        'verified_hospitals': verified_hospitals,
        'donors_onboarded': donors_count,
        'delivery_success_rate': delivery_success_rate,
        'monthly_trends': monthly_trends,
    })


@api_view(['GET', 'PATCH', 'PUT'])
@permission_classes([AllowAny])
def platform_theme(request):
    """
    Global platform color palette endpoint.
    - GET: Publicly readable by all visitors/roles so everyone receives the Admin-selected theme.
    - PATCH/PUT: Strictly restricted to authenticated System Admins (role == 'ADMIN').
    """
    theme = PlatformTheme.get_current()

    if request.method == 'GET':
        serializer = PlatformThemeSerializer(theme, context={'request': request})
        response = Response(serializer.data, status=status.HTTP_200_OK)
        response['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
        return response

    if not request.user or not request.user.is_authenticated:
        return Response(
            {'detail': 'Authentication credentials were not provided.'},
            status=status.HTTP_401_UNAUTHORIZED,
        )
    if getattr(request.user, 'role', None) != 'ADMIN':
        return Response(
            {'detail': 'Only System Admins can update the platform color palette.'},
            status=status.HTTP_403_FORBIDDEN,
        )

    serializer = PlatformThemeSerializer(
        theme,
        data=request.data,
        partial=(request.method == 'PATCH'),
        context={'request': request},
    )
    serializer.is_valid(raise_exception=True)
    serializer.save(updated_by=request.user)
    response = Response(serializer.data, status=status.HTTP_200_OK)
    response['Cache-Control'] = 'no-store, no-cache, must-revalidate, max-age=0'
    return response
