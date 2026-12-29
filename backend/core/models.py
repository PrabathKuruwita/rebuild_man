# Move imports to the top
import uuid
from datetime import timedelta
from django.core.validators import RegexValidator
from django.db import models
from django.db.models.signals import post_delete
from django.dispatch import receiver
from django.utils import timezone
from django.contrib.auth.models import AbstractUser



# 1. USERS
# Extending the default user to distinguish between Admin, Donors, and Gov Officials
class User(AbstractUser):
    ROLE_CHOICES = (
        ('ADMIN', 'System Admin'),
        ('ORG_ADMIN', 'Org Admin'),
        ('DONOR', 'Donor'),
    )
    
    APPROVAL_STATUS_CHOICES = (
        ('PENDING', 'Pending Approval'),
        ('APPROVED', 'Approved'),
        ('REJECTED', 'Rejected'),
    )
    
    ORG_TYPE_CHOICES = (
        ('HOSPITAL', 'Hospital'),
        ('CLINIC', 'Clinic'),
        ('SCHOOL', 'School'),
        ('NGO', 'NGO'),
        ('CHARITY', 'Charity'),
        ('GOVERNMENT', 'Government'),
        ('OTHER', 'Other'),
    )
    
    role = models.CharField(max_length=20, choices=ROLE_CHOICES, default='DONOR')
    phone_number = models.CharField(max_length=30, blank=True)
    
    # For org admin approval workflow
    approval_status = models.CharField(
        max_length=20,
        choices=APPROVAL_STATUS_CHOICES,
        default='APPROVED'  # Donors and existing admins are pre-approved
    )
    requested_organization = models.ForeignKey(
        'Organization',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='admin_requests'
    )
    requested_organization_name = models.CharField(
        max_length=255,
        blank=True,
        help_text="Organization name submitted during org admin registration"
    )
    requested_organization_type = models.CharField(
        max_length=50,
        choices=ORG_TYPE_CHOICES,
        blank=True,
        help_text="Organization type submitted during org admin registration"
    )
    rejection_reason = models.TextField(blank=True, help_text="Reason for rejecting org admin request")
    approval_requested_at = models.DateTimeField(auto_now_add=True, null=True, blank=True, help_text="When the org admin request was submitted")
    approval_decided_at = models.DateTimeField(null=True, blank=True, help_text="When the approval/rejection decision was made")
    approval_decided_by = models.ForeignKey(
        'User',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='admin_decisions',
        help_text="The admin who approved/rejected this request"
    )
    organization = models.ForeignKey(
        'Organization',
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='admins',
        help_text="The organization this user is an admin for"
    )

    def save(self, *args, **kwargs):
        """
        Ensure that superusers always have the correct admin role.
        This prevents accidental downgrading of admin accounts if they're
        created through the registration endpoint instead of the management command.
        """
        # If this is a superuser, ensure role is ADMIN (not DONOR or ORG_ADMIN)
        if self.is_superuser and self.role != 'ADMIN':
            self.role = 'ADMIN'
        
        super().save(*args, **kwargs)


