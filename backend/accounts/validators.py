"""Custom password validation used by registration and password reset.

Django's built-in validators already cover minimum length, common passwords and
numeric-only passwords. This validator adds the explicit character-class rules
required by VideoSaver: upper case, lower case, digit and special character.
"""

import re

from django.core.exceptions import ValidationError
from django.utils.translation import gettext_lazy as _


class StrongPasswordValidator:
    """Require at least one upper, lower, digit and special character."""

    def validate(self, password, user=None):
        errors = []
        if not re.search(r"[A-Z]", password):
            errors.append(_("Password must contain at least one uppercase letter (A–Z)."))
        if not re.search(r"[a-z]", password):
            errors.append(_("Password must contain at least one lowercase letter (a–z)."))
        if not re.search(r"[0-9]", password):
            errors.append(_("Password must contain at least one number (0–9)."))
        if not re.search(r"[^A-Za-z0-9]", password):
            errors.append(_("Password must contain at least one special character (e.g. @, #, $, !)."))
        if errors:
            raise ValidationError(errors)

    def get_help_text(self):
        return _(
            "Your password must be at least 8 characters long and include an "
            "uppercase letter, a lowercase letter, a number and a special character."
        )
