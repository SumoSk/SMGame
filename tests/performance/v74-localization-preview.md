# SMCITY 7.4 localization preview

Branch-only preview; not ready to replace 7.3. First-run Thai/English picker, persisted preference, in-place language switching in Main menu, separate English dictionary, English welcome screen and initial main UI / construction labels. Existing simulation and save format remain unchanged. The English dictionary is partial: dynamic dialogs, tutorial, mayor stories, account flows, notifications, map labels and layout QA require more work. Unknown phrases intentionally retain Thai. No browser or save integration testing yet.

## Preview 17 audit
- Static checks: 182 active mayor events, 2,583 source fields; no untranslated Thai letters. 11 dynamic localization cases and a simulated text-node repeat-write/restore check passed.
- Added raw-source comparisons to owned UI fragments and road hints, plus protected save-name display. Renderer, simulation and storage logic unchanged.
- Real browser, live account/save and x20 profiling remain release gates; no claim of browser verification.
