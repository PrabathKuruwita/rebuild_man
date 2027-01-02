#!/usr/bin/env python
"""Set a new password for the 'admin' account. You are asked to type it, so it is never stored in the code."""
import os
import sys
from getpass import getpass

import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from core.models import User

admin_user = User.objects.filter(username='admin').first()
if not admin_user:
    sys.exit("No admin user found!")

password = getpass(f"New password for {admin_user.username}: ")
if password != getpass("Type it again: "):
    sys.exit("The passwords do not match. Nothing was changed.")

try:
    validate_password(password, user=admin_user)
except ValidationError as exc:
    sys.exit("Password not accepted: " + " ".join(exc.messages))

admin_user.set_password(password)
admin_user.save()
print(f"Password updated for admin user: {admin_user.username}")