# 2. ORGANIZATION (The Hospital or Company)
class Organization(models.Model):
    ORG_TYPE_CHOICES = (
        ('HOSPITAL',   'Hospital'),
        ('CLINIC',     'Clinic'),
        ('SCHOOL',     'School'),
        ('NGO',        'NGO'),
        ('CHARITY',    'Charity'),
        ('GOVERNMENT', 'Government'),
        ('OTHER',      'Other'),
    )

    name = models.CharField(max_length=200)  # e.g., "National Hospital Colombo"
    registration_number = models.CharField(max_length=50, unique=True)
    address = models.TextField()
    district = models.CharField(max_length=50)

    org_type = models.CharField(max_length=20, choices=ORG_TYPE_CHOICES, default='HOSPITAL')
    description = models.TextField(blank=True, max_length=2000)
    phone = models.CharField(max_length=30, blank=True)
    email_contact = models.EmailField(blank=True)
    website = models.URLField(blank=True)
    established_year = models.IntegerField(null=True, blank=True)
    
    latitude = models.FloatField(null=True, blank=True)
    longitude = models.FloatField(null=True, blank=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=['name'], name='unique_organization_name')
        ]

    def __str__(self):
        return self.name

    def save(self, *args, **kwargs):
        # Automatically geocode if coordinates are not provided, or if address/name/district changed
        # and the user did not manually update the coordinates.
        if self.pk:
            try:
                orig = Organization.objects.get(pk=self.pk)
                info_changed = (self.name != orig.name or 
                                self.address != orig.address or 
                                self.district != orig.district)
                coords_changed = (self.latitude != orig.latitude or 
                                  self.longitude != orig.longitude)
                
                # If name/address/district changed, and user did NOT manually change coordinates,
                # we clear coordinates to force a fresh geocode.
                if info_changed and not coords_changed:
                    self.latitude = None
                    self.longitude = None
            except Organization.DoesNotExist:
                pass

        if self.latitude is None or self.longitude is None:
            try:
                import urllib.request
                import urllib.parse
                import json
                import time
                
                # Build search queries from most specific to least specific
                queries = [
                    f"{self.name}, {self.address}, {self.district}, Sri Lanka",
                    f"{self.name}, {self.district}, Sri Lanka",
                    f"{self.address}, {self.district}, Sri Lanka",
                    f"{self.district}, Sri Lanka"
                ]
                
                for q in queries:
                    try:
                        q_clean = " ".join(q.split())
                        url = 'https://nominatim.openstreetmap.org/search?q=' + urllib.parse.quote(q_clean) + '&format=json&limit=1'
                        req = urllib.request.Request(url, headers={'User-Agent': 'NeedTracker/1.0'})
                        res = urllib.request.urlopen(req, timeout=5)
                        data = json.loads(res.read().decode('utf-8'))
                        if data:
                            self.latitude = float(data[0]['lat'])
                            self.longitude = float(data[0]['lon'])
                            break
                    except Exception as e:
                        print(f"[Geocoding] Error with query '{q}': {e}")
                    # Brief pause to avoid aggressive requests
                    time.sleep(0.5)
            except Exception as e:
                print(f"[Geocoding] General error geocoding organization {self.name}: {e}")
                
        super().save(*args, **kwargs)



# 3. SECTIONS (Departments inside the Org)
class Section(models.Model):
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE, related_name="sections")
    name = models.CharField(max_length=100) # e.g., "OPD", "Kitchen", "Maternity Ward"
    head_of_section = models.CharField(max_length=100, blank=True)
    created_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="created_sections", help_text="User who created this section")

    def __str__(self):
        return f"{self.organization.name} - {self.name}"


