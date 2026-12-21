@sapgui @regression
Feature: SAP test data lifecycle - cleanup off, cleanup failures and the data fixture
  Converted from tests/gui/data-cleanup-off.spec.ts, data-failure.spec.ts and data-fixture.spec.ts.
  The fixture-wiring cases assert state shared between tests, which one scenario cannot reproduce, so they run as
  nested Playwright runs (the old spec bodies, written to a temp folder) and the scenario asserts the nested results.

  Scenario: Nested run - with SAP_GUI_CLEANUP=off the test leaves its data for inspection (data-cleanup-off spec pair)
    When I run the nested cleanup-off fixture spec pair
    Then the nested run passed the tests named "[\"with SAP_GUI_CLEANUP=off the test leaves its data for inspection\", \"nothing was cleaned, but the audit list still names it as an orphan\"]"
    And the lifecycle audit list still names order 4711 as created

  Scenario: A failed cleanup fails the test, naming the orphan and why, and is annotated
    When I surface a failed cleanup in fail mode
    Then the session lab error matches "1 SAP object\(s\).*could not be cleaned up[\s\S]*SalesOrder 4711: locked by another user"
    And the cleanup annotation names the locked order

  Scenario: Warn mode records the cleanup annotation and lets the test pass
    When I surface a failed cleanup in warn mode
    Then the session lab list "annotations" equals "[{\"type\":\"sap-cleanup-failed\",\"description\":\"SalesOrder 4712: boom\"}]"

  Scenario: Nothing failed (cleaned, kept, or left on purpose) is not a cleanup failure
    When I surface only cleaned kept and created objects in fail mode
    Then the session lab error is not set
    And the session lab list "annotations" equals "[]"

  Scenario: Home failing is an error by default, and the connection is dropped so the next test starts fresh
    When I start from home with a session whose home fails, in "fail" mode
    Then the session lab error matches "could not return to the start screen before the test: wnd\[1\] is still open.*SAP_GUI_HOME_FAILURE=warn"
    And the session lab flag "dropped" is true

  Scenario: Home failing in warn mode logs it and lets the test run
    When I start from home with a session whose home fails, in "warn" mode
    Then the session lab error is not set

  Scenario: Nested run - with sapCleanupFailure warn a failing cleanup does not fail the test (data-failure wiring)
    When I run the nested lenient cleanup fixture spec
    Then the nested run passed every test

  Scenario: Nested run - a passing test and a failing test both get their cleanup (data-fixture spec triple)
    When I run the nested data fixture spec triple
    Then the nested run passed the tests named "[\"a passing test creates an order and registers its cleanup\", \"a FAILING test still gets its cleanup (expected to fail)\", \"both objects were cleaned, newest first-per-test, and the audit list says so\"]"
    And the lifecycle audit list shows both objects cleaned
