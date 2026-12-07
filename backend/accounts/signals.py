from django.conf import settings
from django.db.models.signals import post_save
from django.dispatch import receiver

from .models import Profile


@receiver(post_save, sender=settings.AUTH_USER_MODEL)
def ensure_profile(sender, instance, created, **kwargs):
    """
    Any User created outside RegisterView (e.g. `manage.py createsuperuser`,
    Django admin, a data migration) still gets a Profile row, so permission
    checks that read `user.profile` never blow up with a DoesNotExist.
    Superusers/staff are given the ADMIN role automatically.
    """
    if not created:
        return
    role = Profile.Role.ADMIN if (instance.is_staff or instance.is_superuser) else Profile.Role.USER
    Profile.objects.get_or_create(user=instance, defaults={"role": role})
