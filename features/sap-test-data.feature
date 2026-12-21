@sapgui @regression
Feature: Test data that is unique and fresh

  Scenario: A customer reference made up for this run is entered and read back
    Given I am logged on to SAP
    And I set the variable "reference" to "BDD-{{random:alnum(6)}}"
    When I open transaction "VA01"
    And I enter "OR" in the field labelled "Order Type"
    And I press Enter
    And I enter "1000" in the field labelled "Sold-To Party"
    And I enter "{{reference}}" in the field labelled "Customer Reference"
    Then the field labelled "Customer Reference" contains "{{reference}}"
    And the variable "reference" matches "BDD-[A-Za-z0-9]{6}"

  Scenario: A remembered order number is also a {{placeholder}} for later steps
    Given I am logged on to SAP
    When I open transaction "VA01"
    And I enter "OR" in the field labelled "Order Type"
    And I press Enter
    And I enter "1000" in the field labelled "Sold-To Party"
    And I click the toolbar button "Save"
    And the saved sales order is registered for cleanup as "order"
    Then the variable "order" matches "\d+"
    And the status bar shows "Order {{order}}"

  Scenario: Capturing reads the object number out of the status bar message and registers it
    When I capture the created order from the status bar with a capture group
    Then the session lab text "capturedId" is "4711"
    And the registry item is the captured order on the sample system

  Scenario: Capturing uses the whole match when the pattern has no group
    When I capture the created order from the status bar with a group-less pattern
    Then the session lab text "capturedId" is "4711"

  Scenario: A save that did not happen is an error that quotes what SAP actually said
    When I try to capture an order from an empty status bar
    Then the session lab error matches "expected the status bar to report a SalesOrder.*but it says: \"\(empty\)\""
    And the session lab number "registryCount" is 0

  Scenario: Cleanup runs newest first, and one failure does not stop the rest
    When I record three objects whose middle cleanup fails and run cleanup
    Then the session lab list "cleanupRan" equals "[\"D1\", \"O1\", \"C1\"]"
    And the session lab list "cleanupSummary" equals "[\"C1:cleaned\", \"O1:cleanup-failed\", \"D1:cleaned\"]"
    And the session lab text "o1Note" contains "locked by another user"

  Scenario: An object with no cleanup registered is reported as an orphan, not silently ignored
    When I record an object with no cleanup and run cleanup
    Then the session lab text "onlyStatus" is "cleanup-failed"
    And the session lab text "onlyNote" contains "no cleanup was registered"

  Scenario: Keep true is listed but never cleaned, and is not an orphan
    When I record a kept object with a cleanup and run cleanup
    Then the session lab flag "keptTouched" is false
    And the session lab text "keptStatus" is "kept"
    And the session lab number "keptOrphans" is 0

  Scenario: Cleanup gets the live session, so it can drive SAP
    When I record an object whose cleanup reads the live screen title
    Then the session lab text "cleanupSawTitle" contains "Create Standard Order"

  Scenario: A cleanup that times out is signalled and awaited: the next cleanup never starts while it is still running
    When I run a slow cleanup and a fast cleanup with a 60 ms cleanup timeout
    Then the session lab list "cleanupTimeline" equals "[\"slow:start\", \"slow:end\", \"fast:start\", \"fast:end\"]"
    And the session lab flag "slowSignalAborted" is true
    And the session lab list "cleanupSummary" equals "[\"F1:cleaned\", \"S1:cleanup-failed\"]"
    And the session lab text "s1Note" contains "took longer than 60ms"

  Scenario: A cleanup that will not stop even when asked blocks the rest: they are marked failed, not run concurrently
    When I run a stuck cleanup and a fast cleanup with a short grace period
    Then the session lab flag "fastRan" is false
    And the session lab text "fastStatus" is "cleanup-failed"
    And the session lab text "fastNote" contains "not attempted"
    And the session lab text "fastNote" contains "Stuck S1"
    And the session lab text "s1Note" contains "did not stop within 80ms"

  Scenario: A cleanup that throws is simply a failure; the next one still runs
    When I run a throwing cleanup and a succeeding cleanup
    Then the session lab list "cleanupSummary" equals "[\"A1:cleaned\", \"B1:cleanup-failed\"]"

  Scenario: Unique values carry the worker index and a random part, so two workers (or two runs) cannot collide
    When I make unique values with two worker indexes and fixed random sources
    Then the session lab text "uniqueAWorkerChar" is "7"
    And the session lab text "uniqueBWorkerChar" is "9"
    And the session lab text "uniqueATail" is "000"
    And the session lab flag "uniqueBTailDiffers" is true

  Scenario: Unique values differ every time, keep the prefix and respect the length
    When I make 200 unique customer values and a short unique value
    Then the session lab number "uniqueCount" is 200
    And the session lab flag "uniqueShapeOk" is true
    And the session lab number "shortUniqueLength" is 6

  Scenario: Unique values refuse when there is not enough room to be unique
    When I ask for a unique value with too little room
    Then the session lab error matches "too few to avoid collisions"

  Scenario: Data CLI gate: list --fail-on-orphans exits 1 while something is left, 0 when everything was cleaned
    When I run the data CLI list gate on a folder with a failed cleanup and on a clean folder
    Then the session lab number "gateFailStatus" is 1
    And the session lab text "gateFailStderr" contains "1 object(s) need cleaning by hand"
    And the session lab number "plainListStatus" is 0
    And the session lab number "gatePassStatus" is 0

  Scenario: Data CLI gate: --require-data: no data directory is exit 2 (the SAP tests did not run), not a pass
    When I run the data CLI orphans command on a missing folder with and without require-data
    Then the session lab number "legacyStatus" is 0
    And the session lab number "requiredStatus" is 2
    And the session lab text "requiredStderr" contains "did the SAP tests run"

  Scenario: Data CLI gate: a damaged list is exit 2 with a message, never a stack trace and never a quiet pass
    When I run the data CLI orphans command on a damaged list
    Then the session lab number "damagedStatus" is 2
    And the session lab text "damagedStderr" contains "created-1.jsonl line 2 is not valid JSON"
    And the session lab text "damagedStderr" does not contain "at JSON.parse"

  Scenario: Audit list: written by processes, read back together; orphans are the unfinished ones
    When I append created objects from two writers and read the audit list back
    Then the session lab list "auditIds" equals "[\"1\", \"2\", \"3\"]"
    And the session lab list "auditOrphans" equals "[\"2\"]"
    And the session lab text "auditText" contains "cleanup-failed"

  Scenario: Sap-gui-data orphans exits 1 and names what to clean; exits 0 when nothing is left
    When I run the data CLI orphans and list commands on failed and clean folders
    Then the session lab number "orphansBadStatus" is 1
    And the session lab text "orphansBadStdout" contains "4711"
    And the session lab number "orphansGoodStatus" is 0
    And the session lab number "listJsonLength" is 1
