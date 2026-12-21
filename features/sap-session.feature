@sapgui @regression
Feature: SAP sessions, connections, context and round-trip waiting
  Converted from tests/gui/connection.spec.ts, context.spec.ts, session.spec.ts, idle.spec.ts and the
  cross-test reuse specs (internal steps over FakeSapGui / the simulator and stand-in bridges).

  Scenario: SapConnection knows whether this machine can run real SAP GUI tests
    When I build SapConnections with no transport and with a sample-system transport
    Then the session lab flags "plainCanRun" and "plainExpected" are equal
    And the session lab flag "customCanRun" is true

  Scenario: SapConnection reconnects when the previous session has died
    When I acquire a connection twice, kill its session, and acquire again
    Then the session lab flag "sameSession" is true
    And the session lab number "madeAfterTwo" is 1
    And the session lab flag "differentSession" is true
    And the session lab number "madeAfterReconnect" is 2

  Scenario: SAP-aware context is read from the session and follows each screen change
    When I log on to the sample system for context tracking and open VA01 then enter OR
    Then the context after logon is the session manager on the sample system
    And the context in VA01 is program SAPMV45A screen 0101
    And the context after entering OR is VA01 screen 4001

  Scenario: A transaction without a known screen reports the code that was entered
    When I log on for context tracking and start transaction su3
    Then the session lab text "ctxTx" is "SU3"

  Scenario: SAP's own response time and round trips are carried through the context
    When I log on slowly for context tracking and open VA01
    Then the session lab number "ctxResponseMs" is 120
    And the context round trips are at least 2

  Scenario: Every journal step says which transaction it ran in
    When I log on for context tracking, open VA01 and set the order type
    Then the journal step for the order type ran in VA01 on SAPMV45A screen 0101

  Scenario: A failure says where SAP was, not just what was missing
    When I log on for context tracking, open VA01 and try to set a nonexistent field
    Then the session lab error matches "SAP is on transaction VA01, screen 0101, program SAPMV45A"

  Scenario: On failure the report gets a sap-context attachment
    When I log on for context tracking, open VA01 and attach failure diagnostics
    Then the session lab text "ctxAttachment" contains "transaction VA01, screen 0101, program SAPMV45A"
    And the session lab text "ctxAttachment" contains "system FAKE, client 100, user TESTUSER"

  Scenario: TrackContext false turns it off (no extra calls, no attribution)
    When I log on with context tracking off and open VA01
    Then the session lab flag "ctxUndefined" is true
    And the session lab flag "allStepsNoTx" is true

  Scenario: A transport that cannot report context does not break anything
    When I break context reporting on the sample transport, log on and open VA01
    Then the session lab text "ctxTx" is "SESSION_MANAGER"

  Scenario: Negative control: the same steps WITHOUT the session race the screen change and fail
    When I drive the raw sample transport through logon and immediately try to type the VA01 command
    Then the session lab text "errorCode" is "NOT_FOUND"

  Scenario: With the session, the identical sequence just works
    When I log on through the session and type the VA01 command
    Then the sample fake is on screen "va01Initial"

  Scenario: The session waits for a control that SAP renders late (table cells appear after the screen)
    When I log on through the session, open VA01, enter OR and fill the late-rendered material cell
    Then the session lab flag "cellExistedAtOnce" is false
    And the last sample call is setting text to "TG11"

  Scenario: The session does not return from a screen-changing step until SAP has settled
    When I log on through the session with a slow transition and immediately probe the raw transport
    Then the session lab flag "busyAfter" is false
    And the session lab flag "okcdExists" is true

  Scenario: Chained access (column width, scrollbar, row selection) is passed through and recorded
    When I log on through the session, open VA01, enter OR and use chained table access
    Then the last two sample calls are the chained width and row selection sets

  Scenario: NOT_FOUND diagnostics: nearest existing id, its children, and the status bar
    When I attach a short-timeout session to the sample system and set a nonexistent field
    Then the session lab flag "isNotFoundError" is true
    And the session lab text "nearestId" is "wnd[0]/usr"
    And the session lab error matches "txtRSYST-BNAME"
    And the session lab error matches "\"wnd\[0\]/usr/txtNO-SUCH-FIELD\" not found"

  Scenario: The password never reaches the logs (session)
    When I capture stdout while setting the logon password through the session
    Then the session lab text "capturedOutput" contains "[sap-gui] set text"
    And the session lab text "capturedOutput" contains "[REDACTED]"
    And the session lab text "capturedOutput" does not contain "hunter2-secret"

  Scenario: A transport failure that is not "not found" is not retried into a timeout
    When I close the session transport and try to set the user field
    Then the session lab error matches "bridge is closed|sap-gui"
    And the session lab text "transportErrorCode" is "BRIDGE_EXITED"

  Scenario: HealthCheck reflects the bridge
    When I check the session health before and after closing its transport
    Then the session lab flag "healthBefore" is true
    And the session lab flag "healthAfter" is false

  Scenario: Negative control: with the old Busy twice logic the step after Enter sees the PREVIOUS screen
    When I press Next on the lagging fake with round-trip waiting off
    Then the session lab text "windowText" is "Screen A"

  Scenario: By default the call returns only once the server has answered: the next step sees the new screen
    When I press Next on the lagging fake with default waiting and type on the next screen
    Then the session lab text "windowText" is "Screen B"
    And the session lab text "ctxProgram" is "PB"
    And the session lab text "ctxScreen" is "0200"
    And the session lab text "typedText" is "typed on the right screen"

  Scenario: An action that never reaches the server ends after the bounded quiet period, not at the step timeout
    When I press the local-only button on the lagging fake with a 120 ms round-trip wait
    Then the idle wait took at least 100 ms and under 1500 ms
    And the session lab text "windowText" is "Screen A"

  Scenario: On a SAP GUI that reports no RoundTrips counter, a changed screen is evidence enough
    When I press Next on a lagging fake that reports no round trips counter
    Then the session lab text "windowText" is "Screen B"

  Scenario: A transport that does not know the progress op still works (Busy alone, as before)
    When I press Next twice through a legacy transport that rejects the progress op
    Then the session lab text "windowText" is "Screen B"
    And the session lab number "progressRequests" is 1

  Scenario: A dead connection while reading progress is an error, not "unsupported"
    When I simulate session loss on the idle fake and press Next
    Then the session lab flag "causeIsTransportError" is true
    And the session lab text "causeCode" is "SESSION_LOST"
    And the idle failure took under 1000 ms

  Scenario: The stand-in bridge reports a RoundTrips counter that moves when the delayed answer arrives
    When I drive the stand-in bridge directly through a delayed logon
    Then the session lab flag "duringEqualsBefore" is true
    And the session lab flag "busyDuring" is false
    And the session lab number "roundTripsDelta" is 1
    And the session lab text "titleAfter" is "SAP Easy Access"

  Scenario: Negative control: without the round-trip wait, the step after Enter sees the logon screen (stand-in bridge)
    When I log on through the stand-in bridge with round-trip wait 0 ms
    Then the bridge title is not SAP Easy Access

  Scenario: With the round-trip wait, the step after Enter sees SAP Easy Access (stand-in bridge)
    When I log on through the stand-in bridge with round-trip wait 250 ms
    Then the session lab text "bridgeTitle" is "SAP Easy Access"

  Scenario: Nested run - per-test reuse gives every test its own connection (the reuse-test spec pair)
    When I run the nested per-test reuse spec pair
    Then the nested run passed the tests named "[\"first\", \"second\"]"

  Scenario: Nested run - per-worker reuse shares one connection across tests (the reuse-worker spec triple)
    When I run the nested per-worker reuse spec triple
    Then the nested run passed the tests named "[\"test 1 opens the connection, logs on and leaves SAP in a transaction\", \"test 2 reuses it: no new connection, already logged on, back at the start screen, clean diagnostics\", \"pop-up handlers from an earlier test do not leak into this one\"]"
