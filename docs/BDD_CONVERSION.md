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

Notes: test counts were extracted statically; specs that generate cases dynamically report 0 extracted `test()` calls and are flagged in their row.

## Phase 2a outcome (2026-12-21) — ALL 47 ROWS DONE

Baseline before conversion (finished run, this VM): **515 passed / 1 failed / 18 skipped of 534** — the 1 failure was the pre-existing `@live` fiori-cart scenario against SAP's live SAPUI5 demo (external network; excluded from `test:bdd`). Everything SAP GUI ran against the in-memory simulator / FakeSapGui and stand-in bridges — no real SAP GUI was involved. Final counts are in the phase report; the end state is zero plain `*.spec.ts` under `tests/` and only the `bdd` project in `playwright.config.ts`.

Per-spec outcomes (old tests → scenarios):
- fioriPage 6 → 6 `features/fiori-helpers.feature`
- behaviour 20 → 20 `sap-session-behaviour.feature`; connection 2 → 2, context 8 → 8, session 9 → 9, idle 9 → 9 `sap-session.feature`
- conformance 14 → 14 `conformance.feature`; contract 21 → 21 `screen-contracts.feature`
- converter group (converterAssertions 27, converterSecrets 19, generator 16, memberPath 11, noAssertion 11, pageobjects 25, parser 14, recordingEncoding 3, endToEnd 9) 135 → 138 `vbs-converter.feature` (9 adapted + 3 new feature-converter checks in endToEnd's share)
- data 18 → 18 `sap-test-data.feature`; data-cleanup-off 2, data-failure 6, data-fixture 3 → `sap-test-data-lifecycle.feature` (cross-test cases as nested-run scenarios)
- envDocs 24 → 24 `framework-compliance.feature`
- fallback 10 + locator 24 + screenHints 14 → 48 `sap-locators.feature`; hardening 35 → 35 `sap-hardening.feature`
- insights 17 + insights-fixture 2 → `insights.feature` (fixture case as a nested-run scenario)
- javaBridge 14 + processTransport 19 + remoteSelection 11 + remoteTransport 17 → `sap-transports.feature` (Java scenarios skip without a JDK, as the spec did)
- loggedInSap 5 → 5, logon 6 → 6 `sap-logon.feature`; logonGuard 18 → 18 `sap-logon-protection.feature`
- pool 17 → 17 `sap-user-pool.feature`; secrets 8 → 8 `sap-secrets.feature`
- steps.spec 13 → 13 `sap-steps-selftest.feature` via the nested-run harness (`features/steps/nested.ts` + `tests/support/runPlaywright.ts`, adapted from ui)
- Generated (D): `va01_create_order` + `va01_logged_on` regenerated as `features/generated/*.feature` by the converted converter (TODO count 0 in both; §5a proof: both run green on the simulator); `tests/gui/generated/va01_create_order.spec.ts` deleted; the generated pages file and data CSV stay under `tests/gui/generated/` as converter-output fixtures the pageobjects scenarios compare byte-for-byte
- sapgui samples: 01 → 1, 02 → 1 `features/sapgui-samples.feature`; 03 TEMPLATE → `features/examples/create-sales-order.template.feature`, 04 → `features/examples/every-feature.feature` (documentation-only; the config glob does not pick up `features/examples/`)

Decisions and corrections recorded during Phase 2a:
- **reuse-worker true count: 3 tests; reuse-test: 2; connection: 2** (the Phase 0 extraction reported 0 for the reuse files because they call the fixture-extended test from `countingTest.ts`). The reuse cases assert state shared *between* tests, so they became nested-run scenarios: the steps write the old spec bodies as nested specs, run them in a nested Playwright run, and assert on the named results — the counting assertions themselves still execute inside the nested specs.
- **loggedInSap verdict: hand-written B confirmed.** Its header's "generated" wording means generated tests may *use* the fixture; the file is a hand-written fixture spec (no converter header, no CONSTANTS/LOCATORS). Converted as B into `sap-logon.feature`.
- **Converter (§5a):** `sap-vbs-to-playwright` now emits `.feature` files in a new recorded-steps vocabulary (`registerRecordedSapSteps` in `src/gui/steps.ts`) — see `src/vbs/featureGenerator.ts`. `--page-objects` still writes the pages file and its test output is a feature (header records that page objects are generated for the step layer); `--data` writes the CSV as before and the feature becomes a Scenario Outline. Statements with no step equivalent become counted `# TODO(converter)` comments quoting the original — never silent drops. The `convertVbs` body/preamble API is unchanged (the wrong-password end-to-end scenario still executes generated body lines in-process).
- **Coverage turned into comments (named, not dropped):** in `features/examples/every-feature.feature`, the §5 diagnostics demo, §6/§9 `sap.evidence(...)` calls and the §9 cleanup callback body are comments (no "expect this step to fail", evidence or cleanup-registration step exists in the shared vocabulary; the cleanup flow itself is a running step in `features/steps/steps.ts`). In the 03 template feature, the `order.addItem(...)` table-cell fills and the `sap.onPopup(...)` handler registration are comments (no table-cell or handler-registration step exists). Sample 02's "title changed" assertion is approximated by the only nameable changed title on the simulator.
- **Config:** `playwright.config.ts` now replaces the factory projects with the single `bdd` project; the features glob is `features/*.feature` + `features/generated/*.feature`. `test:framework` runs the whole BDD suite (minus `@live`) with its min-executed gate re-based to `--min 500` (512 scenarios execute in that mode); `test:sapgui` selects `@sapgui` scenarios; `convert*` scripts write into `features/`.

## Phase 4 (2026-12-21) — family close-out (this repo)

- **CI stale comments fixed** in `.gitlab-ci.yml`: the header comment that cited the deleted `tests/fioriPage.spec.ts` now cites `features/fiori-helpers.feature`, and the test-job comment that cited `tests/gui/javaBridge.spec.ts` now cites the javaBridge scenarios in `features/sap-transports.feature`. The JDK skip-count wording (`skipped Nx: needs a JDK`) was kept unchanged, so the doc-guard needle that matches it still holds — verified by re-running the framework-compliance feature only: **24 passed, exit 0**.
- **CI audit gate**: the manual `audit` job now runs `automation-framework-audit --out audit-reports --fail-on high ${AUDIT_RUN_GATES:+--run}`. Run locally with the new flag: **exit 0 — 0 critical, 0 high, 4 medium, 2 low, 2 info**.
- **generatedTest check**: no `tests/support/generatedTest.ts` file exists in this repo and no `generatedTest` reference was found in `src/`, `tests/` or `features/` — nothing to clean.

## Feature relocation — Phase 1 (2026-12-31): sap is a utility repo again

Achal's architecture correction (2026-12-29): `utils`, `sap` and `sas` are utility
repos — functions plus plain unit tests — and BDD features live only in the consumer
repos (`api`, `ui`, `ui-api`), with SAP/SAS features in `ui-api` only. This phase
relocated sap; the plan is `FEATURE_RELOCATION_PLAN.md` and the Phase 0 classification
is `RELOCATION_MAP_sap.md` in the audit workspace. Branch: `muse/feature-relocation`.

**What was done**

- **Restored the 47 pre-conversion spec files** from `8b7da9d` (first parent of the
  PR #1 merge `f7184a6`) — the UNIT coverage (520 of the 529 scenario blocks) is
  these specs again. Adaptations to the code as it stands on main, none of them
  weakening an assertion: the shipped step vocabulary gained "the screen title does
  not contain" in `64faa53` (steps.spec's pinned list learned it); the converter CLI
  now writes `.feature` files — spec output was retired in the conversion — so the
  CLI tests in converterAssertions / endToEnd / noAssertion / pageobjects /
  recordingEncoding assert the feature output with the same strength, mirroring the
  adapted checks the BDD converter registry carried; envDocs' walk-through needles
  follow the docs as rewritten in the BDD era, and its scan set covers `tests/gui`
  instead of the deleted `features/`.
- **Drift guard ported.** The two byte-for-byte checks that lived only in
  `features/steps/converter.ts` (the committed generated example for
  va01_logged_on, and drift guard D3 for va01_create_order) are now plain tests in
  `tests/gui/generatedFeatures.spec.ts`; the artefacts moved from
  `features/generated/` to `tests/gui/generated/` (next to the generated pages/CSV),
  where no runner executes `.feature` files. Proven both ways: the spec passes as
  committed, and changing one word of the converter's generated header in
  `src/vbs/featureGenerator.ts` made both tests fail (change reverted).
- **BDD removed.** `features/` (25 feature files, 11 step files) deleted;
  `playwright.config.ts` runs the factory projects over `./tests` (no bdd project,
  no bddgen; `preserveOutput: 'always'` added, the ui-api fix for the Allure
  evidence-copy race); `playwright-bdd` removed from package.json and the lockfile.
  Scripts: `test` / `test:smoke` / `test:framework` run the plain specs with their
  min-executed gates (`test:framework` re-based 500 → 480; 503 execute);
  `test:bdd` and `test:regression` removed (nothing `@regression`-tagged remains,
  and the CI `regression` job went with them — it existed for the `@live`
  scenario); `convert*` write to `tests/sapgui` again; `scripts/try-simulator.js`
  restored to its pre-conversion form; `tests/support/runPlaywright.ts`
  (nested-run harness support) deleted as unused.
- **DROP set (per the Phase 0 map):** sap-sales-order and sapgui-samples (covered
  by ui-api's features), the two documentation examples, and **fiori-cart**
  (`@live`; dropped on Achal's call — the MOVE set was fiori-cart alone, so no
  scenarios moved to ui-api in this phase; the recursive-glob proof moves to
  Phase 2 with sas). sap-logon stayed UNIT (no ui-api logon smoke added).
- **`test:sapgui` repointed.** It now runs the restored plain specs
  (`playwright test tests/sapgui --grep @sapgui`) with the min-executed ≥ 1 guard
  kept, so it still fails when nothing ran (verified on this VM: all four specs
  skip — no Windows/SAP GUI — and the command exits 1). `scripts/test-sapgui.js`,
  which drove bddgen and the `@real-sap` BDD project, is deleted; the `@real-sap`
  scenarios are gone with the features, and real-SAP BDD coverage lives in ui-api
  (`sap-real-connection.feature` + its sapgui runner). `SAP_GUI_REAL` is read by
  nothing any more and was removed from `.env.example`, the README table and the
  guide. The plain samples also run on the simulator: `npm run try:simulator`
  passes 4/4.

**Final state (verified 2026-12-31, this VM)**

- 48 spec files (47 restored + `generatedFeatures.spec.ts`), **521 tests:
  503 passed / 0 failed / 18 skipped** in 2.7 min (the BDD suite took ~8.8 min).
  Skips: 14 × javaBridge (needs a JDK — none on this VM; the same 14 the BDD
  suite skipped), 2 × tests/sapgui samples (need Windows + a real SAP GUI),
  1 × 03 TEMPLATE (off until adapted, by design), 1 × 04 example (simulator-only;
  runs green under `try:simulator`). Everything SAP GUI ran against the in-memory
  simulator / FakeSapGui and stand-in bridges — no real SAP GUI was involved.
- Baseline for comparison: 25 feature files / 529 scenario blocks; last full BDD
  run 512 passed / 1 failed (the `@live` fiori-cart) / 14 skipped of 527.
- `tsc --noEmit` clean; `eslint` clean.
- Framework audit: **0 critical, 1 high, 3 medium, 3 low, 2 info**. The 1 high is
  `bdd-plain-spec` itself — 48 plain specs in a repo the rule still counts as
  BDD-only. That is expected until Phase 3 rescopes the rule to the three
  consumer repos; it is reported here, not accepted in `.framework-audit.json`.
  The sleep-promise accepts for the deleted `features/steps/internal-*.ts` files
  were replaced by accepts for the four restored spec files whose fakes sleep on
  purpose (a late bridge reply, idle detection, a stale heartbeat — elapsed time
  is the thing under test), matching the audit's 5 reported places exactly.
