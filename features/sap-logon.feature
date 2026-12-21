@sapgui @smoke
Feature: Logging on to SAP
  As a tester
  I want a clear answer when I log on
  So that a wrong or missing password is obvious and never hangs the run

  Background:
    Given SAP is showing the logon screen

  Scenario: A valid user logs on and reaches SAP Easy Access
    When I log on with:
      | client   | 100                    |
      | user     | {{env:SAP_USER}}       |
      | password | {{env:SAP_PASSWORD}}   |
      | language | EN                     |
    Then the command field is available
    And the screen title is "SAP Easy Access"

  Scenario: A wrong password is refused on the logon screen, with SAP's own message
    When I try to log on with:
      | client   | 100                    |
      | user     | {{env:SAP_USER}}       |
      | password | nope                   |
      | language | EN                     |
    Then the logon is refused with a message matching "still on the logon screen.*Name or password is incorrect"

  Scenario: A wrong password is a visible outcome, not a hang
    When I enter "100" in the field labelled "Client"
    And I enter "{{env:SAP_USER}}" in the field labelled "User"
    And I enter "wrong" in the field labelled "Password"
    And I press Enter
    Then the status bar shows "incorrect"

  Scenario: Missing credentials are refused before SAP is touched, and say where to put them
    When I try to log on with:
      | user     |  |
      | password |  |
    Then the logon is refused with a message matching "SAP_USER and SAP_PASSWORD must both be set.*\.env\.\w+\.local"
    And the logon screen is showing

  Scenario: The password is not in the failure message
    When I try to log on with:
      | client   | 100                    |
      | user     | {{env:SAP_USER}}       |
      | password | hunter2-secret         |
      | language | EN                     |
    Then the logon message does not contain "hunter2-secret"

  Scenario: Being logged on already, a second request to log on leaves SAP alone
    When I make sure I am logged on with:
      | client   | 100                    |
      | user     | {{env:SAP_USER}}       |
      | password | {{env:SAP_PASSWORD}}   |
      | language | EN                     |
    Then the screen title is "SAP Easy Access"
    When I make sure I am logged on with:
      | user     | ignored                |
      | password | ignored                |
    Then the screen title is "SAP Easy Access"

  Scenario: Logging off returns to the logon screen
    When I log on with:
      | client   | 100                    |
      | user     | {{env:SAP_USER}}       |
      | password | {{env:SAP_PASSWORD}}   |
      | language | EN                     |
    Then the screen title is "SAP Easy Access"
    When I log off
    Then the logon screen is showing

  Scenario: Multiple-logon pop-up: by default picks "continue without ending the other sessions" and presses Continue
    When I log on to a sample system that shows the multiple-logon pop-up
    Then the multiple-logon pop-up was answered by selecting the second option and pressing Continue

  Scenario: Multiple-logon pop-up: onMultipleLogon 'fail' stops with an explanation instead
    When I try to log on with multiple-logon handling set to fail
    Then the session lab error matches "pop-up after logon.*License Information.*SAP_MULTIPLE_LOGON=continue"

  Scenario: Multiple-logon pop-up: no pop-up, no extra steps
    When I log on to a sample system with no multiple-logon pop-up
    Then the session lab flag "anyPopupCalls" is false

  Scenario: DumpScreen lists controls with their technical ids, types and nesting
    When I dump the logon screen
    Then the screen dump ids contain "wnd[0]/usr/txtRSYST-BNAME"
    And the screen dump ids contain "wnd[0]/usr/pwdRSYST-BCODE"
    And the session lab text "dumpPasswordType" is "GuiPasswordField"
    And the session lab text "dumpText" contains "GuiTextField"
    And the session lab text "dumpText" matches "wnd\[0\]/usr/txtRSYST-BNAME"

  Scenario: DumpScreen: a different screen shows different controls
    When I log on and dump the Easy Access screen
    Then the screen dump ids contain "wnd[0]/tbar[0]/okcd"
    And the screen dump ids do not contain "wnd[0]/usr/pwdRSYST-BCODE"

  Scenario: DumpScreen is bounded: maxNodes stops a huge screen from flooding the console
    When I dump the logon screen with a node budget
    Then the session lab number "dumpCount" is 2

  Scenario: LoggedInSap logs on from the logon screen and is the same session as sap
    When I use the loggedInSap fixture
    Then the session lab flag "sameSession" is true
    And the session lab text "windowText" is "SAP Easy Access"

  Scenario: Sap alone is NOT logged on: a recording of the logon starts from the logon screen
    When I attach a fresh session to a new sample system without logging on
    Then the session lab flag "pwdExists" is true
    And the session lab flag "okcdExists" is false

  Scenario: LoggedInSap lets a recording made inside SAP run: its first step finds the command field
    When I use the loggedInSap fixture and open VA01
    Then the session lab text "windowText" is "Create Sales Order: Initial Screen"

  Scenario: The sapgui support test re-exports the package test, so its samples get loggedInSap from the framework
    Then the sapgui support test is the package sapGuiTest

  Scenario: An already logged-on session is left alone by loggedInSap: nothing is typed into SAP
    When I attach to a sample system where someone already logged on and make sure I am logged on
    Then the session lab text "windowText" is "SAP Easy Access"
    And the session lab number "callsAfter" is 0
