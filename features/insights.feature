@sapgui @regression
Feature: SAP test insights - coverage, timings, baselines and reports
  Converted from tests/gui/insights.spec.ts and insights-fixture.spec.ts (internal steps; the fixture case runs as a
  nested Playwright run because it asserts the record a finished test left behind).

  Scenario: Median and nearest-rank percentile
    Then the insights median and percentile samples match the original values

  Scenario: Coverage lists transactions with the tests that touched them and the failures in them
    Then the insights coverage lists MM01 VA01 and VA03 with the original tallies

  Scenario: Timings are per transaction and kind of step; a failed step is not a timing
    Then the insights timings are per transaction and step kind and exclude failed steps

  Scenario: House-keeping steps are not timings
    Then house-keeping steps produce no insights timings

  Scenario: Uncovered names the expected transactions nobody touched (case-insensitive)
    Then the uncovered transactions are VA02 and FB60

  Scenario: Baseline comparison flags a step kind that is much slower in percentage AND milliseconds
    Then comparing 1600 ms runs against the 1000 ms baseline flags one regression

  Scenario: Negative control: the same run against itself has nothing to report
    Then comparing the baseline run against itself reports nothing

  Scenario: A big percentage of a tiny time is not a regression (40 ms -> 80 ms)
    Then a 40 to 80 ms change is not an insights regression

  Scenario: A big absolute change that is a small percentage is not a regression (10 s -> 10.4 s)
    Then a 10 s to 10.4 s change is not an insights regression

  Scenario: Too few samples are noise, not a finding
    Then two samples against the baseline are skipped as noise

  Scenario: Baseline thresholds are adjustable
    Then adjustable thresholds flag the 1200 ms run that default thresholds pass

  Scenario: Baseline comparison reports improvements, steps no longer exercised and new ones
    Then the comparison reports improvements, added and missing step kinds

  Scenario: The report summarises coverage, expected transactions, slowest steps and regressions in Markdown
    Then the insights Markdown report summarises coverage, uncovered transactions, slowest steps and regressions

  Scenario: Insight records written by workers are read back together
    Then insight records written by two workers are read back together and a missing folder is empty

  Scenario: Insights CLI baseline, then check: exit 0 when unchanged, exit 1 and a named regression when slower
    When I run the insights CLI baseline and check on unchanged and slower folders
    Then the session lab number "baselineStatus" is 0
    And the session lab number "checkGoodStatus" is 0
    And the session lab number "checkSlowStatus" is 1
    And the session lab text "checkSlowStdout" contains "REGRESSION VA01 press: 1000 ms -> 2000 ms (+100%, 5 samples)"

  Scenario: Insights CLI report writes a file and names uncovered transactions
    When I run the insights CLI report with expected transactions
    Then the session lab number "reportStatus" is 0
    And the session lab text "reportText" contains "**Not exercised (1 of 2):** FB60"

  Scenario: Insights CLI clear errors: no data, no baseline, unknown command
    When I run the insights CLI with no data, no baseline and an unknown command
    Then the session lab text "noDataStderr" matches "no insights found"
    And the session lab text "noBaselineStderr" matches "no baseline at"
    And the session lab number "unknownStatus" is 2

  Scenario: Nested run - the finished test left a record of its transactions and timings (insights-fixture spec pair)
    When I run the nested insights fixture spec pair
    Then the nested run passed the tests named "[\"first test does something in VA01\", \"the finished test left a record of its transactions and timings\"]"
    And the insights fixture folder holds the one VA01 record