# 4. NEEDS (The Hierarchy: Critical / Essential / Nice to Have)
class NeedItem(models.Model):
    PRIORITY_CHOICES = (
        ('CRITICAL', 'Critical'),       # High Priority
        ('ESSENTIAL', 'Essential'),     # Medium Priority
        ('NICE', 'Nice to Have'),       # Low Priority
    )

    UNIT_CHOICES = (
        ('UNIT', 'Units'),
        ('BOX', 'Boxes'),
        ('KG', 'Kilograms'),
        ('LITER', 'Liters'),
    )

    section = models.ForeignKey(Section, on_delete=models.CASCADE, related_name="needs")
    name = models.CharField(max_length=200) # e.g., "Saline Bottles"
    priority = models.CharField(max_length=20, choices=PRIORITY_CHOICES)
    
    quantity_required = models.IntegerField()
    quantity_received = models.IntegerField(default=0)
    unit = models.CharField(max_length=20, choices=UNIT_CHOICES, default='UNIT')
    
    description = models.TextField(blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    def __str__(self):
        return f"{self.name} ({self.priority})"


# 5. DOCUMENT UPLOADS (For the AI OCR Feature)
class DocumentUpload(models.Model):
    STATUS_CHOICES = (
        ('PENDING', 'Pending Processing'),
        ('PROCESSED', 'Processed by AI'),
        ('APPROVED', 'Approved by Admin'),
        ('FAILED', 'Failed'),
    )

    id = models.AutoField(primary_key=True)
    uploaded_by = models.ForeignKey(User, on_delete=models.CASCADE)
    organization = models.ForeignKey(Organization, on_delete=models.CASCADE)
    file = models.FileField(upload_to='needs_pdfs/')
    uploaded_at = models.DateTimeField(auto_now_add=True)
    
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    
    # We will store the AI result here as JSON before adding it to the NeedItem table
    ai_extracted_json = models.JSONField(null=True, blank=True)

    def __str__(self):
        return f"Doc {self.id} - {self.status}"


# 6. DONATIONS (Track donations made towards NeedItems)
class Donation(models.Model):
    STATUS_CHOICES = (
        ('PENDING', 'Pending'),
        ('CONFIRMED', 'Confirmed'),
        ('FULFILLED', 'Fulfilled'),
        ('CANCELLED', 'Cancelled'),
    )
    
    DONOR_TYPE_CHOICES = (
        ('private', 'Private Donor'),
        ('organization', 'Organization'),
    )

    # Basic donation info
    donor = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="donations")
    need_item = models.ForeignKey(NeedItem, on_delete=models.CASCADE, related_name="donations")
    quantity = models.IntegerField()
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='PENDING')
    message = models.TextField(blank=True)
    estimated_delivery_date = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    
    # Donor type and details (supports both private and organization donations)
    donor_type = models.CharField(max_length=20, choices=DONOR_TYPE_CHOICES, default='private')
    
    # Private donor information
    donor_name = models.CharField(max_length=200, blank=True)
    donor_contact = models.CharField(max_length=50, blank=True)
    donor_organization = models.CharField(max_length=200, blank=True)
    donor_address = models.TextField(blank=True)
    donor_email = models.EmailField(blank=True)
    donor_phone = models.CharField(max_length=30, blank=True)
    
    # Organization donor information
    organization_name = models.CharField(max_length=200, blank=True)
    organization_program = models.CharField(max_length=200, blank=True)
    organization_officer_name = models.CharField(max_length=200, blank=True)
    organization_officer_designation = models.CharField(max_length=100, blank=True)
    organization_officer_contact = models.CharField(max_length=30, blank=True)
    organization_email = models.EmailField(blank=True)
    
    # Backward compatibility aliases for government_* fields
    @property
    def government_department(self):
        return self.organization_name

    @government_department.setter
    def government_department(self, value):
        self.organization_name = value

    @property
    def government_program(self):
        return self.organization_program

    @government_program.setter
    def government_program(self, value):
        self.organization_program = value

    @property
    def government_officer_name(self):
        return self.organization_officer_name

    @government_officer_name.setter
    def government_officer_name(self, value):
        self.organization_officer_name = value

    @property
    def government_officer_designation(self):
        return self.organization_officer_designation

    @government_officer_designation.setter
    def government_officer_designation(self, value):
        self.organization_officer_designation = value

    @property
    def government_officer_contact(self):
        return self.organization_officer_contact

    @government_officer_contact.setter
    def government_officer_contact(self, value):
        self.organization_officer_contact = value

    @property
    def government_email(self):
        return self.organization_email

    @government_email.setter
    def government_email(self, value):
        self.organization_email = value

    # Donation letter (PDF)
    donation_letter_file = models.FileField(upload_to='donation_letters/', null=True, blank=True)

    # Admins who took actions
    confirmed_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="confirmed_donations")
    cancelled_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="cancelled_donations")
    received_by = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name="received_donations")
    cancellation_reason = models.TextField(blank=True, default='')
    cancelled_at = models.DateTimeField(null=True, blank=True)
    received_at = models.DateTimeField(null=True, blank=True)

    def save(self, *args, **kwargs):
        if self.donor_type == 'government':
            self.donor_type = 'organization'
        super().save(*args, **kwargs)

    def __str__(self):
        return f"Donation {self.id} - {self.quantity} units of {self.need_item.name}"


# 7. NOTIFICATIONS
class Notification(models.Model):
    NOTIFICATION_TYPES = (
        ('PLEDGE_CREATED', 'New Pledge Created'),
        ('PLEDGE_CONFIRMED', 'Pledge Confirmed'),
        ('PLEDGE_CANCELLED', 'Pledge Cancelled'),
        ('PLEDGE_RECEIVED', 'Pledge Marked Received'),
        ('ADMIN_APPROVAL_REQUEST', 'Org Admin Approval Request'),
        ('REGISTRATION_DECISION', 'Registration Request Actioned'),
        ('PLEDGE_REMINDER', 'Pledge Delivery Reminder'),
        ('SYSTEM_BROADCAST', 'System Broadcast'),
        ('ISSUE_REPORTED', 'New Community Issue Reported'),
        ('ISSUE_VERIFIED', 'Community Issue Verified'),
        ('ISSUE_RESOLVED', 'Community Issue Resolved'),
        ('ISSUE_CONTRIBUTION', 'Donor Offered Support for Issue'),
    )

    recipient = models.ForeignKey(User, on_delete=models.CASCADE, related_name='notifications')
    sender = models.ForeignKey(User, on_delete=models.SET_NULL, null=True, blank=True, related_name='sent_notifications')
    notification_type = models.CharField(max_length=30, choices=NOTIFICATION_TYPES)
    title = models.CharField(max_length=150)
    message = models.TextField()
    action_url = models.CharField(max_length=255, blank=True, null=True)
    is_read = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)
    read_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"Notification for {self.recipient.username} - {self.title}"


