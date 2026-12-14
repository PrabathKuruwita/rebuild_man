from django.core.management.base import BaseCommand
from core.models import CommunityIssueReport


class Command(BaseCommand):
    help = "Purge expired RESOLVED, REJECTED, or stale PENDING_REVIEW CommunityIssueReport records and delete their uploaded photos from disk."

    def handle(self, *args, **options):
        deleted_count = CommunityIssueReport.purge_expired()
        self.stdout.write(
            self.style.SUCCESS(
                f"Successfully purged {deleted_count} expired community issue report(s) and freed associated disk images."
            )
        )
