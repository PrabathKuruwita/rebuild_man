
from rest_framework import serializers
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError as DjangoValidationError
from .models import Organization, Section, NeedItem, DocumentUpload, Donation, Notification, NewsBroadcast, CommunityIssueReport, PlatformTheme

User = get_user_model()

# 1. User Serializer
class UserSerializer(serializers.ModelSerializer):
    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'role', 'phone_number', 'first_name', 'last_name', 'approval_status', 'requested_organization']
        read_only_fields = ['role', 'approval_status', 'requested_organization']

class DonorUserSerializer(serializers.ModelSerializer):
    donations_count = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = ['id', 'username', 'email', 'first_name', 'last_name', 'phone_number', 'date_joined', 'donations_count']

    def get_donations_count(self, obj):
        if hasattr(obj, 'received_donations_total'):
            return obj.received_donations_total or 0
        return obj.donations.filter(status='FULFILLED').count()

class UpdateProfileSerializer(serializers.ModelSerializer):
    current_password = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)
    new_password = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)
    new_password2 = serializers.CharField(write_only=True, required=False, allow_blank=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = ['first_name', 'last_name', 'email', 'phone_number', 'current_password', 'new_password', 'new_password2']

    def validate(self, attrs):
        new_password = attrs.get('new_password', '')
        new_password2 = attrs.get('new_password2', '')
        current_password = attrs.get('current_password', '')

        if new_password or new_password2 or current_password:
            errors = {}
            if not current_password:
                errors['current_password'] = 'Current password is required to set a new password.'
            elif not self.instance or not self.instance.check_password(current_password):
                errors['current_password'] = 'Current password is incorrect.'

            if not new_password:
                errors['new_password'] = 'New password is required.'
            elif new_password != new_password.strip():
                errors['new_password'] = 'Password cannot start or end with spaces.'
            elif len(new_password) < 8:
                errors['new_password'] = 'Password must be at least 8 characters.'
            else:
                try:
                    validate_password(new_password, user=self.instance)
                except DjangoValidationError as exc:
                    errors['new_password'] = exc.messages[0]

            if not new_password2:
                errors['new_password2'] = 'Please confirm your new password.'
            elif new_password and new_password != new_password2:
                errors['new_password2'] = 'New passwords do not match.'

            if errors:
                raise serializers.ValidationError(errors)
        return attrs

    def update(self, instance, validated_data):
        new_password = validated_data.pop('new_password', None)
        validated_data.pop('new_password2', None)
        validated_data.pop('current_password', None)

        for attr, value in validated_data.items():
            setattr(instance, attr, value)

        if new_password:
            instance.set_password(new_password)

        instance.save()
        return instance

class RegisterSerializer(serializers.ModelSerializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, required=True, trim_whitespace=False, validators=[validate_password])
    password2 = serializers.CharField(write_only=True, required=True, trim_whitespace=False)

    class Meta:
        model = User
        fields = ['username', 'password', 'password2', 'email', 'phone_number', 'first_name', 'last_name']

    def validate(self, attrs):
        if attrs['password'] != attrs['password'].strip():
            raise serializers.ValidationError({"password": "Password cannot start or end with spaces."})
        if attrs['password'] != attrs['password2']:
            raise serializers.ValidationError({"password": "Password fields didn't match."})

        # Check if email already exists
        email = attrs.get('email', '').strip()
        if email and User.objects.filter(email__iexact=email).exists():
            raise serializers.ValidationError({"email": "A user with this email already exists."})

        # Check if username already exists
        username = attrs.get('username', '').strip()
        if username and User.objects.filter(username__iexact=username).exists():
            raise serializers.ValidationError({"username": "A user with that username already exists."})

        attrs['username'] = username
        if email:
            attrs['email'] = email
        return attrs

    def create(self, validated_data):
        user = User.objects.create(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            phone_number=validated_data.get('phone_number', ''),
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            role='DONOR'  # Default role
        )
        user.set_password(validated_data['password'])
        user.save()
        return user

class OrgAdminRegisterSerializer(serializers.ModelSerializer):
    username = serializers.CharField()
    password = serializers.CharField(write_only=True, required=True, trim_whitespace=False, validators=[validate_password])
    password2 = serializers.CharField(write_only=True, required=True, trim_whitespace=False)
    organization_name = serializers.CharField(write_only=True, required=True)
    organization_type = serializers.CharField(write_only=True, required=True)

    class Meta:
        model = User
        fields = ['username', 'password', 'password2', 'email', 'phone_number', 'first_name', 'last_name', 'organization_name', 'organization_type']

    def validate(self, attrs):
        if attrs['password'] != attrs['password'].strip():
            raise serializers.ValidationError({"password": "Password cannot start or end with spaces."})
        if attrs['password'] != attrs['password2']:
            raise serializers.ValidationError({"password": "Password fields didn't match."})
        
        # Check if email is already taken
        email = attrs.get('email', '').strip()
        if email:
            existing_user = User.objects.filter(email__iexact=email).first()
            if not existing_user:
                # Also check if there is a legacy rejected user whose email matches rejected_*_<email>
                existing_user = User.objects.filter(email__iendswith=f"_{email}", approval_status='REJECTED').first()

            if existing_user:
                # If the existing user was previously rejected, allow them to re-register by updating their record
                if existing_user.role == 'ORG_ADMIN' and existing_user.approval_status == 'REJECTED':
                    attrs['existing_rejected_user'] = existing_user
                else:
                    raise serializers.ValidationError({"email": "A user with this email already exists."})

        # Check if username is already taken
        username = attrs.get('username', '').strip()
        if username:
            existing_rejected_user = attrs.get('existing_rejected_user')
            if existing_rejected_user:
                if User.objects.filter(username__iexact=username).exclude(id=existing_rejected_user.id).exists():
                    raise serializers.ValidationError({"username": "A user with that username already exists."})
            else:
                if User.objects.filter(username__iexact=username).exists():
                    raise serializers.ValidationError({"username": "A user with that username already exists."})
        
        attrs['username'] = username
        if email:
            attrs['email'] = email

        # Extract organization info (write-only fields)
        org_name = attrs.pop('organization_name')
        org_type = attrs.pop('organization_type')
        
        # Store organization details for later display
        attrs['requested_organization_name'] = org_name
        attrs['requested_organization_type'] = org_type
        
        # Try to find organization by name
        try:
            organization = Organization.objects.get(name__iexact=org_name)
            attrs['requested_organization'] = organization
        except Organization.DoesNotExist:
            # Store None - admin will assign organization during approval
            attrs['requested_organization'] = None
        
        return attrs

    def create(self, validated_data):
        existing_user = validated_data.pop('existing_rejected_user', None)
        
        # If they were rejected before, recycle and update their existing account
        if existing_user:
            existing_user.first_name = validated_data.get('first_name', existing_user.first_name)
            existing_user.last_name = validated_data.get('last_name', existing_user.last_name)
            existing_user.phone_number = validated_data.get('phone_number', existing_user.phone_number)
            existing_user.requested_organization_name = validated_data.get('requested_organization_name', '')
            existing_user.requested_organization_type = validated_data.get('requested_organization_type', '')
            existing_user.requested_organization = validated_data.get('requested_organization')
            existing_user.approval_status = 'PENDING'
            existing_user.rejection_reason = ''
            existing_user.approval_decided_at = None
            existing_user.approval_decided_by = None
            clean_email = validated_data.get('email', '')
            if clean_email:
                existing_user.email = clean_email
            new_username = validated_data.get('username')
            if new_username:
                existing_user.username = new_username
            existing_user.set_password(validated_data['password'])
            existing_user.save()
            return existing_user

        # Otherwise create a brand new user
        user = User.objects.create(
            username=validated_data['username'],
            email=validated_data.get('email', ''),
            phone_number=validated_data.get('phone_number', ''),
            first_name=validated_data.get('first_name', ''),
            last_name=validated_data.get('last_name', ''),
            role='ORG_ADMIN',
            approval_status='PENDING',  # Pending approval
            requested_organization=validated_data.get('requested_organization'),  # Can be None
            requested_organization_name=validated_data.get('requested_organization_name', ''),
            requested_organization_type=validated_data.get('requested_organization_type', '')
        )
        user.set_password(validated_data['password'])
        user.save()
        return user

# Admin Approval Serializer (for displaying pending requests)
class AdminApprovalSerializer(serializers.ModelSerializer):
    organization_name = serializers.SerializerMethodField()
    organization_type = serializers.SerializerMethodField()
    approval_decided_by_username = serializers.SerializerMethodField()
    approval_decided_at = serializers.SerializerMethodField()

    class Meta:
        model = User
        fields = [
            'id', 'username', 'email', 'first_name', 'last_name', 
            'phone_number', 'approval_status', 'requested_organization',
            'organization_name', 'organization_type', 'rejection_reason',
            'approval_requested_at', 'approval_decided_at', 'approval_decided_by',
            'approval_decided_by_username'
        ]
        read_only_fields = ['id', 'username', 'email', 'first_name', 'last_name', 'phone_number',
                           'approval_requested_at', 'approval_decided_by']
    
    def to_representation(self, instance):
        ret = super().to_representation(instance)
        import re
        if ret.get('email'):
            ret['email'] = re.sub(r'^rejected_[0-9a-fA-F]{8}_', '', ret['email'])
        if ret.get('username'):
            ret['username'] = re.sub(r'_rejected_[0-9a-fA-F]{8}$', '', ret['username'])
        return ret
    
    def get_organization_name(self, obj):
        current_name = None
        if obj.organization:
            current_name = obj.organization.name
        elif obj.requested_organization:
            current_name = obj.requested_organization.name
            
        requested_name = obj.requested_organization_name
        
        if requested_name:
            if current_name and current_name != requested_name:
                return f"{requested_name} (changed to {current_name})"
            return requested_name
            
        return current_name or 'Not assigned'
    
    def get_organization_type(self, obj):
        current_type = None
        if obj.organization:
            current_type = obj.organization.org_type
        elif obj.requested_organization:
            current_type = obj.requested_organization.org_type
            
        requested_type = obj.requested_organization_type
        
        if requested_type:
            if current_type and current_type != requested_type:
                return f"{requested_type} (changed to {current_type})"
            return requested_type
            
        return current_type or 'N/A'

    def get_approval_decided_by_username(self, obj):
        decider = obj.approval_decided_by
        
        # If approval_decided_by is not set, use the fallback logic for ORG_ADMIN
        if not decider:
            if obj.role == 'ORG_ADMIN' and obj.organization:
                # Find the oldest active admin in the same organization
                decider = User.objects.filter(
                    organization=obj.organization,
                    role='ORG_ADMIN'
                ).exclude(id=obj.id).order_by('date_joined').first()
        
        if decider:
            if decider.role == 'ORG_ADMIN':
                first = decider.first_name or ''
                last = decider.last_name or ''
                full_name = f"{first} {last}".strip()
                if not full_name:
                    full_name = decider.username
                return f"Org Admin ({full_name})"
            elif decider.role == 'ADMIN':
                return 'System Admin'
            else:
                return decider.username
                
        return 'System Admin'

    def get_approval_decided_at(self, obj):
        if obj.approval_decided_at:
            return obj.approval_decided_at
        # Fall back to date_joined for invited users
        return obj.date_joined

class SectionDetailSerializer(serializers.ModelSerializer):
    organization_name = serializers.SerializerMethodField()
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, allow_null=True)
    created_by_role = serializers.CharField(source='created_by.role', read_only=True, allow_null=True)
    
    def get_organization_name(self, obj):
        return obj.organization.name if obj.organization else None
    
    class Meta:
        model = Section
        fields = ['id', 'name', 'organization', 'organization_name', 'created_by', 'created_by_username', 'created_by_role']