# 8. NEWS, SPECIAL OCCASION & FUNDRAISING BROADCASTS
class NewsBroadcast(models.Model):
    CATEGORY_CHOICES = (
        ('SPECIAL_OCCASION', 'Special Occasion'),
        ('FUNDRAISING', 'Fundraising'),
        ('URGENT_NEED', 'Urgent Need'),
        ('ANNOUNCEMENT', 'Announcement'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    title = models.CharField(max_length=255)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default='ANNOUNCEMENT')
    content = models.TextField()
    image = models.FileField(upload_to='broadcast_images/', null=True, blank=True)
    image_url = models.CharField(max_length=1000, blank=True, default='')
    cta_text = models.CharField(max_length=100, blank=True, default='Support This Campaign')
    cta_link = models.CharField(max_length=500, blank=True, default='/needs')
    audience = models.CharField(max_length=20, default='ALL')
    send_email = models.BooleanField(default=True)
    show_popup = models.BooleanField(default=True)
    is_active = models.BooleanField(default=True)
    emails_queued = models.IntegerField(default=0)
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='created_broadcasts'
    )

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"[{self.category}] {self.title}"


def issue_report_upload_path(instance, filename):
    ext = 'webp'
    if '.' in filename:
        candidate = filename.rsplit('.', 1)[-1].lower()
        if candidate in ('jpg', 'jpeg', 'png', 'webp'):
            ext = candidate
    return f"issue_reports/{uuid.uuid4().hex}.{ext}"


# 9. COMMUNITY ISSUE & IMPROVEMENT REPORTS (Public Guests + Donors -> Orgs & Admin)
class CommunityIssueReport(models.Model):
    CATEGORY_CHOICES = (
        ('BROKEN_EQUIPMENT', 'Broken Equipment'),
        ('FACILITY_REPAIR', 'Facility / Infrastructure Repair'),
        ('SUPPLY_SHORTAGE', 'Medical / Essential Supply Shortage'),
        ('SANITATION_SAFETY', 'Sanitation & Safety Hazard'),
        ('IMPROVEMENT', 'General Improvement Suggestion'),
        ('OTHER', 'Other'),
    )

    STATUS_CHOICES = (
        ('PENDING_REVIEW', 'Pending Verification'),
        ('VERIFIED_OPEN', 'Verified & Open for Donors'),
        ('IN_PROGRESS', 'Donor Pledged / In Progress'),
        ('RESOLVED', 'Resolved (Scheduled Auto-Delete)'),
        ('REJECTED', 'Rejected / Spam (Auto-Delete 24h)'),
    )

    id = models.UUIDField(primary_key=True, default=uuid.uuid4, editable=False)
    reference_code = models.CharField(max_length=16, unique=True, blank=True)

    organization = models.ForeignKey(
        Organization,
        on_delete=models.CASCADE,
        related_name='issue_reports'
    )
    title = models.CharField(max_length=200)
    category = models.CharField(max_length=30, choices=CATEGORY_CHOICES, default='FACILITY_REPAIR')
    location_detail = models.CharField(max_length=200, blank=True, help_text="Ward, room, or area where issue was spotted")
    message = models.TextField()
    photo = models.ImageField(upload_to=issue_report_upload_path, null=True, blank=True)

    # Reporter details (supports BOTH unregistered guests and logged-in donors/users)
    reported_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reported_issues'
    )
    reporter_name = models.CharField(max_length=150)
    reporter_contact = models.CharField(max_length=120, blank=True, help_text="Phone number or email of reporter")
    reporter_email = models.EmailField(blank=True)
    reporter_ip_hash = models.CharField(max_length=64, blank=True, db_index=True)

    # Lifecycle & Verification
    status = models.CharField(max_length=25, choices=STATUS_CHOICES, default='PENDING_REVIEW', db_index=True)
    review_notes = models.TextField(blank=True)
    reviewed_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='reviewed_issues'
    )
    reviewed_at = models.DateTimeField(null=True, blank=True)

    # Donor Contribution Tracking
    pledged_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='pledged_issues'
    )
    pledge_note = models.TextField(blank=True)
    pledged_at = models.DateTimeField(null=True, blank=True)

    # Optional 1-click conversion into an official NeedItem
    converted_need_item = models.ForeignKey(
        NeedItem,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='source_issue_reports'
    )

    # Automated TTL Cleanup timestamps
    created_at = models.DateTimeField(auto_now_add=True)
    updated_at = models.DateTimeField(auto_now=True)
    resolved_at = models.DateTimeField(null=True, blank=True)
    expires_at = models.DateTimeField(
        null=True,
        blank=True,
        db_index=True,
        help_text="Timestamp after which this record and its image are automatically deleted"
    )

    class Meta:
        ordering = ['-created_at']

    def save(self, *args, **kwargs):
        if not self.reference_code:
            self.reference_code = f"ISS-{uuid.uuid4().hex[:6].upper()}"

        now = timezone.now()
        if self.status == 'RESOLVED':
            if not self.resolved_at:
                self.resolved_at = now
            if not self.expires_at:
                # Automatically purge solved issue + image after 7 days
                self.expires_at = self.resolved_at + timedelta(days=7)
        elif self.status == 'REJECTED':
            if not self.resolved_at:
                self.resolved_at = now
            # Purge rejected/spam reports + image within 24 hours
            self.expires_at = self.resolved_at + timedelta(hours=24)
        elif self.status == 'PENDING_REVIEW':
            # Unreviewed reports expire after 30 days to prevent stale disk bloat
            if not self.expires_at:
                self.expires_at = now + timedelta(days=30)
        else:
            # Active VERIFIED_OPEN or IN_PROGRESS issues do not auto-expire until resolved
            self.expires_at = None

        super().save(*args, **kwargs)

    @classmethod
    def purge_expired(cls):
        """Delete all expired issues (and trigger post_delete image file removal)."""
        expired_qs = cls.objects.filter(expires_at__isnull=False, expires_at__lte=timezone.now())
        count = 0
        for report in expired_qs:
            report.delete()
            count += 1
        return count

    def __str__(self):
        return f"[{self.reference_code}] {self.title} ({self.organization.name})"


