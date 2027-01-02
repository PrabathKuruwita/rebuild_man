from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [
        ('core', '0031_alter_donation_donor_phone_and_more'),
    ]

    operations = [
        migrations.AddField(
            model_name='donation',
            name='submission_key',
            field=models.UUIDField(blank=True, editable=False, null=True),
        ),
        migrations.AddConstraint(
            model_name='donation',
            constraint=models.UniqueConstraint(fields=('donor', 'submission_key'), name='unique_pledge_submission'),
        ),
    ]
