from decouple import config
from django.contrib.auth import get_user_model
from django.contrib.auth.password_validation import validate_password
from django.core.exceptions import ValidationError
from django.core.management.base import BaseCommand

User = get_user_model()

DEFAULT_ADMIN_USERNAME = "admin"
DEFAULT_ADMIN_EMAIL = "admin@rebuild.local"


class Command(BaseCommand):
    help = """
    Create the first system admin account if it doesn't already exist.

    The password is read from the DEFAULT_ADMIN_PASSWORD environment variable.
    It is never stored in the code or printed. If the variable is not set,
    no account is created. An existing admin's password is never changed.
    """

    def handle(self, *args, **options):
        admin_user = User.objects.filter(username=DEFAULT_ADMIN_USERNAME).first()

        if admin_user:
            # Anyone can register the username "admin", so never promote a normal account.
            if not admin_user.is_superuser:
                self.stdout.write(self.style.ERROR(
                    f"The username '{DEFAULT_ADMIN_USERNAME}' belongs to a normal account. "
                    "It was not changed. Run: python manage.py createsuperuser"
                ))
                return
            if admin_user.role != "ADMIN":
                self.stdout.write(self.style.WARNING(
                    f"Admin account exists but has wrong role: {admin_user.role}"
                ))
                admin_user.role = "ADMIN"
                admin_user.save()
                self.stdout.write(self.style.SUCCESS("Fixed admin role to ADMIN"))
            else:
                self.stdout.write(self.style.WARNING(
                    f"Admin account '{DEFAULT_ADMIN_USERNAME}' already exists."
                ))
            return

        password = config("DEFAULT_ADMIN_PASSWORD", default="")
        if not password:
            self.stdout.write(self.style.WARNING(
                "No admin account was created because DEFAULT_ADMIN_PASSWORD is not set.\n"
                "Set it and run this command again, or run: python manage.py createsuperuser"
            ))
            return

        try:
            validate_password(password)
        except ValidationError as exc:
            self.stdout.write(self.style.ERROR(
                "No admin account was created. DEFAULT_ADMIN_PASSWORD is too weak: "
                + " ".join(exc.messages)
            ))
            return

        User.objects.create_superuser(
            username=DEFAULT_ADMIN_USERNAME,
            email=DEFAULT_ADMIN_EMAIL,
            password=password,
            role="ADMIN",
        )
        self.stdout.write(self.style.SUCCESS(
            f"Admin account '{DEFAULT_ADMIN_USERNAME}' created with the password from DEFAULT_ADMIN_PASSWORD."
        ))
