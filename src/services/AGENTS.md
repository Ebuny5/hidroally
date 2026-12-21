# Notification services

- The server's hourly job is the only check-in sender; LoggingReminderService stays a facade and nothing is timed on the device — a second sender duplicated check-ins. isRetiredCheckIn (checkInPolicy.ts, public/sw.js and the server's deliveryRules.ts, kept in sync) blocks the old eight-hour and missed alerts at every display gate; isCheckInNotification mutes the voice for every check-in.

- NativePermissions owns user-requested notification/location permission prompts and phone settings recovery; background registration and location capture only check existing permission to prevent surprise launch prompts.

- Spoken climate alerts use one Android channel per risk level, created in ensureNativeChannels before push registration; a channel's sound is fixed once created, so a changed recording needs a new channel id (and the matching server id). Check-ins use the voiceless `reminder` channel.
