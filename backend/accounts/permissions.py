from rest_framework.permissions import BasePermission


class IsAdminRole(BasePermission):
    """
    Admin-only access. The role is always read from the authenticated user's
    Profile in the database (request.user.profile.is_admin) — never from any
    value the client sends in the request body, query params, or headers.
    """

    message = "Admin privileges are required for this action."

    def has_permission(self, request, view):
        user = request.user
        if not (user and user.is_authenticated):
            return False
        profile = getattr(user, "profile", None)
        return bool(profile and profile.is_admin)


class IsSelfOrAdmin(BasePermission):
    """Object-level check: the request's user must own the object, or be an admin."""

    def has_object_permission(self, request, view, obj):
        owner = getattr(obj, "user", obj)  # obj may be a User itself or something with .user
        profile = getattr(request.user, "profile", None)
        if profile and profile.is_admin:
            return True
        return owner == request.user
