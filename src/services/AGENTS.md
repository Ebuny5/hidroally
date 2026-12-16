# Notification services

- Check-in delivery is disabled at LoggingReminderService, notification/audio gates and server sender; native startup cancels queued check-ins. Keep the worker guard in sync because it runs independently.

- NativePermissions owns user-requested notification/location permission prompts and phone settings recovery; background registration and location capture only check existing permission to prevent surprise launch prompts.
