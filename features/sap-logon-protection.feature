@sapgui @regression
Feature: Logon protection - a rejected logon is not retried against SAP
  Converted from tests/gui/logonGuard.spec.ts (internal steps over the simulator; marker dirs are per-scenario temp folders).

  Scenario: The failure message keeps SAP's own status text and says what to check - without the password
    When I attempt a wrong logon in the qa environment for the guard message checks
    Then the session lab text "guardMessage" matches "still on the logon screen after sending Enter\. SAP's status bar says: \"Name or password is incorrect \(repeat logon\)\""
    And the session lab text "guardMessage" contains "user \"TESTUSER\" in client \"100\""
    And the session lab text "guardMessage" contains "SAP_USER, SAP_CLIENT and SAP_PASSWORD"
    And the session lab text "guardMessage" contains ".env.qa.local"
    And the session lab text "guardMessage" matches "special characters.*double quotes.*SAP_PASSWORD=\""
    And the session lab text "guardMessage" matches "user may be locked"
    And the session lab text "guardMessage" matches "WARNING: repeated wrong logons LOCK the SAP user\. Do NOT run the tests again until the credentials are fixed"
    And the session lab text "guardMessage" does not contain "Wr0ng-pa55#word"

  Scenario: The failure message mentions the cooldown and the marker file when it armed it, and says nothing about it when the protection is off
    When I attempt wrong logons with the guard armed and with the cooldown off
    Then the session lab text "armedMessage" contains "refuses to repeat the same logon for 15 minute(s)"
    And the session lab text "offMessage" does not contain "refuses to repeat"
    And the session lab text "offMessage" matches "Name or password is incorrect \(repeat logon\)"

  Scenario: A locked user is reported with SAP's text and also arms the cooldown
    When I attempt a wrong logon on a system that locks after one failure
    Then the session lab text "guardMessage" matches "status bar says: \"User TESTUSER is locked"
    And the session lab flag "sampleLocked" is true
    And the session lab text "markerStatus" matches "is locked"

  Scenario: IsLockRisk: rejected name/password and locked users (English and German texts), not other messages
    Then the lock-risk check classifies the sample statuses as in the original spec

  Scenario: The marker holds client, user, a salted fingerprint of the password and a time - and the password is nowhere in the file
    When I attempt a wrong logon and read the marker file the guard wrote
    Then the session lab text "markerClient" is "100"
    And the session lab text "markerUser" is "TESTUSER"
    And the session lab text "markerStatus" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab flag "markerAtOk" is true
    And the session lab text "markerSalt" matches "^[0-9a-f]{32}$"
    And the session lab text "markerFingerprint" matches "^[0-9a-f]{48}$"
    And the session lab text "markerText" does not contain "Wr0ng-pa55#word"
    And the session lab text "markerText" does not contain "pa55"
    And the session lab flag "secondSaltDiffers" is true
    And the session lab flag "secondFingerprintDiffers" is true

  Scenario: The marker is not under test-results - the default is .sap-state
    Then the default logon marker path is the .sap-state folder and is gitignored

  Scenario: The marker is not written for a pop-up after logon (password expired, already logged on): no lock risk
    When I fail logon on the multiple-logon pop-up with a good password
    Then the session lab error matches "pop-up after logon"
    And the session lab flag "markerExists" is false

  Scenario: A damaged marker protects nothing and breaks nothing
    When I damage the marker file and log on with good credentials
    Then the session lab text "windowText" is "SAP Easy Access"

  Scenario: The same client, user and password is refused at once - nothing is typed into SAP, the user is not counted again
    When I attempt the same wrong logon twice on fresh sessions of a locking system
    Then the session lab text "firstMessage" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab number "firstFailedLogons" is 1
    And the session lab flag "isCooldownError" is true
    And the session lab number "secondTouched" is 0
    And the session lab number "secondFailedLogons" is 0
    And the session lab flag "secondOnLogonScreen" is true

  Scenario: The cooldown refusal says what happened, when, and the three ways on - and never the password
    When I attempt a wrong logon and then repeat it to read the cooldown message
    Then the session lab text "guardMessage" contains "logon NOT attempted"
    And the session lab text "guardMessage" contains "repeated wrong logons LOCK the SAP user"
    And the cooldown message names the marker time and the delete-the-marker way on
    And the session lab text "guardMessage" matches "\"TESTUSER\" in client \"100\" failed: \"Name or password is incorrect"
    And the session lab text "guardMessage" matches "1\. fix the credentials .*changed password, user or client clears this stop by itself"
    And the session lab text "guardMessage" matches "3\. wait \d+ more minute\(s\) \(SAP_LOGON_FAILURE_COOLDOWN_MIN=15; 0 turns this protection off"
    And the session lab text "guardMessage" does not contain "Wr0ng-pa55#word"

  Scenario: EnsureLoggedIn (and so the loggedInSap fixture) is stopped by the cooldown too
    When I fail ensureLoggedIn and then try ensureLoggedIn on a fresh session
    Then the session lab flag "isCooldownError" is true
    And the session lab number "secondTouched" is 0

  Scenario: In the same session too: a retry on the logon screen that showed the error is refused
    When I retry a wrong logon in the same session that showed the error
    Then the session lab text "firstMessage" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab flag "isCooldownError" is true
    And the session lab flag "callsUnchanged" is true
    And the session lab number "failedLogons" is 1

  Scenario: A changed password clears the stop by itself, and a successful logon removes the marker
    When I fail a wrong logon and then log on with the right password
    Then the session lab flag "markerExistsAfterFail" is true
    And the session lab text "windowText" is "SAP Easy Access"
    And the session lab flag "markerExists" is false

  Scenario: A changed user or client is not stopped (and its own failure replaces the marker)
    When I fail a wrong logon and then try a different user and a different client
    Then both different-identity attempts really tried and were not cooldown refusals
    And the session lab text "finalMarkerClient" is "200"

  Scenario: The user name is compared case-insensitively (SAP user names are upper case)
    When I fail a wrong logon and retry with the user name in lower case
    Then the session lab flag "isCooldownError" is true

  Scenario: The cooldown ends after the cooldown, and deleting the marker ends it at once
    When I write an old logon failure marker and probe the cooldown directly
    Then the session lab text "cooldown15" is "none"
    And the session lab flag "remainingOver9Min" is true
    And the session lab text "triedMessage" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab flag "triedWasCooldown" is false
    And the session lab text "afterDeleteMessage" matches "Name or password is incorrect \(repeat logon\)"

  Scenario: SAP_LOGON_FAILURE_COOLDOWN_MIN sets the length; 0 turns the protection off
    When I exercise the cooldown-minutes environment setting
    Then the session lab text "offMessage" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab flag "markerExists" is false
    And the session lab text "secondMessage" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab flag "secondTouchedBool" is true
    And the session lab text "expiredMessage" matches "Name or password is incorrect \(repeat logon\)"
    And the session lab text "invalidMessage" matches "SAP_LOGON_FAILURE_COOLDOWN_MIN.*not a valid integer"

  Scenario: Negative control - without the protection a retry loop locks the user; with it the user is hit once
    When I run five wrong logons without protection and five with it
    Then the session lab flag "unprotectedLocked" is true
    And the session lab flag "protectedLocked" is false
    And the session lab number "protectedFailedLogons" is 1
