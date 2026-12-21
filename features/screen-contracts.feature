Feature: Screen contracts
  Capturing, saving, diffing and matching SAP screen contracts, plus the sap-gui-contracts CLI against the simulator.

  # From tests/gui/contract.spec.ts (21 tests)

  Scenario: records ids and types, and the caption of fixed-text controls - never the value of an input field
    When I run the internal case "contract:records ids and types, and the caption of fixed-text controls - never the value of an input field"
    Then the internal case passes

  Scenario: table and list cell positions are left out by default (they change with scrolling and data)
    When I run the internal case "contract:table and list cell positions are left out by default (they change with scrolling and data)"
    Then the internal case passes

  Scenario: custom ignore patterns
    When I run the internal case "contract:custom ignore patterns"
    Then the internal case passes

  Scenario: controls are sorted, so the saved file diffs cleanly in code review
    When I run the internal case "contract:controls are sorted, so the saved file diffs cleanly in code review"
    Then the internal case passes

  Scenario: save and load round-trip; the name cannot escape the folder
    When I run the internal case "contract:save and load round-trip; the name cannot escape the folder"
    Then the internal case passes

  Scenario: identical screens: no differences (negative control)
    When I run the internal case "contract:identical screens: no differences (negative control)"
    Then the internal case passes

  Scenario: a removed control is breaking
    When I run the internal case "contract:a removed control is breaking"
    Then the internal case passes

  Scenario: a retyped control is breaking
    When I run the internal case "contract:a retyped control is breaking"
    Then the internal case passes

  Scenario: an added control or a changed caption is not breaking, but is reported
    When I run the internal case "contract:an added control or a changed caption is not breaking, but is reported"
    Then the internal case passes

  Scenario: suggests where a removed control went: moved to another container, or renamed with the same caption
    When I run the internal case "contract:suggests where a removed control went: moved to another container, or renamed with the same caption"
    Then the internal case passes

  Scenario: without a baseline it fails and says how to create one - a missing contract is never a pass
    When I run the internal case "contract:without a baseline it fails and says how to create one - a missing contract is never a pass"
    Then the internal case passes

  Scenario: update mode writes the baseline; the next run matches it
    When I run the internal case "contract:update mode writes the baseline; the next run matches it"
    Then the internal case passes

  Scenario: a control that disappeared fails the assertion with what is gone and where it probably went
    When I run the internal case "contract:a control that disappeared fails the assertion with what is gone and where it probably went"
    Then the internal case passes

  Scenario: additions and changed captions pass by default and fail with strict: true
    When I run the internal case "contract:additions and changed captions pass by default and fail with strict: true"
    Then the internal case passes

  Scenario: table cell noise does not fail the contract
    When I run the internal case "contract:table cell noise does not fail the contract"
    Then the internal case passes

  Scenario: SAP_GUI_CONTRACTS_DIR / SAP_GUI_UPDATE_CONTRACTS are honoured
    When I run the internal case "contract:SAP_GUI_CONTRACTS_DIR / SAP_GUI_UPDATE_CONTRACTS are honoured"
    Then the internal case passes

  Scenario: the same two settings in a .env.<name> file count too (every setting comes through the shared config, not only the process environment)
    When I run the internal case "contract:the same two settings in a .env.<name> file count too (every setting comes through the shared config, not only the process environment)"
    Then the internal case passes

  Scenario: capture then check: matches; after editing the saved baseline to expect a control that is not there, check fails with exit 1
    When I run the internal case "contract:capture then check: matches; after editing the saved baseline to expect a control that is not there, check fails with exit 1"
    Then the internal case passes

  Scenario: check without a baseline says how to create one
    When I run the internal case "contract:check without a baseline says how to create one"
    Then the internal case passes

  Scenario: diff compares two files with no SAP at all
    When I run the internal case "contract:diff compares two files with no SAP at all"
    Then the internal case passes

  Scenario: without SAP_GUI_SIMULATOR on a non-Windows machine it refuses with an explanation instead of crashing
    When I run the internal case "contract:without SAP_GUI_SIMULATOR on a non-Windows machine it refuses with an explanation instead of crashing"
    Then the internal case passes
