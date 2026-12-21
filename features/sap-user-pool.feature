@sapgui @regression
Feature: SAP user pool - leasing users across workers and processes
  Converted from tests/gui/pool.spec.ts (internal steps; cross-process cases spawn real child processes).

  Scenario: The pool hands out distinct users, never the same one twice
    When I lease all three pool users
    Then the session lab list "leasedUsers" equals "[\"U1\", \"U2\", \"U3\"]"

  Scenario: A waiter gets a user as soon as one is released
    When I lease the only pool user and release it after a waiter starts waiting
    Then the session lab text "waiterUser" is "U1"

  Scenario: When every user is taken, the pool error says who holds each one
    When I lease both pool users as worker 3 and try to lease another
    Then the pool error names the holders

  Scenario: Pool release is idempotent and frees the user
    When I lease the only pool user, release it twice, and lease again
    Then the session lab text "releasableUser" is "U1"

  Scenario: Pools for different systems do not interfere (scope)
    When I lease the same user name from pools of two different scopes
    Then the session lab text "uatUser" is "U1"

  Scenario: The pool needs at least one user
    Then an empty user pool is refused

  Scenario: A lock left by a process that no longer exists is taken over
    When I plant a pool lock from a dead process and lease the user
    Then the session lab text "leasedUser" is "U1"

  Scenario: A lock held by a live process is NOT taken over (negative control)
    When I plant a pool lock held by a live process and try to lease the user
    Then the session lab error matches "no free SAP user"

  Scenario: A lock whose heartbeat stopped is stale, even if its pid cannot be checked (another machine)
    When I plant a pool lock with a stopped heartbeat from another machine and lease the user
    Then the session lab text "leasedUser" is "U1"

  Scenario: A lock from another machine with a fresh heartbeat is respected
    When I plant a fresh pool lock from another machine and try to lease the user
    Then the session lab error matches "no free SAP user"

  Scenario: The heartbeat keeps a held lease from going stale
    When I hold a pool lease past the stale threshold while its heartbeat runs and a contender tries
    Then the session lab error matches "no free SAP user"

  Scenario: Releasing never deletes a lock someone else has since taken
    When I replace a held pool lock file and release the original lease
    Then the session lab flag "lockStillExists" is true

  Scenario: Two processes competing for one user: exactly one wins at a time
    When I run two child processes competing for the one pool user
    Then the session lab text "procAOut" contains "LEASED"
    And the session lab text "procBOut" contains "LEASED"
    And the two pool processes finished at least 500 ms apart

  Scenario: Six processes competing for two users never exceed two holders at any instant
    When I run six child processes competing for two pool users
    Then the session lab flag "stressFailed" is false
    And the pool stress spans never exceed two holders overall or one per user

  Scenario: Two workers get different users, each logs on with its own user and its own password
    When I acquire two pooled connections and log each on with its own user
    Then the session lab list "assignedUsers" equals "[\"U1\", \"U2\"]"
    And the session lab flag "aLoggedOn" is true
    And the session lab flag "bLoggedOn" is true

  Scenario: A third worker waits, and gets the user back when a connection is disposed
    When I acquire both pooled users, try a third connection, dispose one and retry
    Then the session lab error matches "no free SAP user after 500ms"
    And the session lab text "thirdAssignedUser" is "U1"

  Scenario: A failed connection gives its user back instead of leaking the lease
    When I acquire a pooled connection whose transport fails and then a working one
    Then the session lab error matches "bridge would not start"
    And the session lab text "recoveredUser" is "U1"