# 2.5 Need Item Serializer with section detail
class NeedItemSerializer(serializers.ModelSerializer):
    section_detail = SectionDetailSerializer(source='section', read_only=True)
    quantity_received = serializers.IntegerField(read_only=True)
    quantity_confirmed = serializers.SerializerMethodField()
    created_at = serializers.DateTimeField(read_only=True)
    description = serializers.CharField(required=False, allow_blank=True)
    name = serializers.CharField(required=True, max_length=200)
    
    class Meta:
        model = NeedItem
        fields = [
            'id', 'section', 'section_detail', 'name', 'priority', 
            'quantity_required', 'quantity_received', 'quantity_confirmed', 'unit', 
            'description', 'created_at'
        ]

    def get_quantity_confirmed(self, obj):
        if hasattr(obj, 'quantity_confirmed'):
            return obj.quantity_confirmed
        from django.db.models import Sum
        result = obj.donations.filter(
            status__in=['CONFIRMED', 'FULFILLED']
        ).aggregate(total=Sum('quantity'))
        return result['total'] or 0

# 3. Section Serializer (Includes the needs inside it)
class SectionSerializer(serializers.ModelSerializer):
    needs = NeedItemSerializer(many=True, read_only=True)
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, allow_null=True)
    created_by_role = serializers.CharField(source='created_by.role', read_only=True, allow_null=True)

    class Meta:
        model = Section
        fields = ['id', 'organization', 'name', 'head_of_section', 'needs', 'created_by', 'created_by_username', 'created_by_role']

