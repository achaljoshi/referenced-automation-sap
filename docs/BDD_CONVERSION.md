# BDD conversion traceability — referenced-automation-sap

Phase 0 (2026-12-20), branch `muse/bdd-only`. One row per plain `*.spec.ts` under `tests/` at the Phase 0 baseline.
Categories per BDD_ONLY_CONVERSION_PLAN §2: A convert · B convert via internal steps · C meta/guard · D regenerate · E merge/delete (candidate — only after the line-by-line coverage check in that repo's phase).
`UNCERTAIN` in a row means the classification or approach genuinely needs a decision in that repo's phase — it is not a guess dressed up as a fact.

**Inventory: 47 plain specs, 4 existing feature files.** Category totals: A=5, B=37, C=1, D=4, E=0.

Existing features: `features/fiori-cart.feature`, `features/sap-logon.feature`, `features/sap-sales-order.feature`, `features/sap-test-data.feature`

| Spec | Cat | Existing feature coverage | Target feature / steps | Disposition |
|---|---|---|---|---|
| `tests/fioriPage.spec.ts` (56 lines) | A | Partial: fiori-cart.feature uses the helpers end-to-end against the live demo only | New features/fiori-helpers.feature | Convert |
| `tests/gui/behaviour.spec.ts` (235 lines) | B | None | New features/sap-session.feature (pop-ups, home(), grids/trees/tables) | Convert via internal SAP steps (src/gui/steps.ts) |
| `tests/gui/conformance.spec.ts` (150 lines) | B | None | New features/conformance.feature (simulator transport) | Convert via internal steps incl. negative-control harness steps |
| `tests/gui/connection.spec.ts` (32 lines) | B | None | Extend features/sap-session.feature | Convert via internal steps — UNCERTAIN: Test-count extraction found 0 test() calls — case generation is dynamic; confirm real count in Phase 2a |
| `tests/gui/context.spec.ts` (85 lines) | B | None | Extend features/sap-session.feature (transaction/program/screen context) | Convert via internal steps |
| `tests/gui/contract.spec.ts` (223 lines) | B | None | New features/screen-contracts.feature | Convert via internal steps |
| `tests/gui/converterAssertions.spec.ts` (264 lines) | B | None | New features/vbs-converter.feature; prerequisite: plan §5 converter change | Convert via internal steps after converter emits BDD |
| `tests/gui/converterSecrets.spec.ts` (165 lines) | B | None | Extend features/vbs-converter.feature (secret-field handling) | Convert via internal steps after converter emits BDD |
| `tests/gui/data-cleanup-off.spec.ts` (39 lines) | B | Partial: sap-test-data.feature covers data creation, not cleanup-off mode | Extend features/sap-test-data-lifecycle.feature | Convert via internal steps |
| `tests/gui/data-failure.spec.ts` (59 lines) | B | None | Extend features/sap-test-data-lifecycle.feature (cleanup failure surfacing) | Convert via internal steps |
| `tests/gui/data-fixture.spec.ts` (51 lines) | B | Partial: sap-test-data.feature adjacent | Extend features/sap-test-data-lifecycle.feature | Convert via internal steps |
| `tests/gui/data.spec.ts` (241 lines) | B | Partial: sap-test-data.feature covers unique/remembered data only | Extend features/sap-test-data.feature + sap-test-data-lifecycle | Convert via internal steps |
| `tests/gui/endToEnd.spec.ts` (112 lines) | D | N/A — generated-output guard | Drift guard for converter output: becomes a guard over generated FEATURES (plan D3) | Regenerate/re-point after converter emits BDD; do not hand-convert |
| `tests/gui/envDocs.spec.ts` (307 lines) | C | N/A — meta/guard | features/framework-compliance.feature (D1) | Convert to compliance feature (D1) |
| `tests/gui/fallback.spec.ts` (106 lines) | B | None | New features/sap-locators.feature (fallback/drift reporting) | Convert via internal steps |
| `tests/gui/generated/va01_create_order.spec.ts` (56 lines) | D | N/A — generated output | Regenerate via converted sap-vbs-to-playwright as feature | Regenerate; delete plain output |
| `tests/gui/generator.spec.ts` (171 lines) | B | None | Extend features/vbs-converter.feature (generator shape, CONSTANTS/LOCATORS) | Convert via internal steps after converter emits BDD; expected-output fixtures become features (D3) |
| `tests/gui/hardening.spec.ts` (421 lines) | B | None | New features/sap-hardening.feature (one-window/one-worker, evidence hygiene, security rules) | Convert via internal steps — UNCERTAIN: 421 lines / ~35 tests spanning many SAP-xx/SEC-xx rules — will split into several features; some rules are config guards bordering on C |
| `tests/gui/idle.spec.ts` (149 lines) | B | None | Extend features/sap-session.feature (round-trip waiting) | Convert via internal steps incl. real-child-process stand-in bridge steps |
| `tests/gui/insights-fixture.spec.ts` (41 lines) | B | None | Extend features/insights.feature | Convert via internal steps |
| `tests/gui/insights.spec.ts` (156 lines) | B | None | New features/insights.feature | Convert via internal steps |
| `tests/gui/javaBridge.spec.ts` (171 lines) | B | None | New features/sap-transports.feature (Java bridge, fake/stub only in npm test) | Convert via internal steps |
| `tests/gui/locator.spec.ts` (209 lines) | B | None | New features/sap-locators.feature | Convert via internal steps |
| `tests/gui/loggedInSap.spec.ts` (50 lines) | B | Partial: sap-logon.feature covers logon scenarios, not fixture reuse semantics | Extend features/sap-logon.feature (loggedInSap fixture behaviour) | Convert via internal steps — UNCERTAIN: Header scan flagged 'generated' wording — file is treated as a hand-written fixture spec, NOT converter output; confirm in Phase 2a |
| `tests/gui/logon.spec.ts` (68 lines) | B | Partial: sap-logon.feature covers basic logon/refusal | Extend features/sap-logon.feature (multiple-logon pop-up, screen dump) | Convert via internal steps |
| `tests/gui/logonGuard.spec.ts` (257 lines) | B | Partial: sap-logon.feature covers wrong-password refusal only | New features/sap-logon-protection.feature | Convert via internal steps |
| `tests/gui/memberPath.spec.ts` (78 lines) | B | None | Extend features/vbs-converter.feature (member-path parsing, bridge text) | Convert via internal steps |
| `tests/gui/noAssertion.spec.ts` (113 lines) | B | None | Extend features/vbs-converter.feature (no-assertion guard, --strict CLI) | Convert via internal steps after converter emits BDD |
| `tests/gui/pageobjects.spec.ts` (212 lines) | B | None | Extend features/vbs-converter.feature (page-object generation) | Convert via internal steps after converter emits BDD |
| `tests/gui/parser.spec.ts` (125 lines) | B | None | Extend features/vbs-converter.feature (parseVbs) | Convert via internal steps |
| `tests/gui/pool.spec.ts` (233 lines) | B | None | New features/sap-user-pool.feature | Convert via internal steps |
| `tests/gui/processTransport.spec.ts` (184 lines) | B | None | Extend features/sap-transports.feature (process transport) | Convert via internal steps |
| `tests/gui/recordingEncoding.spec.ts` (42 lines) | B | None | Extend features/vbs-converter.feature (recording encodings) | Convert via internal steps |
| `tests/gui/remoteSelection.spec.ts` (169 lines) | B | None | Extend features/sap-transports.feature (transport selection) | Convert via internal steps |
| `tests/gui/remoteTransport.spec.ts` (225 lines) | B | None | Extend features/sap-transports.feature (remote transport vs stand-in agent) | Convert via internal steps; real RDP stays out of npm test |
| `tests/gui/reuse-test.spec.ts` (21 lines) | B | None | Extend features/sap-session.feature (per-test reuse mode) | Convert via internal steps — UNCERTAIN: Test-count extraction found 0 test() calls — dynamic generation; confirm real count in Phase 2a |
| `tests/gui/reuse-worker.spec.ts` (35 lines) | B | None | Extend features/sap-session.feature (per-worker reuse mode) | Convert via internal steps — UNCERTAIN: Test-count extraction found 0 test() calls — dynamic generation; confirm real count in Phase 2a |
| `tests/gui/screenHints.spec.ts` (198 lines) | B | None | Extend features/sap-locators.feature (screen hints / closeness) | Convert via internal steps |
| `tests/gui/secrets.spec.ts` (89 lines) | B | None | New features/sap-secrets.feature (secret providers) | Convert via internal steps |
| `tests/gui/session.spec.ts` (121 lines) | B | None | Extend features/sap-session.feature (SapGuiSession waiting semantics) | Convert via internal steps |
| `tests/gui/steps.spec.ts` (309 lines) | B | N/A — tests the steps themselves | Self-testing scenarios for the reusable SAP step vocabulary | Convert via internal steps — UNCERTAIN: Same self-reference question as ui bddSteps: scenarios use the vocabulary under test; Phase 2a must pick the harness approach |
| `tests/gui/va01_create_order.spec.ts` (84 lines) | D | N/A — converter output (committed generated recording) | Regenerate via converted sap-vbs-to-playwright as feature | Regenerate; delete plain output |
| `tests/gui/va01_logged_on.spec.ts` (54 lines) | D | N/A — converter output (committed generated recording) | Regenerate via converted sap-vbs-to-playwright as feature | Regenerate; delete plain output |
| `tests/sapgui/01_connect_and_login.spec.ts` (18 lines) | A | Partial: sap-logon.feature covers the same logon behaviour on the simulator | Extend features/sap-logon.feature | Convert; E-check against sap-logon scenarios first |
| `tests/sapgui/02_open_transaction.spec.ts` (21 lines) | A | Partial: sap-sales-order.feature is adjacent (VA01/VA02, not generic transaction opening) | Extend features/sap-sales-order.feature / new sap-transactions scenarios | Convert |
| `tests/sapgui/03_create_sales_order.TEMPLATE.spec.ts` (50 lines) | A | Partial: sap-sales-order.feature covers create/read/cleanup | Becomes a feature template under features/examples/ | Convert to feature template (a BDD-only repo cannot ship a plain-spec template) |
| `tests/sapgui/04_example_every_feature.spec.ts` (112 lines) | A | None | Becomes worked-example features under features/examples/ | Convert to example features |

Notes: test counts were extracted statically; specs that generate cases dynamically report 0 extracted `test()` calls and are flagged in their row. No spec has been converted yet — this table is the Phase 0 deliverable and the checklist for this repo's conversion phase.
