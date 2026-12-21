Feature: SAP transports (fake and stand-in bridges only)
  Process, Java and remote transports against fake/stub bridges and the stand-in remote agent. Real RDP and a real SAP GUI stay out of npm test, exactly as the old specs had them.

  # From tests/gui/javaBridge.spec.ts (14 tests)

  Scenario: starts, says ready, answers ping, and quits cleanly
    When I run the internal case "javaBridge:starts, says ready, answers ping, and quits cleanly"
    Then the internal case passes

  Scenario: passes the conformance suite (the same one every transport must pass)
    When I run the internal case "javaBridge:passes the conformance suite (the same one every transport must pass)"
    Then the internal case passes

  Scenario: a missing control is NOT_FOUND, any other failure is ERROR - the codes the retry logic relies on
    When I run the internal case "javaBridge:a missing control is NOT_FOUND, any other failure is ERROR - the codes the retry logic relies on"
    Then the internal case passes

  Scenario: NOT_FOUND does not depend on the wording: the (German) message of a failed FindById is classified by the failure, not its text
    When I run the internal case "javaBridge:NOT_FOUND does not depend on the wording: the (German) message of a failed FindById is classified by the failure, not its text"
    Then the internal case passes

  Scenario: a dead COM connection is SESSION_LOST (by HRESULT), and `exists` does not turn it into "false"
    When I run the internal case "javaBridge:a dead COM connection is SESSION_LOST (by HRESULT), and `exists` does not turn it into \"false\""
    Then the internal case passes

  Scenario: `progress` reports the round-trip counter, the screen and the window count
    When I run the internal case "javaBridge:`progress` reports the round-trip counter, the screen and the window count"
    Then the internal case passes

  Scenario: non-ASCII text survives the pipes in both directions (UTF-8 end to end)
    When I run the internal case "javaBridge:non-ASCII text survives the pipes in both directions (UTF-8 end to end)"
    Then the internal case passes

  Scenario: chained access, find by label, and info work
    When I run the internal case "javaBridge:chained access, find by label, and info work"
    Then the internal case passes

  Scenario: whole numbers are sent to COM as 32-bit integers (SAP rejects 64-bit)
    When I run the internal case "javaBridge:whole numbers are sent to COM as 32-bit integers (SAP rejects 64-bit)"
    Then the internal case passes

  Scenario: a malformed line does not kill the bridge
    When I run the internal case "javaBridge:a malformed line does not kill the bridge"
    Then the internal case passes

  Scenario: stdout carries only protocol lines: a library printing to stdout cannot corrupt it
    When I run the internal case "javaBridge:stdout carries only protocol lines: a library printing to stdout cannot corrupt it"
    Then the internal case passes

  Scenario: a bridge that cannot start (bad classpath) fails with Java's own message
    When I run the internal case "javaBridge:a bridge that cannot start (bad classpath) fails with Java's own message"
    Then the internal case passes

  Scenario: SapGuiSession: locate by label, fill, read, health, context
    When I run the internal case "javaBridge:SapGuiSession: locate by label, fill, read, health, context"
    Then the internal case passes

  Scenario: missing jar / DLL are named with the setting that controls them
    When I run the internal case "javaBridge:missing jar / DLL are named with the setting that controls them"
    Then the internal case passes

  # From tests/gui/processTransport.spec.ts (19 tests)

  Scenario: starts when the bridge says ready, answers requests, and closes cleanly (cleanup runs once)
    When I run the internal case "processTransport:starts when the bridge says ready, answers requests, and closes cleanly (cleanup runs once)"
    Then the internal case passes

  Scenario: a null result comes back as null, a structured one intact
    When I run the internal case "processTransport:a null result comes back as null, a structured one intact"
    Then the internal case passes

  Scenario: a failure carries the bridge's message, and NOT_FOUND keeps its code (the retry logic depends on it)
    When I run the internal case "processTransport:a failure carries the bridge's message, and NOT_FOUND keeps its code (the retry logic depends on it)"
    Then the internal case passes

  Scenario: a dead COM connection comes back as SESSION_LOST (not ERROR, not a retryable NOT_FOUND)
    When I run the internal case "processTransport:a dead COM connection comes back as SESSION_LOST (not ERROR, not a retryable NOT_FOUND)"
    Then the internal case passes

  Scenario: NOT_FOUND is decided by the bridge's code, not by the (localised) wording of the message
    When I run the internal case "processTransport:NOT_FOUND is decided by the bridge's code, not by the (localised) wording of the message"
    Then the internal case passes

  Scenario: replies are matched to their requests even when they arrive out of order
    When I run the internal case "processTransport:replies are matched to their requests even when they arrive out of order"
    Then the internal case passes

  Scenario: a non-JSON line is ignored, not fatal
    When I run the internal case "processTransport:a non-JSON line is ignored, not fatal"
    Then the internal case passes

  Scenario: a bridge that never says ready fails to start with a TIMEOUT and is cleaned up exactly once
    When I run the internal case "processTransport:a bridge that never says ready fails to start with a TIMEOUT and is cleaned up exactly once"
    Then the internal case passes

  Scenario: a startup failure costs the startup timeout, not the startup timeout plus a 60 s `quit` wait
    When I run the internal case "processTransport:a startup failure costs the startup timeout, not the startup timeout plus a 60 s `quit` wait"
    Then the internal case passes

  Scenario: a request the bridge never answers times out and says SAP may be blocked by a dialog
    When I run the internal case "processTransport:a request the bridge never answers times out and says SAP may be blocked by a dialog"
    Then the internal case passes

  Scenario: after a timeout the bridge is killed, pending requests fail at once and later ones do not wait again
    When I run the internal case "processTransport:after a timeout the bridge is killed, pending requests fail at once and later ones do not wait again"
    Then the internal case passes

  Scenario: a bridge that closed its input does not crash the test run with an uncaught EPIPE: the request fails with a clear error
    When I run the internal case "processTransport:a bridge that closed its input does not crash the test run with an uncaught EPIPE: the request fails with a clear error"
    Then the internal case passes

  Scenario: close() asks the bridge to quit for 2 s at most, then kills it - not a 60 s request timeout
    When I run the internal case "processTransport:close() asks the bridge to quit for 2 s at most, then kills it - not a 60 s request timeout"
    Then the internal case passes

  Scenario: the default quit timeout is short (2 s), whatever the request timeout is
    When I run the internal case "processTransport:the default quit timeout is short (2 s), whatever the request timeout is"
    Then the internal case passes

  Scenario: a bridge that dies mid-request fails that request with its stderr, and every later one fast
    When I run the internal case "processTransport:a bridge that dies mid-request fails that request with its stderr, and every later one fast"
    Then the internal case passes

  Scenario: a program that cannot be started is reported as such
    When I run the internal case "processTransport:a program that cannot be started is reported as such"
    Then the internal case passes

  Scenario: close is idempotent
    When I run the internal case "processTransport:close is idempotent"
    Then the internal case passes

  Scenario: SapGuiSession drives the simulator through a real child process: logon, locate, act, read
    When I run the internal case "processTransport:SapGuiSession drives the simulator through a real child process: logon, locate, act, read"
    Then the internal case passes

  Scenario: a lost bridge is visible as an unhealthy session
    When I run the internal case "processTransport:a lost bridge is visible as an unhealthy session"
    Then the internal case passes

  # From tests/gui/remoteSelection.spec.ts (11 tests)

  Scenario: "remote" is accepted in any case; anything else is refused with the three valid values
    When I run the internal case "remoteSelection:\"remote\" is accepted in any case; anything else is refused with the three valid values"
    Then the internal case passes

  Scenario: remote without REMOTE_ENABLED says what to set, and leaves nothing remembered
    When I run the internal case "remoteSelection:remote without REMOTE_ENABLED says what to set, and leaves nothing remembered"
    Then the internal case passes

  Scenario: starts the bridge on the stand-in host, names the transport, and release() leaves no process and no half-closed host
    When I run the internal case "remoteSelection:starts the bridge on the stand-in host, names the transport, and release() leaves no process and no half-closed host"
    Then the internal case passes

  Scenario: DENIED (REMOTE_ALLOW without sap) names REMOTE_ALLOW; fixing it works at once - the failure is not remembered
    When I run the internal case "remoteSelection:DENIED (REMOTE_ALLOW without sap) names REMOTE_ALLOW; fixing it works at once - the failure is not remembered"
    Then the internal case passes

  Scenario: one worker only, in every mode - but not for the simulator or a custom transport
    When I run the internal case "remoteSelection:one worker only, in every mode - but not for the simulator or a custom transport"
    Then the internal case passes

  Scenario: canRun is true for the remote transport on any OS
    When I run the internal case "remoteSelection:canRun is true for the remote transport on any OS"
    Then the internal case passes

  Scenario: acquire attaches through the remote bridge; dispose stops the bridge; releaseHost closes the host
    When I run the internal case "remoteSelection:acquire attaches through the remote bridge; dispose stops the bridge; releaseHost closes the host"
    Then the internal case passes

  Scenario: a dead agent is reported by the health check and the next acquire reconnects through a fresh host
    When I run the internal case "remoteSelection:a dead agent is reported by the health check and the next acquire reconnects through a fresh host"
    Then the internal case passes

  Scenario: the sapConnection worker fixture disposes the bridge and then releases the remote host (checked in the source: a worker fixture cannot be observed from inside a test)
    When I run the internal case "remoteSelection:the sapConnection worker fixture disposes the bridge and then releases the remote host (checked in the source: a worker fixture cannot be observed from inside a test)"
    Then the internal case passes

  Scenario: runs the suite through the stand-in host and says which transport it ran
    When I run the internal case "remoteSelection:runs the suite through the stand-in host and says which transport it ran"
    Then the internal case passes

  Scenario: negative control: without REMOTE_ENABLED it fails and says what is missing
    When I run the internal case "remoteSelection:negative control: without REMOTE_ENABLED it fails and says what is missing"
    Then the internal case passes

  # From tests/gui/remoteTransport.spec.ts (17 tests)

  Scenario: sends the shipped PowerShell bridge as script text with shell powershell - or the approved file on the host
    When I run the internal case "remoteTransport:sends the shipped PowerShell bridge as script text with shell powershell - or the approved file on the host"
    Then the internal case passes

  Scenario: starts, answers requests, and close() stops the remote process but leaves the RemoteHost usable
    When I run the internal case "remoteTransport:starts, answers requests, and close() stops the remote process but leaves the RemoteHost usable"
    Then the internal case passes

  Scenario: the codes survive the line protocol: NOT_FOUND, SESSION_LOST, ERROR; null and structured values arrive intact
    When I run the internal case "remoteTransport:the codes survive the line protocol: NOT_FOUND, SESSION_LOST, ERROR; null and structured values arrive intact"
    Then the internal case passes

  Scenario: NOT_FOUND follows the bridge code, not the localised wording
    When I run the internal case "remoteTransport:NOT_FOUND follows the bridge code, not the localised wording"
    Then the internal case passes

  Scenario: chained access and find go through as one line each
    When I run the internal case "remoteTransport:chained access and find go through as one line each"
    Then the internal case passes

  Scenario: concurrent requests get their own replies even when the bridge answers out of order
    When I run the internal case "remoteTransport:concurrent requests get their own replies even when the bridge answers out of order"
    Then the internal case passes

  Scenario: a non-JSON line before the ready message is skipped, not fatal
    When I run the internal case "remoteTransport:a non-JSON line before the ready message is skipped, not fatal"
    Then the internal case passes

  Scenario: a bridge that never says ready fails the start with TIMEOUT and leaves no process behind
    When I run the internal case "remoteTransport:a bridge that never says ready fails the start with TIMEOUT and leaves no process behind"
    Then the internal case passes

  Scenario: a request that gets no reply: TIMEOUT, the remote process is killed, and every later request (queued or new) fails at once
    When I run the internal case "remoteTransport:a request that gets no reply: TIMEOUT, the remote process is killed, and every later request (queued or new) fails at once"
    Then the internal case passes

  Scenario: requests queued behind the one that times out fail at once instead of waiting their own timeout
    When I run the internal case "remoteTransport:requests queued behind the one that times out fail at once instead of waiting their own timeout"
    Then the internal case passes

  Scenario: a bridge that crashes: BRIDGE_EXITED, then fast failures
    When I run the internal case "remoteTransport:a bridge that crashes: BRIDGE_EXITED, then fast failures"
    Then the internal case passes

  Scenario: the agent dies mid-session: a clear stale-agent error (SESSION_LOST), the health check says dead, close() does not hang
    When I run the internal case "remoteTransport:the agent dies mid-session: a clear stale-agent error (SESSION_LOST), the health check says dead, close() does not hang"
    Then the internal case passes

  Scenario: DENIED when REMOTE_ALLOW lacks sap: says to add it, and starts nothing
    When I run the internal case "remoteTransport:DENIED when REMOTE_ALLOW lacks sap: says to add it, and starts nothing"
    Then the internal case passes

  Scenario: negative control: with sap allowed the same start works
    When I run the internal case "remoteTransport:negative control: with sap allowed the same start works"
    Then the internal case passes

  Scenario: passes everything against the stand-in bridge
    When I run the internal case "remoteTransport:passes everything against the stand-in bridge"
    Then the internal case passes

  Scenario: negative control: the suite notices a remote transport that mislabels NOT_FOUND
    When I run the internal case "remoteTransport:negative control: the suite notices a remote transport that mislabels NOT_FOUND"
    Then the internal case passes

  Scenario: encodes one request per line and decodes ready, replies, errors with their codes, and junk
    When I run the internal case "remoteTransport:encodes one request per line and decodes ready, replies, errors with their codes, and junk"
    Then the internal case passes
