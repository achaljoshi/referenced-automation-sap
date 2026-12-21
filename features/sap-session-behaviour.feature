@sapgui @regression
Feature: SAP session behaviour - pop-ups, home, journal, evidence and rich controls
  Converted from tests/gui/behaviour.spec.ts (internal steps over FakeSapGui / the simulator).

  Scenario: A registered handler clears the pop-up before the next step, so the test never mentions it
    When I start the demo SAP where Continue raises the System Message pop-up
    And I register a pop-up handler "system message" for title "System Message" that presses the pop-up Continue button
    And I click Continue on the demo screen
    And I fill the City field with "Leeds" on the demo screen
    Then the session lab error is not set
    And the demo fake is on screen "main"
    And the last demo fake call is setting text to "Leeds"

  Scenario: Negative control: without a handler the same test is stuck behind the pop-up
    When I start the demo SAP where Continue raises the System Message pop-up
    And I click Continue on the demo screen
    And I fill the City field with "Leeds" on the demo screen
    Then the session lab error matches "no control matched label \"City\""

  Scenario: A handler only acts on the pop-up it was written for
    When I start the demo SAP where Continue raises the System Message pop-up
    And I register a pop-up handler "license" for the exact title "License"
    And I click Continue on the demo screen
    And I fill the City field with "x" on the demo screen
    Then the session lab error is set
    And the demo fake is on screen "popup"

  Scenario: A step aimed at the pop-up itself is never intercepted
    When I start the demo SAP where Continue raises the System Message pop-up
    And I register a counting catch-all pop-up handler
    And I click Continue on the demo screen
    Then the Maintenance text count on the demo screen is 0
    When I press the pop-up Continue button directly
    Then the session lab number "handlerRan" is 0
    And the demo fake is on screen "main"

  Scenario: Times 1 handles it once, then leaves later pop-ups to the test
    When I start the demo SAP where Continue raises the System Message pop-up
    And I register a pop-up handler "once" for title "System" with times 1
    And I click Continue on the demo screen
    And I fill the City field with "a" on the demo screen
    Then the session lab error is not set
    When I click Continue on the demo screen
    And I fill the City field with "b" on the demo screen
    Then the session lab error is set
    And the demo fake is on screen "popup"

  Scenario: The returned function removes the handler
    When I start the demo SAP where Continue raises the System Message pop-up
    And I register and immediately remove a pop-up handler for title "System"
    And I click Continue on the demo screen
    Then dismissing pop-ups on the demo session dismisses 0

  Scenario: Home cancels a modal window and returns to the start screen
    When I start the demo SAP where Continue raises the System Message pop-up
    And I click Continue on the demo screen
    Then the demo fake is on screen "popup"
    When I call home on the session
    Then the demo fake is on screen "main"

  Scenario: Home is a no-op on the logon screen (no command field to type in)
    When I start a session on the sample SAP system at the logon screen
    And I call home on the session
    Then the sample fake is on screen "logon"
    And the sample fake recorded no calls

  Scenario: HealthCheck is false once SAP is gone
    When I start a plain demo SAP session
    And I check the session health, close the fake, and check the health again
    Then the session lab flag "healthBefore" is true
    And the session lab flag "healthAfter" is false

  Scenario: The journal lists each step with its duration, and marks the one that failed with why
    When I start a plain demo SAP session
    And I fill City with Leeds, click Save, and try to click a nonexistent label on the demo screen
    Then the session lab text "journal" matches "ok\s+set text\s+wnd\[0\]\/usr\/txtCITY"
    And the session lab text "journal" matches "ok\s+press\s+wnd\[0\]\/usr\/btnSAVE"
    And the session lab flag "someStepOk" is true

  Scenario: A failed step is journaled FAIL with the reason
    When I start a plain demo SAP session
    And I try to set text on a nonexistent demo field
    Then the session lab text "journal" matches "FAIL\s+set text\s+wnd\[0\]\/usr\/txtNOPE.*not found"

  Scenario: The journal never contains a password
    When I start a plain demo SAP session
    And I fill the demo Password field with a secret
    Then the session lab text "journal" does not contain "hunter2-secret"

  Scenario: Evidence is a screenshot kept for the report; resetDiagnostics clears per-test state
    When I start a plain demo SAP session
    And I take evidence labelled "after search" on the demo session and then reset diagnostics
    Then the session lab flag "evidenceExists" is true
    And the session lab list "evidenceLabels" equals "[\"after search\"]"
    And the session lab number "evidenceAfterReset" is 0
    And the session lab number "stepsAfterReset" is 0

  Scenario: Evidence steps mode takes a screenshot after every step that changes the screen
    When I attach a steps-evidence session to the demo fake and do a non-round-trip fill and a round-trip Save click
    Then the session lab number "evidenceCount" is 1

  Scenario: On failure the report gets the journal, status bar text and a screenshot - and nothing on a pass
    When I start a plain demo SAP session
    And I attach diagnostics in "failure" mode for a passing and a failing outcome
    Then the session lab list "attachedPass" equals "[]"
    And the session lab list "attachedFail" equals "[\"sap-context\", \"sap-steps\", \"sap-status-bar\", \"sap-screenshot\"]"

  Scenario: SAP_GUI_EVIDENCE=off attaches nothing even on failure
    When I start a plain demo SAP session
    And I attach diagnostics in "off" mode for a passing and a failing outcome
    Then the session lab list "attachedFail" equals "[]"

  Scenario: Diagnostics never throw, even if SAP is gone (it must not mask the real failure)
    When I start a plain demo SAP session
    And I close the demo fake and attach diagnostics for a failure
    Then the session lab error is not set

  Scenario: Grid: read cells and rows, find a row, select, double-click
    When I start the grid tree table demo session
    And I read the demo grid cells and rows, find rows, select rows and double-click a cell
    Then the session lab number "gridRowCount" is 3
    And the session lab text "gridCell" is "Trading good 12"
    And the session lab list "gridRows" equals "[{\"MATNR\":\"TG11\"},{\"MATNR\":\"TG12\"},{\"MATNR\":\"TG13\"}]"
    And the session lab number "gridFind13" is 2
    And the session lab number "gridFindNope" is -1
    And the demo grid call names contain "selectedRows=0,2"
    And the demo grid call names contain "currentCellRow=1"
    And the demo grid call names contain "currentCellColumn=MATNR"
    And the demo grid call names contain "doubleClickCurrentCell="

  Scenario: Tree: expand, select, open a node and read its text
    When I start the grid tree table demo session
    And I expand, double-click and read the demo tree
    Then the session lab text "treeText" is "node 000002"
    And the session lab text "treeSelected" is "000002"
    And the session lab list "treeCallNames" equals "[\"expandNode\", \"doubleClickNode\", \"getNodeTextByKey\"]"

  Scenario: Table: a cell is addressed by field, column and row; scroll and selection use the recorder members
    When I start the grid tree table demo session
    And I fill a demo table cell, read its visible rows, scroll and select a row
    Then the first demo table call set the addressed cell to "5"
    And the session lab number "tableVisible" is 8
    And the session lab list "tableLastNames" equals "[\"verticalScrollbar.position\", \"getAbsoluteRow(3).selected\"]"
