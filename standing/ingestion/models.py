from django.conf import settings
from django.db import models


class ImportBatch(models.Model):
    PENDING, RUNNING, SUCCESS, FAILED = "pending", "running", "success", "failed"
    STATUS_CHOICES = [(PENDING, "Pending"), (RUNNING, "Running"), (SUCCESS, "Success"), (FAILED, "Failed")]

    file = models.FileField(upload_to="imports/%Y/%m/", blank=True)
    file_name = models.CharField(max_length=255)
    import_tracker = models.BooleanField(default=True)
    import_ops = models.BooleanField(default=True)
    status = models.CharField(max_length=16, choices=STATUS_CHOICES, default=PENDING, db_index=True)
    progress = models.PositiveSmallIntegerField(default=0)
    message = models.CharField(max_length=255, blank=True)
    stats = models.JSONField(default=dict, blank=True)
    log = models.TextField(blank=True)
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.SET_NULL, null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)
    started_at = models.DateTimeField(null=True, blank=True)
    finished_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ["-created_at"]
        verbose_name_plural = "import batches"

    def __str__(self):
        return f"#{self.pk} {self.file_name} ({self.status})"