# 4. Organization Serializer (Includes sections inside it)
class OrganizationSerializer(serializers.ModelSerializer):
    sections = SectionSerializer(many=True, read_only=True)
    admins = serializers.SerializerMethodField()
    description = serializers.CharField(
        required=False,
        allow_blank=True,
        max_length=2000,
        error_messages={'max_length': 'Description cannot exceed 2000 characters.'},
    )

    class Meta:
        model = Organization
        fields = [
            'id', 'name', 'registration_number', 'address', 'district', 
            'org_type', 'description', 'phone', 'email_contact', 'website', 
            'established_year', 'admins', 'sections', 'latitude', 'longitude',
        ]
        
    def get_admins(self, obj):
        return [admin.username for admin in obj.admins.all()]

    def validate_name(self, value):
        """Check if organization name is unique"""
        queryset = Organization.objects.filter(name__iexact=value)
        # If updating, exclude the current object
        if self.instance:
            queryset = queryset.exclude(pk=self.instance.pk)
        if queryset.exists():
            raise serializers.ValidationError(f"Organization with name '{value}' already exists.")
        return value

# 5. Document Upload Serializer
class DocumentUploadSerializer(serializers.ModelSerializer):
    class Meta:
        model = DocumentUpload
        fields = '__all__'
        read_only_fields = ['uploaded_by', 'uploaded_at', 'status', 'ai_extracted_json']
    
    def validate_file(self, value):
        """
        Validate the uploaded file.
        """
        # Check if file exists
        if not value:
            raise serializers.ValidationError(
                "No file was uploaded. Please attach a PDF file."
            )
        
        # Check file extension
        if not value.name.lower().endswith('.pdf'):
            raise serializers.ValidationError(
                f"Invalid file type: '{value.name}'. Only PDF files are supported. "
                f"Please upload a file with .pdf extension."
            )
        
        # Check file size (max 10MB)
        max_size = 10 * 1024 * 1024  # 10MB in bytes
        if value.size > max_size:
            raise serializers.ValidationError(
                f"File too large: {value.size / (1024*1024):.1f}MB. "
                f"Maximum file size is 10MB. Please upload a smaller file."
            )
        
        # Check minimum file size (at least 1KB)
        min_size = 1024  # 1KB
        if value.size < min_size:
            raise serializers.ValidationError(
                "File too small. The PDF appears to be empty or corrupted. "
                "Please upload a valid PDF document."
            )
        
        return value
    
    def validate_organization(self, value):
        """
        Validate the organization exists.
        """
        if not value:
            raise serializers.ValidationError(
                "Organization is required. Please specify which organization this document belongs to."
            )
        return value

