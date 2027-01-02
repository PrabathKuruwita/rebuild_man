#!/usr/bin/env python
import os
import django

os.environ.setdefault('DJANGO_SETTINGS_MODULE', 'config.settings')
django.setup()

from core.models import User

# Check for admin user
admin_user = User.objects.filter(role='ADMIN').first()
if admin_user:
    print(f"Admin user found: {admin_user.username}")
else:
    print("No admin user found.")
    print("Set DEFAULT_ADMIN_PASSWORD and run: python manage.py create_default_admin")
