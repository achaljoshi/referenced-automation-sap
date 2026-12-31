# Recordings

Drop SAP GUI Scripting recordings (`.vbs`) here, then convert them:

```bash
npm run build
npm run convert          # recordings/*.vbs  ->  tests/sapgui/*.feature
```

Add an assertion while you convert - `npm run convert -- --expect-text "Address" --expect-status "has been saved"` (also `--expect-title <regex>`) - and the converter picks the session fixture itself: a recording that contains the logon records `session: sap`, one made while logged on records `session: loggedInSap` and starts with `Given I am logged on to SAP` (`--fixture sap|loggedInSap|auto`). Windows walk-through, from setup to the first run: README, "Windows first run".

Review each generated feature (the header comments list anything that needs a human), then commit it.
**Do not commit the `.vbs` files if they contain a password** - the recorder writes whatever
you typed, in clear text. The converter never copies a password into the feature (its steps
read `{{env:SAP_PASSWORD}}`), but it cannot stop the original recording being committed.