# 6. Donation Serializer
class NeedItemDetailSerializer(serializers.ModelSerializer):
    """Nested serializer for displaying need item details in donation responses"""
    class Meta:
        model = NeedItem
        fields = ['id', 'name', 'unit']

class DonationSerializer(serializers.ModelSerializer):
    need_item_detail = NeedItemDetailSerializer(source='need_item', read_only=True)
    confirmed_by_name = serializers.SerializerMethodField()
    confirmed_by_role = serializers.SerializerMethodField()
    cancelled_by_name = serializers.SerializerMethodField()
    cancelled_by_role = serializers.SerializerMethodField()
    received_by_name = serializers.SerializerMethodField()
    received_by_role = serializers.SerializerMethodField()
    
    class Meta:
        model = Donation
        fields = [
            'id', 'donor', 'need_item', 'need_item_detail', 'quantity', 'status', 
            'message', 'estimated_delivery_date', 'created_at', 'donor_type',
            'donor_name', 'donor_contact', 'donor_organization', 'donor_address',
            'donor_email', 'donor_phone', 'organization_name', 'organization_program',
            'organization_officer_name', 'organization_officer_designation',
            'organization_officer_contact', 'organization_email',
            'government_department', 'government_program',
            'government_officer_name', 'government_officer_designation',
            'government_officer_contact', 'government_email',
            'donation_letter_file',
            'confirmed_by_name', 'confirmed_by_role', 'cancelled_by_name', 'cancelled_by_role', 'cancellation_reason', 'cancelled_at',
            'received_by_name', 'received_by_role', 'received_at'
        ]
        read_only_fields = [
            'government_department', 'government_program',
            'government_officer_name', 'government_officer_designation',
            'government_officer_contact', 'government_email'
        ]

    def to_internal_value(self, data):
        data = data.copy() if hasattr(data, 'copy') else dict(data)
        if data.get('donor_type') == 'government':
            data['donor_type'] = 'organization'
        if 'government_department' in data and 'organization_name' not in data:
            data['organization_name'] = data['government_department']
        if 'government_program' in data and 'organization_program' not in data:
            data['organization_program'] = data['government_program']
        if 'government_officer_name' in data and 'organization_officer_name' not in data:
            data['organization_officer_name'] = data['government_officer_name']
        if 'government_officer_designation' in data and 'organization_officer_designation' not in data:
            data['organization_officer_designation'] = data['government_officer_designation']
        if 'government_officer_contact' in data and 'organization_officer_contact' not in data:
            data['organization_officer_contact'] = data['government_officer_contact']
        if 'government_email' in data and 'organization_email' not in data:
            data['organization_email'] = data['government_email']
        return super().to_internal_value(data)

    def validate(self, attrs):
        # When creating a new donation, validate required fields
        if not self.instance:
            if not attrs.get('estimated_delivery_date'):
                raise serializers.ValidationError({"estimated_delivery_date": "Estimated delivery date is required."})
            
            donor_type = attrs.get('donor_type', 'private')
            if donor_type == 'private':
                if not attrs.get('donor_name'):
                    raise serializers.ValidationError({"donor_name": "Full name is required."})
                if not attrs.get('donor_email'):
                    raise serializers.ValidationError({"donor_email": "Email address is required."})
                if not attrs.get('donor_phone'):
                    raise serializers.ValidationError({"donor_phone": "Contact number is required."})
                if not attrs.get('donor_address'):
                    raise serializers.ValidationError({"donor_address": "Address is required."})
                # Clear all organization fields so only private donor details are stored
                attrs['organization_name'] = ''
                attrs['organization_program'] = ''
                attrs['organization_officer_name'] = ''
                attrs['organization_officer_designation'] = ''
                attrs['organization_officer_contact'] = ''
                attrs['organization_email'] = ''
                attrs['government_department'] = ''
                attrs['government_program'] = ''
                attrs['government_officer_name'] = ''
                attrs['government_officer_designation'] = ''
                attrs['government_officer_contact'] = ''
                attrs['government_email'] = ''
            elif donor_type in ('organization', 'government'):
                if not attrs.get('organization_name'):
                    raise serializers.ValidationError({"organization_name": "Organization name is required."})
                if not attrs.get('organization_officer_name'):
                    raise serializers.ValidationError({"organization_officer_name": "Officer name is required."})
                if not attrs.get('organization_officer_designation'):
                    raise serializers.ValidationError({"organization_officer_designation": "Officer designation is required."})
                if not attrs.get('organization_officer_contact'):
                    raise serializers.ValidationError({"organization_officer_contact": "Officer contact number is required."})
                if not attrs.get('organization_email'):
                    raise serializers.ValidationError({"organization_email": "Email address is required."})
                # Clear all private donor fields so only organization details are stored
                attrs['donor_name'] = ''
                attrs['donor_email'] = ''
                attrs['donor_phone'] = ''
                attrs['donor_address'] = ''
                attrs['donor_contact'] = ''
                attrs['donor_organization'] = ''
        return super().validate(attrs)

    def get_confirmed_by_name(self, obj):
        if obj.confirmed_by:
            if obj.confirmed_by.first_name or obj.confirmed_by.last_name:
                return f"{obj.confirmed_by.first_name} {obj.confirmed_by.last_name}".strip()
            return obj.confirmed_by.username
        return None

    def get_confirmed_by_role(self, obj):
        if obj.confirmed_by:
            return getattr(obj.confirmed_by, 'role', None)
        return None

    def get_cancelled_by_name(self, obj):
        if obj.cancelled_by:
            if obj.cancelled_by.first_name or obj.cancelled_by.last_name:
                return f"{obj.cancelled_by.first_name} {obj.cancelled_by.last_name}".strip()
            return obj.cancelled_by.username
        return None

    def get_cancelled_by_role(self, obj):
        if obj.cancelled_by:
            return getattr(obj.cancelled_by, 'role', None)
        return None

    def get_received_by_name(self, obj):
        if obj.received_by:
            if obj.received_by.first_name or obj.received_by.last_name:
                return f"{obj.received_by.first_name} {obj.received_by.last_name}".strip()
            return obj.received_by.username
        return None

    def get_received_by_role(self, obj):
        if obj.received_by:
            return getattr(obj.received_by, 'role', None)
        return None


