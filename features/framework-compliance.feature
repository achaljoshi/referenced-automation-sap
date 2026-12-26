@regression
Feature: Framework compliance
  The configuration reference and the Windows documentation agree with the code (the old envDocs guard)

  # ---- `npm run test:sapgui` means a real SAP GUI ----

  # Points the real run at a remote desktop host that is not configured: it must fail for that reason. If the simulator were
  # still behind it, the samples would pass.
  Scenario: a run against the real SAP GUI does not fall back to the simulator
    When I run the real SAP GUI samples without any SAP to reach
    Then that run failed because the real transport had nothing to connect to

  # ---- .env.example lists exactly what the code reads (6 tests in the old envDocs spec) ----

  Scenario: the scanner finds the settings the code is known to read (a scan that finds nothing would pass everything)
    Given the repository files as committed
    Then the scanner finds the settings the code is known to read

  Scenario: every variable read by src/ or playwright.config.ts is listed
    Given the repository files as committed
    Then every variable read by src or playwright.config.ts is listed in .env.example

  Scenario: every variable listed is read by something (this repo, or a documented pass-through)
    Given the repository files as committed
    Then every variable listed in .env.example is read by something

  Scenario: a name is listed once
    Given the repository files as committed
    Then a name is listed once in .env.example

  Scenario: each pass-through name is still read by the library it comes from (when that library is installed)
    Given the repository files as committed
    Then each pass-through name is still read by the library it comes from

  Scenario: the committed environment files use only settings that exist (a typo such as SAP_GUI_CONECTION_NAME is silently ignored otherwise)
    Given the repository files as committed
    Then the committed environment files use only settings that exist

  # ---- each variable is explained (4 tests in the old envDocs spec) ----

  Scenario: the comment block above every variable says what it is for, valid values, default, required, secret, and where to find it
    Given the repository files as committed
    Then the comment block above every variable in .env.example is complete

  Scenario: secrets are marked "Secret: YES", say where they belong, and carry no value in the committed example
    Given the repository files as committed
    Then secrets in .env.example are marked, say where they belong, and carry no value

  Scenario: .env.qa.local.example (the secrets template) lists every secret of .env.example, and no live value
    Given the repository files as committed
    Then the secrets template lists every secret of .env.example, and no live value

  Scenario: the sections the reader looks for exist, in order
    Given the repository files as committed
    Then the sections of .env.example exist, in order

  # ---- the README table (3 tests in the old envDocs spec) ----

  Scenario: has a "Configuration reference" section with the columns name | purpose | default | required | secret
    Given the repository files as committed
    Then the README has a Configuration reference section with the promised columns

  Scenario: lists every variable of .env.example, and only those
    Given the repository files as committed
    Then the README table lists every variable of .env.example, and only those

  Scenario: its secret column agrees with .env.example
    Given the repository files as committed
    Then the README table secret column agrees with .env.example

  # ---- the worked example (features/examples/every-feature.feature) (3 tests in the old envDocs spec) ----

  Scenario: is skipped on a real SAP (it creates data) unless the simulator is on or SAP_RUN_TEMPLATES=true
    Given the repository files as committed
    Then the worked example is skipped on a real SAP unless the simulator is on or SAP_RUN_TEMPLATES is true

  Scenario: shows every feature it promises
    Given the repository files as committed
    Then the worked example shows every feature it promises

  Scenario: every setting it names is a documented one, and every setting it reads is named in its comments
    Given the repository files as committed
    Then every setting the worked example names is documented, and every setting it reads is named in its comments

  # ---- the Windows walk-through and the troubleshooting tables (5 tests in the old envDocs spec) ----

  Scenario: both documents walk through the first run in PowerShell, for both modes
    Given the repository files as committed
    Then both documents walk through the first run in PowerShell, for both modes

  Scenario: both troubleshooting tables carry the exact messages people saw
    Given the repository files as committed
    Then both troubleshooting tables carry the exact messages people saw

  Scenario: the messages quoted for the framework's own errors are really what the code says
    Given the repository files as committed
    Then the messages quoted for the framework own errors are really what the code says

  Scenario: the Java bridge README says what the build needs and what was verified
    Given the repository files as committed
    Then the Java bridge README says what the build needs and what was verified

  Scenario: the CHANGELOG records it under Unreleased
    Given the repository files as committed
    Then the CHANGELOG records it under Unreleased

  # ---- the scanner can fail (made-up sources) (3 tests in the old envDocs spec) ----

  Scenario: finds each way the code reads a variable
    Given the repository files as committed
    Then the scanner finds each way the code reads a variable

  Scenario: a variable the code reads that the example lacks is reported as missing; one the example lists that nothing reads, as unused
    Given the repository files as committed
    Then the scanner reports a missing variable as missing and an unused one as unused

  Scenario: the example parser takes active and commented variables, with the comment block above each, and ignores prose
    Given the repository files as committed
    Then the example parser takes active and commented variables, with the comment block above each, and ignores prose
