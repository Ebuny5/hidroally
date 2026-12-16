# Notification services

- Check-in delivery is disabled at LoggingReminderService, notification/audio gates and server sender; native startup cancels queued check-ins. Keep the worker guard in sync because it runs independently.

- NativePermissions owns user-requested notification/location permission prompts and phone settings recovery; background registration and location capture only check existing permission to prevent surprise launch prompts.

- Spoken climate alerts use one Android channel per risk level, created in ensureNativeChannels before push registration; a channel's sound is fixed once created, so a changed recording needs a new channel id (and the matching server id). No check-in or reminder channel is created.