@receiver(post_delete, sender=CommunityIssueReport)
def delete_issue_report_photo_on_delete(sender, instance, **kwargs):
    """Guarantee uploaded image file is deleted from disk whenever a CommunityIssueReport is deleted."""
    if instance.photo:
        try:
            instance.photo.delete(save=False)
        except Exception:
            pass


# 10. GLOBAL PLATFORM THEME (Singleton — System Admin writes, all users read)
class PlatformTheme(models.Model):
    PALETTE_CHOICES = (
        ('emerald', 'Emerald Green'),
        ('blue', 'Ocean Blue'),
        ('purple', 'Royal Purple'),
        ('rose', 'Crimson Rose'),
        ('amber', 'Warm Amber'),
        ('indigo', 'Deep Indigo'),
        ('custom', 'Custom'),
    )

    palette_id = models.CharField(
        max_length=20,
        choices=PALETTE_CHOICES,
        default='emerald',
    )
    custom_hex = models.CharField(
        max_length=7,
        default='#2563eb',
        validators=[
            RegexValidator(
                regex=r'^#[0-9a-fA-F]{6}$',
                message='Custom hex color must be a valid 6-digit hex code (e.g. #2563eb).',
            )
        ],
    )
    updated_at = models.DateTimeField(auto_now=True)
    updated_by = models.ForeignKey(
        User,
        on_delete=models.SET_NULL,
        null=True,
        blank=True,
        related_name='updated_platform_themes',
    )

    class Meta:
        verbose_name = 'Platform Theme'
        verbose_name_plural = 'Platform Theme'

    def save(self, *args, **kwargs):
        # Enforce singleton row (pk=1) so every deployment has exactly one active global theme
        self.pk = 1
        if self.custom_hex:
            self.custom_hex = self.custom_hex.strip().lower()
        super().save(*args, **kwargs)

    @classmethod
    def get_current(cls):
        theme, _ = cls.objects.get_or_create(
            pk=1,
            defaults={'palette_id': 'emerald', 'custom_hex': '#2563eb'},
        )
        return theme

    def __str__(self):
        return f"Platform Theme: {self.palette_id} ({self.custom_hex})"



