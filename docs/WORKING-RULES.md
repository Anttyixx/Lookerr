# Working rules for building Lookerr

Read `SPEC.md` for what to build, `FEATURES.md` for scope and `DESIGN.md` for how it should look and move.

## Rules

- Work one build stage at a time, in the order in `SPEC.md`. Show a plan before starting a stage. Finish and test it before the next.
- Never hardcode anything about one server. Addresses, credentials, folders and profiles come from setup.
- API keys and passwords stay in the back end. Never send them to the browser or write them to logs.
- Check roles on the server for every request, not only in the interface.
- Before writing a connector, check that service's API documentation for the installed version. Feature names in `FEATURES.md` are descriptions, not endpoint names, and some rows were not checked against documentation.
- Never test deleting, removing, blocking or file changes against a real server without asking first. Use mocked responses or a test instance.
- Confirm before any action that deletes files.
- If one service is offline, the rest of the app keeps working and says which service is down.

## Using the mockup

`mockup/lookerr-mockup.html` is the reference for look and behavior, not a codebase to extend.

- Its CSS was built up in layers, so later rules override earlier ones. Don't port it line by line. Use the final values in `DESIGN.md`, or read computed styles from the running page.
- Rebuild it as components, with colors, sizes and timings as shared tokens.
- Everything in it is sample data. "Report problem" and "Play on Plex" do nothing.

## Interface checks

- Test at desktop width and at 390 px wide, and in Safari on an iPhone as well as Chrome.
- Respect the reduced motion setting.
- Animate only transform and opacity where possible.
- Let the browser handle scrolling. A custom scroll script was tried in the mockup and was laggy.
