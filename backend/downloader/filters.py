import django_filters

from .models import DownloadHistory


class DownloadHistoryFilter(django_filters.FilterSet):
    """Used for the normal-user /api/me/downloads/ endpoint — no user field here,
    ownership is applied separately in the view's get_queryset(), never via a
    client-supplied filter."""

    date_from = django_filters.DateFilter(field_name="created_at", lookup_expr="date__gte")
    date_to = django_filters.DateFilter(field_name="created_at", lookup_expr="date__lte")

    class Meta:
        model = DownloadHistory
        fields = ["platform", "status"]


class AdminDownloadHistoryFilter(DownloadHistoryFilter):
    """Admin-only variant: additionally filterable by owning user."""

    user = django_filters.NumberFilter(field_name="user_id")

    class Meta(DownloadHistoryFilter.Meta):
        fields = DownloadHistoryFilter.Meta.fields + ["user"]