# 7. Notification Serializer
class NotificationSerializer(serializers.ModelSerializer):
    sender_username = serializers.CharField(source='sender.username', read_only=True, allow_null=True)

    class Meta:
        model = Notification
        fields = [
            'id', 'recipient', 'sender', 'sender_username', 'notification_type', 
            'title', 'message', 'action_url', 'is_read', 'created_at', 'read_at'
        ]
        read_only_fields = ['id', 'recipient', 'sender', 'sender_username', 'created_at', 'read_at']


# 8. NewsBroadcast Serializer
class NewsBroadcastSerializer(serializers.ModelSerializer):
    created_by_username = serializers.CharField(source='created_by.username', read_only=True, allow_null=True)
    imageUrl = serializers.SerializerMethodField()
    ctaText = serializers.CharField(source='cta_text', required=False, allow_blank=True)
    ctaLink = serializers.CharField(source='cta_link', required=False, allow_blank=True)
    sendEmail = serializers.BooleanField(source='send_email', required=False, default=True)
    showPopup = serializers.BooleanField(source='show_popup', required=False, default=True)
    isActive = serializers.BooleanField(source='is_active', required=False, default=True)
    createdAt = serializers.DateTimeField(source='created_at', read_only=True)
    createdBy = serializers.IntegerField(source='created_by.id', read_only=True, allow_null=True)
    emailsQueued = serializers.IntegerField(source='emails_queued', read_only=True)

    class Meta:
        model = NewsBroadcast
        fields = [
            'id', 'title', 'category', 'content', 'image', 'image_url', 'imageUrl',
            'cta_text', 'ctaText', 'cta_link', 'ctaLink', 'audience',
            'send_email', 'sendEmail', 'show_popup', 'showPopup',
            'is_active', 'isActive', 'emails_queued', 'emailsQueued',
            'created_at', 'createdAt', 'created_by', 'createdBy', 'created_by_username'
        ]
        read_only_fields = [
            'id', 'emails_queued', 'emailsQueued', 'created_at', 'createdAt',
            'created_by', 'createdBy', 'created_by_username'
        ]

    def get_imageUrl(self, obj):
        request = self.context.get('request')
        if obj.image:
            try:
                url = obj.image.url
                if request is not None:
                    return request.build_absolute_uri(url)
                return url
            except Exception:
                pass
        return obj.image_url or ''

    def to_internal_value(self, data):
        mutable = data.copy() if hasattr(data, 'copy') else dict(data)
        if 'imageUrl' in mutable and not mutable.get('image_url'):
            mutable['image_url'] = mutable.get('imageUrl', '')
        return super().to_internal_value(mutable)


