# Contributing to referenced-automation-sap

The shared rules (tests with negative controls, no hard waits, no secrets, ADRs, review checklist, deprecation policy) are in
[`referenced-automation-utils/docs/governance/CONTRIBUTING.md`](../referenced-automation-utils/docs/governance/CONTRIBUTING.md).
Release and upgrade steps: [`RELEASING.md`](../referenced-automation-utils/docs/governance/RELEASING.md). Decisions: [`docs/adr`](../referenced-automation-utils/docs/adr/README.md).

## Before you push
```bash
npm run lint && npm run typecheck && npm test && npm run security
```
The tests run against a simulator; try them with `npm run try:simulator`. If you change the PowerShell or Java bridge, say plainly in the merge request that it has **not** been run against a real SAP GUI unless it has.

Update `CHANGELOG.md`. This repo is in the chain `utils` -> `api`/`ui` -> `sap` -> `ui-api`: repackage after a change and re-test `ui-api`.

## Utility repo: functions + unit tests (family rule, corrected 2026-12-29)

This repo is one of the three **utility repos** in the `referenced-automation-*` family
(`utils`, `sap`, `sas`): it ships functions (SAP GUI automation, the Fiori helpers, the
VBScript converter) that the consumer repos import. **BDD features live only in the
consumer repos** (`api`, `ui`, `ui-api`); SAP/SAS behaviour scenarios live in `ui-api`
(the `sap-*.feature` scenarios there, steps importing this package). This repo has no
`.feature` files and no playwright-bdd wiring. Its utility status is declared
explicitly (`"bddOnly": false` in `.framework-audit.json`).

- New tests for this repo's own functions are plain Playwright `*.spec.ts` unit specs
  under `tests/` (the model `utils` has always used). Do not add a `.feature` file here.
- A behaviour that a *consumer* would exercise end-to-end belongs as a scenario in
  `ui-api`, not as a spec here; a function's own contract belongs here as a unit spec.
- The step vocabulary in `src/gui/steps.ts` is library code for consumers' step layers;
  it stays, and `steps.spec.ts` pins its wording.
- The converter still generates `.feature` files - that is its product, for consumers.
  Its committed generated examples are guarded byte-for-byte by
  `tests/gui/generatedFeatures.spec.ts` against the artefacts in `tests/gui/generated/`.
- History: this repo was converted to BDD-only on 2026-12-21 and relocated back on
  2026-12-31; both are recorded in `docs/BDD_CONVERSION.md` (see the relocation
  addendum there).
