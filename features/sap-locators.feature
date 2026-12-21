Feature: SAP locators, fallbacks and screen hints
  Locator behaviour, explicit reported fallback self-healing, and the screen description shown when a locator cannot find its control. All against FakeSapGui / the simulator.

  # From tests/gui/fallback.spec.ts (10 tests)

  Scenario: when the id is gone but the label is there, the test continues and the drift is recorded with the new id
    When I run the internal case "fallback:when the id is gone but the label is there, the test continues and the drift is recorded with the new id"
    Then the internal case passes

  Scenario: the drift reaches the report as an attachment (even though the test passed)
    When I run the internal case "fallback:the drift reaches the report as an attachment (even though the test passed)"
    Then the internal case passes

  Scenario: negative control: without a fallback the same step simply fails
    When I run the internal case "fallback:negative control: without a fallback the same step simply fails"
    Then the internal case passes

  Scenario: the primary id wins when it is there - no drift is recorded
    When I run the internal case "fallback:the primary id wins when it is there - no drift is recorded"
    Then the internal case passes

  Scenario: a slow screen is not a changed id: the primary gets a grace period before a fallback may be used
    When I run the internal case "fallback:a slow screen is not a changed id: the primary gets a grace period before a fallback may be used"
    Then the internal case passes

  Scenario: SAP_GUI_FALLBACKS=fail turns drift into a failure that names the id to put in the page object
    When I run the internal case "fallback:SAP_GUI_FALLBACKS=fail turns drift into a failure that names the id to put in the page object"
    Then the internal case passes

  Scenario: 'off' ignores fallbacks entirely
    When I run the internal case "fallback:'off' ignores fallbacks entirely"
    Then the internal case passes

  Scenario: an ambiguous fallback is not used (it would be a guess); the next alternate is tried
    When I run the internal case "fallback:an ambiguous fallback is not used (it would be a guess); the next alternate is tried"
    Then the internal case passes

  Scenario: works for reading and assertions too, not only fill
    When I run the internal case "fallback:works for reading and assertions too, not only fill"
    Then the internal case passes

  Scenario: resetDiagnostics clears the drift between tests
    When I run the internal case "fallback:resetDiagnostics clears the drift between tests"
    Then the internal case passes

  # From tests/gui/locator.spec.ts (24 tests)

  Scenario: by label, tooltip, text and type
    When I run the internal case "locator:by label, tooltip, text and type"
    Then the internal case passes

  Scenario: exact matches the whole text only
    When I run the internal case "locator:exact matches the whole text only"
    Then the internal case passes

  Scenario: strict: an ambiguous locator fails and says which controls matched
    When I run the internal case "locator:strict: an ambiguous locator fails and says which controls matched"
    Then the internal case passes

  Scenario: first / last / nth choose on purpose
    When I run the internal case "locator:first / last / nth choose on purpose"
    Then the internal case passes

  Scenario: not found: says what was looked for and how to see the screen
    When I run the internal case "locator:not found: says what was looked for and how to see the screen"
    Then the internal case passes

  Scenario: waits for a control that is not there yet
    When I run the internal case "locator:waits for a control that is not there yet"
    Then the internal case passes

  Scenario: a child locator is addressed relative to its parent
    When I run the internal case "locator:a child locator is addressed relative to its parent"
    Then the internal case passes

  Scenario: click: a button is pressed, a tab and radio button are selected, a checkbox is toggled
    When I run the internal case "locator:click: a button is pressed, a tab and radio button are selected, a checkbox is toggled"
    Then the internal case passes

  Scenario: click twice on a checkbox toggles back
    When I run the internal case "locator:click twice on a checkbox toggles back"
    Then the internal case passes

  Scenario: click on a control it cannot click explains what to do instead
    When I run the internal case "locator:click on a control it cannot click explains what to do instead"
    Then the internal case passes

  Scenario: fill: text into a field, an option into a drop-down, a tick into a checkbox
    When I run the internal case "locator:fill: text into a field, an option into a drop-down, a tick into a checkbox"
    Then the internal case passes

  Scenario: a drop-down lists its entries
    When I run the internal case "locator:a drop-down lists its entries"
    Then the internal case passes

  Scenario: fill: an invalid drop-down option says so
    When I run the internal case "locator:fill: an invalid drop-down option says so"
    Then the internal case passes

  Scenario: fill: a read-only field is refused before anything is typed
    When I run the internal case "locator:fill: a read-only field is refused before anything is typed"
    Then the internal case passes

  Scenario: fill: checkMaxLength refuses text longer than the field allows
    When I run the internal case "locator:fill: checkMaxLength refuses text longer than the field allows"
    Then the internal case passes

  Scenario: check / uncheck are idempotent
    When I run the internal case "locator:check / uncheck are idempotent"
    Then the internal case passes

  Scenario: a typed password is masked in the log
    When I run the internal case "locator:a typed password is masked in the log"
    Then the internal case passes

  Scenario: toHaveText waits for a field that appears late
    When I run the internal case "locator:toHaveText waits for a field that appears late"
    Then the internal case passes

  Scenario: toHaveText / toContainText / toBeEditable
    When I run the internal case "locator:toHaveText / toContainText / toBeEditable"
    Then the internal case passes

  Scenario: a failing assertion reports what was found
    When I run the internal case "locator:a failing assertion reports what was found"
    Then the internal case passes

  Scenario: .not.toExist passes for a control that is absent, and fails for one that is there
    When I run the internal case "locator:.not.toExist passes for a control that is absent, and fails for one that is there"
    Then the internal case passes

  Scenario: toBeChecked follows a change
    When I run the internal case "locator:toBeChecked follows a change"
    Then the internal case passes

  Scenario: toHaveStatusMessage waits for the message a server round trip produces
    When I run the internal case "locator:toHaveStatusMessage waits for the message a server round trip produces"
    Then the internal case passes

  Scenario: the sample logon fields are findable by label
    When I run the internal case "locator:the sample logon fields are findable by label"
    Then the internal case passes

  # From tests/gui/screenHints.spec.ts (14 tests)

  Scenario: getByText("Address", { exact: true }) on a screen that has "Addresses": the title, the status bar, the texts with ids, and the closest match
    When I run the internal case "screenHints:getByText(\"Address\", { exact: true }) on a screen that has \"Addresses\": the title, the status bar, the texts with ids, and the closest match"
    Then the internal case passes

  Scenario: every assertion on a locator that cannot find its control says what is on the screen
    When I run the internal case "screenHints:every assertion on a locator that cannot find its control says what is on the screen"
    Then the internal case passes

  Scenario: an id that is almost right: the closest ids are named
    When I run the internal case "screenHints:an id that is almost right: the closest ids are named"
    Then the internal case passes

  Scenario: a label locator names the labels that exist
    When I run the internal case "screenHints:a label locator names the labels that exist"
    Then the internal case passes

  Scenario: a pop-up in front is named, with its own texts and ids
    When I run the internal case "screenHints:a pop-up in front is named, with its own texts and ids"
    Then the internal case passes

  Scenario: never shows a password, and never lists what an input field holds
    When I run the internal case "screenHints:never shows a password, and never lists what an input field holds"
    Then the internal case passes

  Scenario: is bounded: at most 25 texts are listed, and the whole block has a size limit
    When I run the internal case "screenHints:is bounded: at most 25 texts are listed, and the whole block has a size limit"
    Then the internal case passes

  Scenario: is quick on a screen with many controls (the walk has a time budget)
    When I run the internal case "screenHints:is quick on a screen with many controls (the walk has a time budget)"
    Then the internal case passes

  Scenario: a control that is there passes with no screen walk, and a failing .not assertion (the control IS there) adds nothing
    When I run the internal case "screenHints:a control that is there passes with no screen walk, and a failing .not assertion (the control IS there) adds nothing"
    Then the internal case passes

  Scenario: a failing text comparison on a control that exists is not "missing": no screen listing
    When I run the internal case "screenHints:a failing text comparison on a control that exists is not \"missing\": no screen listing"
    Then the internal case passes

  Scenario: an action on a locator that matches nothing says the same (the message of the failed click / fill)
    When I run the internal case "screenHints:an action on a locator that matches nothing says the same (the message of the failed click / fill)"
    Then the internal case passes

  Scenario: keeps going when parts of the screen cannot be read: the failure message still comes through
    When I run the internal case "screenHints:keeps going when parts of the screen cannot be read: the failure message still comes through"
    Then the internal case passes

  Scenario: contains either way, case-insensitive, or a small edit distance (a typo, a plural)
    When I run the internal case "screenHints:contains either way, case-insensitive, or a small edit distance (a typo, a plural)"
    Then the internal case passes

  Scenario: edit distance stops early once it is over the limit
    When I run the internal case "screenHints:edit distance stops early once it is over the limit"
    Then the internal case passes
