# Notification services

- Check-in delivery is disabled at LoggingReminderService, notification/audio gates and server sender; native startup cancels queued check-ins. Keep the worker guard in sync because it runs independently.
