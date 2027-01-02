"""
Who may download uploaded files.

Photos in PUBLIC_FOLDERS are shown on public pages. Everything else (hospital
documents, donation letters) is private and only served through the API, which
checks who is asking.
"""
import mimetypes
import os
import posixpath

from django.conf import settings
from django.http import FileResponse, Http404
from django.views.static import serve
from rest_framework import serializers

# Python 3.12 only knows these when the server's own list has them, and small servers have no list
mimetypes.add_type('image/webp', '.webp')
mimetypes.add_type('image/avif', '.avif')

PUBLIC_FOLDERS = ('broadcast_images/', 'issue_reports/')

MAX_UPLOAD_SIZE = 10 * 1024 * 1024  # 10MB

# The first bytes of each file type, so a renamed web page is not accepted as a PDF
SIGNATURES = {
    '.pdf': b'%PDF-',
    '.png': b'\x89PNG\r\n\x1a\n',
    '.jpg': b'\xff\xd8\xff',
    '.jpeg': b'\xff\xd8\xff',
}


def public_media(request, path):
    """Serve public images only. Any other uploaded file does not exist here."""
    path = posixpath.normpath(path).lstrip('/')
    content_type = mimetypes.guess_type(path)[0] or ''
    if not path.startswith(PUBLIC_FOLDERS) or not content_type.startswith('image/'):
        raise Http404
    response = serve(request, path, document_root=settings.MEDIA_ROOT)
    # An image opened directly must never run scripts (SVG files can contain them)
    response['Content-Security-Policy'] = "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    response['X-Content-Type-Options'] = 'nosniff'
    return response


def private_file_response(field_file):
    """Send a private file as a download. Check permission before calling this."""
    if not field_file:
        raise Http404
    try:
        content = field_file.open('rb')
    except FileNotFoundError:
        raise Http404
    response = FileResponse(content, as_attachment=True, filename=os.path.basename(field_file.name))
    response['Cache-Control'] = 'private, no-store'
    response['X-Content-Type-Options'] = 'nosniff'
    return response


def check_file_content(upload, allowed_extensions):
    """Raise a validation error unless the content really is one of the allowed file types."""
    extension = os.path.splitext(upload.name)[1].lower()
    names = ', '.join(ext.lstrip('.').upper() for ext in allowed_extensions)
    if extension not in allowed_extensions:
        raise serializers.ValidationError(f'Only these file types are accepted: {names}.')
    upload.seek(0)
    start = upload.read(1024)
    upload.seek(0)
    signature = SIGNATURES[extension]
    # PDF readers accept a few bytes before the PDF header
    valid = signature in start if extension == '.pdf' else start.startswith(signature)
    if not valid:
        raise serializers.ValidationError(f'This file is not a valid {extension.lstrip(".").upper()} file.')
