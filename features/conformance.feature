Feature: Simulator transport conformance
  Every transport must pass the same conformance suite; a broken transport is caught by the negative controls. All against the in-memory simulator and the stand-in bridge process - no real SAP GUI.

  # From tests/gui/conformance.spec.ts (14 tests)

  Scenario: the simulator, called directly
    When I run the internal case "conformance:the simulator, called directly"
    Then the internal case passes

  Scenario: the same simulator behind a real child process speaking the line protocol
    When I run the internal case "conformance:the same simulator behind a real child process speaking the line protocol"
    Then the internal case passes

  Scenario: --write is opt-in: without it nothing is typed; with it a Unicode value round-trips and the field is cleared
    When I run the internal case "conformance:--write is opt-in: without it nothing is typed; with it a Unicode value round-trips and the field is cleared"
    Then the internal case passes

  Scenario: --write is skipped, not failed, on a screen without a command field (the logon screen)
    When I run the internal case "conformance:--write is skipped, not failed, on a screen without a command field (the logon screen)"
    Then the internal case passes

  Scenario: busy that is not a boolean: the framework could never tell when SAP is idle
    When I run the internal case "conformance:busy that is not a boolean: the framework could never tell when SAP is idle"
    Then the internal case passes

  Scenario: a missing control reported with the wrong code: retries during screen changes would not happen
    When I run the internal case "conformance:a missing control reported with the wrong code: retries during screen changes would not happen"
    Then the internal case passes

  Scenario: exists that throws instead of answering false
    When I run the internal case "conformance:exists that throws instead of answering false"
    Then the internal case passes

  Scenario: replies mixed up between concurrent requests
    When I run the internal case "conformance:replies mixed up between concurrent requests"
    Then the internal case passes

  Scenario: chained access not supported
    When I run the internal case "conformance:chained access not supported"
    Then the internal case passes

  Scenario: a failure that is never reported (everything "succeeds")
    When I run the internal case "conformance:a failure that is never reported (everything \"succeeds\")"
    Then the internal case passes

  Scenario: text that loses non-ASCII characters on the way (a code-page problem)
    When I run the internal case "conformance:text that loses non-ASCII characters on the way (a code-page problem)"
    Then the internal case passes

  Scenario: no SAP session at all
    When I run the internal case "conformance:no SAP session at all"
    Then the internal case passes

  Scenario: a slow bridge is flagged (every step of every test pays this)
    When I run the internal case "conformance:a slow bridge is flagged (every step of every test pays this)"
    Then the internal case passes

  Scenario: says whether the transport conforms, distinguishing required failures from warnings
    When I run the internal case "conformance:says whether the transport conforms, distinguishing required failures from warnings"
    Then the internal case passes