# 9. CommunityIssueReport Serializer
class CommunityIssueReportSerializer(serializers.ModelSerializer):
    organization_name = serializers.CharField(source='organization.name', read_only=True)
    organization_district = serializers.CharField(source='organization.district', read_only=True)
    organization_type = serializers.CharField(source='organization.org_type', read_only=True)
    photo_url = serializers.SerializerMethodField()
    reported_by_username = serializers.CharField(source='reported_by.username', read_only=True, allow_null=True)
    reported_by_role = serializers.CharField(source='reported_by.role', read_only=True, allow_null=True)
    is_verified_donor_report = serializers.SerializerMethodField()
    reviewed_by_username = serializers.CharField(source='reviewed_by.username', read_only=True, allow_null=True)
    pledged_by_username = serializers.CharField(source='pledged_by.username', read_only=True, allow_null=True)
    pledged_by_name = serializers.SerializerMethodField()
    converted_need_name = serializers.CharField(source='converted_need_item.name', read_only=True, allow_null=True)
    expires_in_hours = serializers.SerializerMethodField()

    class Meta:
        model = CommunityIssueReport
        fields = [
            'id', 'reference_code', 'organization', 'organization_name',
            'organization_district', 'organization_type',
            'title', 'category', 'location_detail', 'message',
            'photo', 'photo_url',
            'reported_by', 'reported_by_username', 'reported_by_role', 'is_verified_donor_report',
            'reporter_name', 'reporter_contact', 'reporter_email',
            'status', 'review_notes', 'reviewed_by', 'reviewed_by_username', 'reviewed_at',
            'pledged_by', 'pledged_by_username', 'pledged_by_name', 'pledge_note', 'pledged_at',
            'converted_need_item', 'converted_need_name',
            'created_at', 'updated_at', 'resolved_at', 'expires_at', 'expires_in_hours',
        ]
        read_only_fields = [
            'id', 'reference_code', 'reported_by', 'status', 'review_notes',
            'reviewed_by', 'reviewed_at', 'pledged_by', 'pledge_note', 'pledged_at',
            'converted_need_item', 'created_at', 'updated_at', 'resolved_at', 'expires_at',
        ]

    def get_photo_url(self, obj):
        request = self.context.get('request')
        if obj.photo:
            try:
                url = obj.photo.url
                if request is not None:
                    return request.build_absolute_uri(url)
                return url
            except Exception:
                return ''
        return ''

    def get_is_verified_donor_report(self, obj):
        return bool(obj.reported_by_id and getattr(obj.reported_by, 'role', None) in ('DONOR', 'ORG_ADMIN', 'ADMIN'))

    def get_pledged_by_name(self, obj):
        if not obj.pledged_by:
            return None
        full = f"{obj.pledged_by.first_name} {obj.pledged_by.last_name}".strip()
        return full or obj.pledged_by.username

    def get_expires_in_hours(self, obj):
        if not obj.expires_at:
            return None
        from django.utils import timezone
        delta = obj.expires_at - timezone.now()
        hours = delta.total_seconds() / 3600.0
        return max(0, round(hours, 1))


class PlatformThemeSerializer(serializers.ModelSerializer):
    updated_by_username = serializers.CharField(
        source='updated_by.username',
        read_only=True,
        default=None,
    )

    class Meta:
        model = PlatformTheme
        fields = ['palette_id', 'custom_hex', 'updated_at', 'updated_by_username']
        read_only_fields = ['updated_at', 'updated_by_username']

    def validate_custom_hex(self, value):
        cleaned = (value or '').strip().lower()
        import re
        if not re.match(r'^#[0-9a-f]{6}$', cleaned):
            raise serializers.ValidationError(
                'Enter a valid 6-digit hex color code (e.g. #2563eb).'
            )
        return cleaned




