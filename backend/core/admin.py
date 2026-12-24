from django.contrib import admin
from django.contrib.auth.admin import UserAdmin
from .models import User, Organization, Section, NeedItem, DocumentUpload, NewsBroadcast, CommunityIssueReport, PlatformTheme

# 1. Register the Custom User Model
@admin.register(User)
class CustomUserAdmin(UserAdmin):
    list_display = ('username', 'email', 'role', 'is_staff')
    list_filter = ('role', 'is_staff')
    fieldsets = list(UserAdmin.fieldsets) + [
        ('Custom Fields', {'fields': ('role', 'phone_number')}),
        ('Organization Admin Registration', {
            'fields': ('requested_organization', 'requested_organization_name', 'requested_organization_type'),
            'description': 'Information submitted during organization admin registration'
        }),
        ('Approval Workflow', {
            'fields': ('approval_status', 'rejection_reason', 'approval_requested_at', 'approval_decided_at', 'approval_decided_by'),
            'description': 'Approval/rejection tracking for organization admin requests'
        }),
    ]
    readonly_fields = ('approval_requested_at',)


# 2. Register Organization
@admin.register(Organization)
class OrganizationAdmin(admin.ModelAdmin):
    list_display = ('name', 'district', 'registration_number')
    search_fields = ('name', 'district')


# 3. Register Sections
class NeedItemInline(admin.TabularInline):
    model = NeedItem
    extra = 1  # Show one empty row for adding new needs quickly


@admin.register(Section)
class SectionAdmin(admin.ModelAdmin):
    list_display = ('name', 'organization', 'head_of_section')
    list_filter = ('organization',)
    inlines = [NeedItemInline] # This lets you add needs directly inside a Section page


# 4. Register Needs (Global View)
@admin.register(NeedItem)
class NeedItemAdmin(admin.ModelAdmin):
    list_display = ('name', 'priority', 'section', 'quantity_required', 'quantity_received')
    list_filter = ('priority', 'section__organization')
    search_fields = ('name',)


# 5. Register Document Uploads
@admin.register(DocumentUpload)
class DocumentUploadAdmin(admin.ModelAdmin):
    list_display = ('id', 'organization', 'uploaded_by', 'status', 'uploaded_at')
    list_filter = ('status', 'organization')


# 6. Register NewsBroadcast
@admin.register(NewsBroadcast)
class NewsBroadcastAdmin(admin.ModelAdmin):
    list_display = ('title', 'category', 'is_active', 'show_popup', 'send_email', 'emails_queued', 'created_at')
    list_filter = ('category', 'is_active', 'show_popup')
    search_fields = ('title', 'content')


# 7. Register CommunityIssueReport
@admin.register(CommunityIssueReport)
class CommunityIssueReportAdmin(admin.ModelAdmin):
    list_display = ('reference_code', 'title', 'organization', 'category', 'status', 'reporter_name', 'reported_by', 'expires_at', 'created_at')
    list_filter = ('status', 'category', 'organization')
    search_fields = ('reference_code', 'title', 'message', 'reporter_name', 'reporter_contact', 'organization__name')
    readonly_fields = ('reference_code', 'reporter_ip_hash', 'created_at', 'updated_at')


# 8. Register PlatformTheme
@admin.register(PlatformTheme)
class PlatformThemeAdmin(admin.ModelAdmin):
    list_display = ('palette_id', 'custom_hex', 'updated_by', 'updated_at')
    readonly_fields = ('updated_by', 'updated_at')

    def has_add_permission(self, request):
        return not PlatformTheme.objects.exists()

    def has_delete_permission(self, request, obj=None):
        return False


