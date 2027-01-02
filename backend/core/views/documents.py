"""Uploaded PDF documents and the needs the AI reads from them."""
import logging

from django.conf import settings
from django.db import transaction

from rest_framework import status, viewsets
from rest_framework.decorators import action
from rest_framework.response import Response

from ..files import private_file_response
from ..models import DocumentUpload
from ..permissions import IsAdminUser, ensure_can_manage_organization
from ..serializers import DocumentUploadSerializer

logger = logging.getLogger(__name__)


class DocumentUploadViewSet(viewsets.ModelViewSet):
    queryset = DocumentUpload.objects.order_by('-uploaded_at', '-id')
    serializer_class = DocumentUploadSerializer
    permission_classes = [IsAdminUser]

    def get_queryset(self):
        """ADMIN users see every document, ORG_ADMIN users only their own organization's"""
        queryset = super().get_queryset()
        if self.request.user.role == 'ADMIN':
            return queryset
        return queryset.filter(organization__admins=self.request.user)

    def create(self, request, *args, **kwargs):
        """
        Override create to provide helpful error messages for file upload issues.
        """
        # Check if file is in the request
        if 'file' not in request.FILES:
            return Response({
                'error': 'Missing file',
                'message': 'No file was uploaded in the request.',
                'help': {
                    'issue': 'You need to include a PDF file in your request.',
                    'solution': 'Make sure you are using multipart/form-data format.',
                    'examples': {
                        'curl': 'curl -X POST http://localhost:8000/api/documents/ -u username:password -F "organization=1" -F "file=@document.pdf"',
                        'python': 'requests.post(url, auth=(user, pass), files={"file": open("doc.pdf", "rb")}, data={"organization": 1})',
                        'postman': 'Body tab → select "form-data" → add key "file" with type "File"'
                    }
                }
            }, status=status.HTTP_400_BAD_REQUEST)

        # Check if organization is in the request
        if 'organization' not in request.data:
            return Response({
                'error': 'Missing organization',
                'message': 'Please specify which organization this document belongs to.',
                'help': {
                    'solution': 'Add "organization" field with the organization ID.',
                    'example_curl': 'curl ... -F "organization=1" -F "file=@document.pdf"',
                    'example_python': 'data = {"organization": 1}; requests.post(url, data=data, files=files)'
                }
            }, status=status.HTTP_400_BAD_REQUEST)

        # Check Content-Type header
        content_type = request.content_type
        if content_type and 'multipart/form-data' not in content_type:
            return Response({
                'error': 'Invalid Content-Type',
                'message': f'Received Content-Type: "{content_type}". For file uploads, you must use "multipart/form-data".',
                'help': {
                    'issue': 'You are using the wrong format to send files.',
                    'wrong_approaches': [
                        '❌ Don\'t use: Content-Type: application/json',
                        '❌ Don\'t use: Content-Type: application/pdf',
                        '❌ Don\'t send file path as string'
                    ],
                    'correct_approach': '✅ Use: Content-Type: multipart/form-data (set automatically)',
                    'how_to_fix': {
                        'curl': 'Use -F flag instead of -d or --data: curl -F "file=@document.pdf"',
                        'python_requests': 'Use files parameter, not json: requests.post(url, files={"file": open(...)}, data={...})',
                        'postman': 'Body tab → select "form-data" (not "raw" or "binary")',
                        'javascript': 'Use FormData: const form = new FormData(); form.append("file", file);'
                    }
                }
            }, status=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE)

        # Proceed with normal creation
        return super().create(request, *args, **kwargs)

    def perform_create(self, serializer):
        # Automatically set the uploaded_by field to the current user
        ensure_can_manage_organization(self.request.user, serializer.validated_data['organization'])
        serializer.save(uploaded_by=self.request.user)

    def perform_update(self, serializer):
        """An ORG_ADMIN cannot move a document into another organization"""
        if 'organization' in serializer.validated_data:
            ensure_can_manage_organization(self.request.user, serializer.validated_data['organization'])
        serializer.save()

    @action(detail=True, methods=['get'], url_path='file')
    def download(self, request, pk=None):
        """Download the PDF. get_object() only finds documents this admin may see."""
        return private_file_response(self.get_object().file)

    @action(detail=True, methods=['post'])
    def process_with_ai(self, request, pk=None):
        """
        Process the uploaded document with AI to extract need items.
        """
        from ..ai_service import get_document_processor

        document = self.get_object()

        # Check if already processed
        if document.status == 'PROCESSED':
            return Response({
                'message': 'Document already processed',
                'data': document.ai_extracted_json
            }, status=status.HTTP_200_OK)

        # Processing again would allow the same items to be created twice
        if document.status == 'APPROVED':
            return Response({
                'message': 'This document was already approved'
            }, status=status.HTTP_400_BAD_REQUEST)

        # Update status to pending
        document.status = 'PENDING'
        document.save()

        try:
            # Process the document
            processor = get_document_processor()
            result = processor.process_document(document)

            if result['status'] == 'success':
                # Save the extracted JSON
                document.ai_extracted_json = result
                document.status = 'PROCESSED'
                document.save()

                return Response({
                    'message': 'Document processed successfully',
                    'data': result
                }, status=status.HTTP_200_OK)
            else:
                document.status = 'FAILED'
                document.save()
                return Response({
                    'message': 'Processing failed',
                    'error': result.get('error')
                }, status=status.HTTP_400_BAD_REQUEST)

        except Exception as e:
            logger.exception("Document AI processing failed for document %s", document.id)
            document.status = 'FAILED'
            document.save()
            return Response({
                'message': 'Processing failed',
                'error': str(e) if settings.DEBUG else 'An unexpected error occurred while processing the document. Please try again.'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)

    @action(detail=True, methods=['post'])
    def approve_and_create_needs(self, request, pk=None):
        """
        Approve the AI-extracted data and create actual NeedItem entries.
        Only admins can approve.
        """
        from ..ai_service import get_document_processor

        document = self.get_object()

        # Check if user is admin
        if request.user.role not in ['ADMIN', 'ORG_ADMIN']:
            return Response({
                'message': 'Only admins can approve documents'
            }, status=status.HTTP_403_FORBIDDEN)

        # Check if document is processed
        if document.status != 'PROCESSED':
            return Response({
                'message': 'Document must be processed before approval'
            }, status=status.HTTP_400_BAD_REQUEST)

        try:
            processor = get_document_processor()
            # All or nothing: a failure must not leave half of the items behind
            with transaction.atomic():
                # Lock the document so two clicks cannot create the items twice
                document = DocumentUpload.objects.select_for_update().get(pk=document.pk)
                if document.status != 'PROCESSED':
                    return Response({
                        'message': 'This document was already approved'
                    }, status=status.HTTP_400_BAD_REQUEST)

                created_items = processor.create_needs_from_json(
                    document.ai_extracted_json,
                    document,
                    approved_by=request.user
                )
                if not created_items:
                    return Response({
                        'message': 'No need items were found in this document'
                    }, status=status.HTTP_400_BAD_REQUEST)

                # Update document status
                document.status = 'APPROVED'
                document.save()

            return Response({
                'message': f'Successfully created {len(created_items)} need items',
                'items_created': len(created_items)
            }, status=status.HTTP_201_CREATED)

        except Exception as e:
            logger.exception("Failed creating needs from document %s", document.id)
            return Response({
                'message': 'Failed to create needs',
                'error': str(e) if settings.DEBUG else 'An unexpected error occurred while creating needs. Please try again.'
            }, status=status.HTTP_500_INTERNAL_SERVER_ERROR)
