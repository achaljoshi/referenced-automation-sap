@sapgui @regression
Feature: SAP secret providers - environment and Windows DPAPI stores
  Converted from tests/gui/secrets.spec.ts (internal steps; DPAPI is exercised through fake PowerShell runners).

  Scenario: Env provider reads a variable, ignores empty ones
    When I set secret environment variables and read them through the env provider
    Then the session lab text "envSecret" is "from-env"
    And the session lab text "envEmpty" is "undefined"
    And the session lab text "envMissing" is "undefined"

  Scenario: DPAPI decrypts a stored file through PowerShell, passing the path in the environment (not the command line)
    When I read a DPAPI secret file through a fake PowerShell runner
    Then the session lab text "dpapiValue" is "p@ss w0rd"
    And the session lab flags "dpapiFileEnv" and "dpapiExpectedFile" are equal
    And the session lab text "dpapiScript" contains "'CurrentUser'"
    And the session lab text "dpapiScript" does not contain "p@ss"

  Scenario: DPAPI: a file made by another user or machine is refused, not guessed at
    When I read a DPAPI secret whose decryption fails
    Then the session lab text "dpapiValue" is "undefined"

  Scenario: DPAPI: nothing on non-Windows, and nothing when there is no file
    When I read DPAPI secrets on the wrong platform and for a missing name
    Then the session lab text "darwinValue" is "undefined"
    And the session lab text "missingValue" is "undefined"

  Scenario: A secret name cannot walk out of the secrets folder
    When I ask the DPAPI provider for a path-traversal secret name
    Then the session lab error matches "may only contain"

  Scenario: Store protects the value (piped on stdin, never on the command line) and writes only ciphertext
    When I store a DPAPI secret through a fake PowerShell runner
    Then the session lab text "storeStdin" is "my-secret"
    And the session lab text "storeScript" does not contain "my-secret"
    And the session lab text "storeFileText" is "Y2lwaGVydGV4dA=="
    And the session lab text "storeFileText" does not contain "my-secret"

  Scenario: Store refuses off Windows instead of writing something that is not protected
    When I try to store a DPAPI secret off Windows
    Then the session lab error matches "Windows"

  Scenario: ResolveSecret tries providers in order and stops at the first hit
    When I resolve a secret through three providers in order
    Then the session lab text "resolvedSecret" is "found"
    And the session lab list "providerCalls" equals "[\"first\", \"second\"]"
