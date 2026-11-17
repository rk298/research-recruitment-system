from django.contrib import admin
from .models import CustomUser, Study, StudySession, Participant, Availability, Application, Allocation

# Register your models here.
admin.site.register(CustomUser)
admin.site.register(Study)
admin.site.register(StudySession)
admin.site.register(Participant)
admin.site.register(Availability)
admin.site.register(Application)
admin.site.register(Allocation)