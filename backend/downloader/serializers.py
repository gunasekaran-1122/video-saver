from rest_framework import serializers

from .models import AppSettings, DownloadHistory


class DownloadHistorySerializer(serializers.ModelSerializer):
    class Meta:
        model = DownloadHistory
        fields = [
            "id", "file_name", "file_size", "file_size_bytes", "platform",
            "thumbnail_url", "status", "error_message", "created_at", "started_at", "completed_at",
        ]
        read_only_fields = fields


class AdminDownloadHistorySerializer(serializers.ModelSerializer):
    owner_username = serializers.SerializerMethodField()
    owner_id = serializers.IntegerField(source="user_id", read_only=True)

    class Meta:
        model = DownloadHistory
        fields = [
            "id", "owner_id", "owner_username", "file_name", "file_size", "file_size_bytes",
            "platform", "thumbnail_url", "status", "error_message", "created_at", "started_at", "completed_at",
        ]
        read_only_fields = fields

    def get_owner_username(self, obj):
        return obj.user.username if obj.user_id else "(legacy / unassigned)"


class AppSettingsSerializer(serializers.ModelSerializer):
    class Meta:
        model = AppSettings
        fields = ["default_quality", "theme"]
