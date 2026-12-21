@smoke
Feature: FioriPage helpers
  The byControlId and waitForUI5Ready helpers, against the local Fiori style fixture page
  (the old tests/fioriPage.spec.ts; no live demo - the live SAPUI5 demo is fiori-cart.feature)

  Scenario: byControlId matches on the logical id suffix, ignoring the UI5-generated prefix
    Given the Fiori style fixture page is open
    Then the control with logical id "addToCartBtn" is visible
    And the control with logical id "addToCartBtn" has DOM id "__component0---mainView--addToCartBtn"

  Scenario: byControlId is anchored on the "--" separator: "Btn" finds the control called Btn, not SaveBtn
    Given the Fiori style fixture page is open
    Then the control with logical id "Btn" has count 1
    And the control with logical id "Btn" has DOM id "__component0---mainView--Btn"
    And the control with logical id "SaveBtn" has DOM id "__component0---mainView--SaveBtn"

  Scenario: byControlId finds a control whose whole id is the logical id, and survives quotes in the id
    Given the Fiori style fixture page is open
    Then the control with logical id "standaloneBtn" has DOM id "standaloneBtn"
    And the control with logical id "odd\"id" has DOM id "__component0---mainView--odd\"id"
    And the control with logical id "tandaloneBtn" has count 0

  Scenario: waitForUI5Ready FAILS when a busy indicator never clears (it used to swallow that and report ready)
    Given a page with a busy indicator that never clears
    When I wait for UI5 to be ready with a timeout of 600 ms
    Then the UI5 ready wait fails with a busy indicator message mentioning "600ms"

  Scenario: waitForUI5Ready is ready at once on a page with no indicator at all, and ignores hidden ones
    Given a page with only a hidden block layer and nothing busy
    When I wait for UI5 to be ready with a timeout of 600 ms
    Then the UI5 ready wait succeeds

  Scenario: waitForUI5Ready waits out a transient busy indicator
    Given the Fiori style fixture page is open
    When I click the control with logical id "addToCartBtn"
    Then I wait for UI5 to be ready
    And the busy overlay is hidden
