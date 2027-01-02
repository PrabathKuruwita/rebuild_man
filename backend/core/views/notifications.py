"""In-app notifications and news broadcasts."""
import logging

from django.contrib.auth import get_user_model
from django.utils import timezone

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.parsers import FormParser, JSONParser, MultiPartParser
from rest_framework.permissions import AllowAny, IsAuthenticated
from rest_framework.response import Response

from ..email_service import send_broadcast_emails_async
from ..models import NewsBroadcast, Notification
from ..permissions import IsSystemAdminUser
from ..serializers import NewsBroadcastSerializer, NotificationSerializer

logger = logging.getLogger(__name__)
User = get_user_model()


class NotificationViewSet(viewsets.ModelViewSet):
    serializer_class = NotificationSerializer
    permission_classes = [IsAuthenticated]
    pagination_class = None

    def get_queryset(self):
        return Notification.objects.filter(recipient=self.request.user).order_by('-created_at')

    def perform_create(self, serializer):
        serializer.save(recipient=self.request.user)

    @action(detail=True, methods=['post', 'patch'])
    def mark_as_read(self, request, pk=None):
        notification = self.get_object()
        if not notification.is_read:
            notification.is_read = True
            notification.read_at = timezone.now()
            notification.save()
        return Response({'status': 'notification marked as read'}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'])
    def mark_all_as_read(self, request):
        unread_notifications = Notification.objects.filter(recipient=request.user, is_read=False)
        unread_notifications.update(is_read=True, read_at=timezone.now())
        return Response({'status': 'all notifications marked as read'}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post', 'delete'])
    def clear_all(self, request):
        Notification.objects.filter(recipient=request.user).delete()
        return Response({'status': 'all notifications cleared'}, status=status.HTTP_200_OK)

    @action(detail=False, methods=['post'], permission_classes=[IsSystemAdminUser])
    def broadcast(self, request):
        audience = request.data.get('audience', 'ALL')
        title = request.data.get('title', '')
        message = request.data.get('message', '')

        if not title or not message:
            return Response({'error': 'Title and message are required'}, status=status.HTTP_400_BAD_REQUEST)

        users = User.objects.filter(is_active=True)
        if audience == 'ORG_ADMIN':
            users = users.filter(role='ORG_ADMIN')
        elif audience == 'DONOR':
            users = users.filter(role='DONOR')
        elif audience == 'ALL':
            users = users.filter(role__in=['ORG_ADMIN', 'DONOR'])
        else:
            return Response({'error': 'Invalid audience'}, status=status.HTTP_400_BAD_REQUEST)

        notifications = [
            Notification(
                recipient=user,
                sender=request.user,
                notification_type='SYSTEM_BROADCAST',
                title=title,
                message=message,
                action_url='#'
            ) for user in users
        ]

        Notification.objects.bulk_create(notifications)
        return Response({'status': f'Broadcast sent to {len(notifications)} users'}, status=status.HTTP_200_OK)


class NewsBroadcastViewSet(viewsets.ModelViewSet):
    queryset = NewsBroadcast.objects.select_related('created_by').all().order_by('-created_at')
    serializer_class = NewsBroadcastSerializer
    parser_classes = [MultiPartParser, FormParser, JSONParser]
    pagination_class = None

    def get_permissions(self):
        if self.action in ['latest_popup', 'latest_popup_underscore']:
            return [AllowAny()]
        return [IsSystemAdminUser()]

    def create(self, request, *args, **kwargs):
        serializer = self.get_serializer(data=request.data, context={'request': request})
        serializer.is_valid(raise_exception=True)
        broadcast = serializer.save(created_by=request.user)

        # Create in-app notifications for target audience so the bell menu also shows the news post
        try:
            audience = broadcast.audience or 'ALL'
            users_qs = User.objects.filter(is_active=True)
            if audience == 'ORG_ADMIN':
                users_qs = users_qs.filter(role='ORG_ADMIN')
            elif audience == 'DONOR':
                users_qs = users_qs.filter(role='DONOR')
            else:
                users_qs = users_qs.filter(role__in=['ORG_ADMIN', 'DONOR'])

            action_url = broadcast.cta_link if broadcast.cta_link else '/needs'
            notifications = [
                Notification(
                    recipient=u,
                    sender=request.user,
                    notification_type='SYSTEM_BROADCAST',
                    title=broadcast.title[:150],
                    message=broadcast.content,
                    action_url=action_url,
                )
                for u in users_qs
            ]
            if notifications:
                Notification.objects.bulk_create(notifications)
        except Exception as notif_err:
            logger.warning(f"[NewsBroadcast] Failed creating in-app notifications: {notif_err}")

        # Queue HTML emails to all registered donors if send_email is True
        emails_queued = 0
        if broadcast.send_email:
            donor_emails = list(
                User.objects.filter(is_active=True, role='DONOR')
                .exclude(email__isnull=True)
                .exclude(email__exact='')
                .values_list('email', flat=True)
                .distinct()
            )
            emails_queued = len(donor_emails)
            broadcast.emails_queued = emails_queued
            broadcast.save(update_fields=['emails_queued'])

            serialized_data = self.get_serializer(broadcast, context={'request': request}).data
            resolved_img = serialized_data.get('imageUrl', '') or broadcast.image_url

            send_broadcast_emails_async(
                recipient_emails=donor_emails,
                title=broadcast.title,
                category=broadcast.category,
                content=broadcast.content,
                image_url=resolved_img,
                cta_text=broadcast.cta_text,
                cta_link=broadcast.cta_link,
            )

        out_serializer = self.get_serializer(broadcast, context={'request': request})
        return Response(out_serializer.data, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['get'], url_path='latest-popup', permission_classes=[AllowAny])
    def latest_popup(self, request):
        latest = (
            NewsBroadcast.objects.filter(is_active=True, show_popup=True)
            .order_by('-created_at')
            .first()
        )
        if not latest:
            return Response(None, status=status.HTTP_200_OK)
        serializer = self.get_serializer(latest, context={'request': request})
        return Response(serializer.data, status=status.HTTP_200_OK)

    @action(detail=False, methods=['get'], url_path='latest_popup', permission_classes=[AllowAny])
    def latest_popup_underscore(self, request):
        return self.latest_popup(request)
