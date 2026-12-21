@sapgui @smoke
Feature: SAP GUI samples
  The repo's shipped getting-started samples as features (the old tests/sapgui/01_connect_and_login.spec.ts
  and tests/sapgui/02_open_transaction.spec.ts). They mirror the samples even where an existing feature
  covers the same behaviour: sap-logon.feature also proves a valid logon reaches SAP Easy Access, and
  sap-sales-order.feature also opens transactions - these scenarios are the samples themselves, kept as features.

  # STEP 1 (01_connect_and_login) - prove the machine, the connection and the credentials work.
  Scenario: logs on and lands on SAP Easy Access
    Given I am logged on to SAP
    Then the command field is available
    And the screen title is "SAP Easy Access"

  # STEP 2 (02_open_transaction) - open a transaction and check SAP did not complain.
  # The transaction comes from SAP_SAMPLE_TCODE (default SU3, as in the old spec's loadEnv().get('SAP_SAMPLE_TCODE', 'SU3')).
  # The old spec asserted the title CHANGED from the Easy Access title; on the built-in simulator every other
  # transaction is titled "Some other transaction", which is the changed title this step can name.
  Scenario: opens a transaction without an error message
    Given I am logged on to SAP
    When I open transaction "{{env:SAP_SAMPLE_TCODE|SU3}}"
    Then the screen title contains "Some other transaction"
    And the status bar does not show an error
