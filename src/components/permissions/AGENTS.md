# Native permission setup

- Keep PermissionSetupFlow mounted inside the router; auto-open only on Home and support Settings review events, so navigation cannot lose the review listener.
- Use NativePermissions for explicit permission actions; skipping marks setup complete without granting access. Never time a check-in on the device from here.
- Keep optional hosted art with bundled SVG fallback, so missing images cannot block setup.
