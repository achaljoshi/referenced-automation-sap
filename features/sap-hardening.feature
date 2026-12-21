Feature: SAP hardening rules
  One-window/one-worker guards, evidence hygiene, PowerShell bridge script protection, CI and CI-job guards, and the min-executed gate. Pure config/object guards are asserted on the config and objects themselves.

  # From tests/gui/hardening.spec.ts (35 tests)

  Scenario: the default (attach, real SAP) is one worker and no fully-parallel files
    When I run the internal case "hardening:the default (attach, real SAP) is one worker and no fully-parallel files"
    Then the internal case passes

  Scenario: WORKERS=4 is ignored in attach mode - with a log line that says so
    When I run the internal case "hardening:WORKERS=4 is ignored in attach mode - with a log line that says so"
    Then the internal case passes

  Scenario: WORKERS is honoured where every worker has its own SAP: the simulator, and mode=open
    When I run the internal case "hardening:WORKERS is honoured where every worker has its own SAP: the simulator, and mode=open"
    Then the internal case passes

  Scenario: the sap fixture refuses attach mode with more than one worker, saying what to do
    When I run the internal case "hardening:the sap fixture refuses attach mode with more than one worker, saying what to do"
    Then the internal case passes

  Scenario: ... but not where each worker owns its SAP: a custom transport, the simulator, mode=open
    When I run the internal case "hardening:... but not where each worker owns its SAP: a custom transport, the simulator, mode=open"
    Then the internal case passes

  Scenario: docs/ARCHITECTURE.md describes this (and no longer says one worker is merely "the default and the safe choice")
    When I run the internal case "hardening:docs/ARCHITECTURE.md describes this (and no longer says one worker is merely \"the default and the safe choice\")"
    Then the internal case passes

  Scenario: evidence is written under the configured results folder (not os.tmpdir()) ...
    When I run the internal case "hardening:evidence is written under the configured results folder (not os.tmpdir()) ..."
    Then the internal case passes

  Scenario: ... and the default is test-results/sap-evidence under the working directory
    When I run the internal case "hardening:... and the default is test-results/sap-evidence under the working directory"
    Then the internal case passes

  Scenario: falls back to the temp folder only when the results folder cannot be created
    When I run the internal case "hardening:falls back to the temp folder only when the results folder cannot be created"
    Then the internal case passes

  Scenario: requested evidence is attached and then DELETED
    When I run the internal case "hardening:requested evidence is attached and then DELETED"
    Then the internal case passes

  Scenario: the failure screenshot is attached and deleted too, and nothing is left in the folder
    When I run the internal case "hardening:the failure screenshot is attached and deleted too, and nothing is left in the folder"
    Then the internal case passes

  Scenario: evidence that was never attached (the fixture failed first) is deleted when the next test resets the session
    When I run the internal case "hardening:evidence that was never attached (the fixture failed first) is deleted when the next test resets the session"
    Then the internal case passes

  Scenario: by default the script is written to a temp file and run with Bypass (documented), and removed afterwards
    When I run the internal case "hardening:by default the script is written to a temp file and run with Bypass (documented), and removed afterwards"
    Then the internal case passes

  Scenario: SAP_GUI_POWERSHELL_SCRIPT_DIR: an approved copy is run as it is, and the machine policy is left alone (no Bypass)
    When I run the internal case "hardening:SAP_GUI_POWERSHELL_SCRIPT_DIR: an approved copy is run as it is, and the machine policy is left alone (no Bypass)"
    Then the internal case passes

  Scenario: a code-signed copy (signature block appended) is accepted
    When I run the internal case "hardening:a code-signed copy (signature block appended) is accepted"
    Then the internal case passes

  Scenario: a stale or edited copy is refused (a signed script that no longer matches what the framework sends commands to)
    When I run the internal case "hardening:a stale or edited copy is refused (a signed script that no longer matches what the framework sends commands to)"
    Then the internal case passes

  Scenario: code hidden after a fake signature marker is NOT ignored: the copy is refused
    When I run the internal case "hardening:code hidden after a fake signature marker is NOT ignored: the copy is refused"
    Then the internal case passes

  Scenario: a missing copy says how to create it
    When I run the internal case "hardening:a missing copy says how to create it"
    Then the internal case passes

  Scenario: both the protect and the unprotect script set the console encodings first (a mangled password counts as a failed logon)
    When I run the internal case "hardening:both the protect and the unprotect script set the console encodings first (a mangled password counts as a failed logon)"
    Then the internal case passes

  Scenario: toMatchScreenContract refuses to UPDATE a baseline when CI is set (env and option)
    When I run the internal case "hardening:toMatchScreenContract refuses to UPDATE a baseline when CI is set (env and option)"
    Then the internal case passes

  Scenario: negative control: outside CI the same update writes the baseline; CI=false counts as not CI
    When I run the internal case "hardening:negative control: outside CI the same update writes the baseline; CI=false counts as not CI"
    Then the internal case passes

  Scenario: fill: with checkMaxLength on, a value SAP silently cut short or discarded is an error naming what the field holds
    When I run the internal case "hardening:fill: with checkMaxLength on, a value SAP silently cut short or discarded is an error naming what the field holds"
    Then the internal case passes

  Scenario: negative control: without checkMaxLength nothing is read back (the documented trade-off), and an accepted value passes
    When I run the internal case "hardening:negative control: without checkMaxLength nothing is read back (the documented trade-off), and an accepted value passes"
    Then the internal case passes

  Scenario: fill: reformatting by SAP (case, leading zeros) is not a failure, and a password is never read back
    When I run the internal case "hardening:fill: reformatting by SAP (case, leading zeros) is not a failure, and a password is never read back"
    Then the internal case passes

  Scenario: home() re-checks for a pop-up after /n: one still in front means the session is NOT home, and it says what to do
    When I run the internal case "hardening:home() re-checks for a pop-up after /n: one still in front means the session is NOT home, and it says what to do"
    Then the internal case passes

  Scenario: ... a registered pop-up handler answers it, and home() then completes
    When I run the internal case "hardening:... a registered pop-up handler answers it, and home() then completes"
    Then the internal case passes

  Scenario: negative control: nothing in front after /n, home() is fine
    When I run the internal case "hardening:negative control: nothing in front after /n, home() is fine"
    Then the internal case passes

  Scenario: test:smoke and test:framework generate the features first and fail when too few tests executed
    When I run the internal case "hardening:test:smoke and test:framework generate the features first and fail when too few tests executed"
    Then the internal case passes

  Scenario: the build job type-checks (tests and steps, not just src)
    When I run the internal case "hardening:the build job type-checks (tests and steps, not just src)"
    Then the internal case passes

  Scenario: the Allure pages job needs Java: it checks for it and for results, and publishes only when both exist
    When I run the internal case "hardening:the Allure pages job needs Java: it checks for it and for results, and publishes only when both exist"
    Then the internal case passes

  Scenario: a conformance job exists as a manual/scheduled template, allowed to fail, and marked NOT VERIFIED - and the CLI it runs exists
    When I run the internal case "hardening:a conformance job exists as a manual/scheduled template, allowed to fail, and marked NOT VERIFIED - and the CLI it runs exists"
    Then the internal case passes

  Scenario: the main test job says where the JDK skip count shows up
    When I run the internal case "hardening:the main test job says where the JDK skip count shows up"
    Then the internal case passes

  Scenario: passes with enough executed tests and prints the skip reasons with their counts
    When I run the internal case "hardening:passes with enough executed tests and prints the skip reasons with their counts"
    Then the internal case passes

  Scenario: fails an all-skipped run (Playwright itself exits 0 for it)
    When I run the internal case "hardening:fails an all-skipped run (Playwright itself exits 0 for it)"
    Then the internal case passes

  Scenario: fails when a test failed, and exits 2 without a report
    When I run the internal case "hardening:fails when a test failed, and exits 2 without a report"
    Then the internal case passes
