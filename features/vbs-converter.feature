@sapgui
Feature: The VBScript converter (parser, generator, page objects, secrets, CLI)
  The plain specs converterAssertions, converterSecrets, generator, memberPath, noAssertion, pageobjects,
  parser, recordingEncoding and endToEnd, as BDD: each scenario re-runs one old test through
  features/steps/converter.ts (the scenario name is the old test title).

  # --- converterAssertions (27 checks) ---
  Scenario: [converterAssertions] flat, page-object and data-driven tests import it with no assertion option at all - so `await expect(sap.getByText(...)).toExist()` typed by hand works
    Given converter check 0 passes

  Scenario: [converterAssertions] --expect-import moves it (to your own support module), also when nothing is asserted
    Given converter check 1 passes

  Scenario: [converterAssertions] the generated file is valid TypeScript that uses what it imports (the placeholder keeps expect "used")
    Given converter check 2 passes

  Scenario: [converterAssertions] expectText writes `await expect(sap.getByText(...).first()).toExist();`, once per text, in the order given
    Given converter check 3 passes

  Scenario: [converterAssertions] a text is quoted, so an apostrophe or backslash cannot break the generated code
    Given converter check 4 passes

  Scenario: [converterAssertions] expectTitle writes `await expect(sap).toHaveTitle(/.../i);` (a pattern containing a slash becomes a RegExp)
    Given converter check 5 passes

  Scenario: [converterAssertions] all three together: text, then title, then status bar - and none of them leaves the TODO or the failing guard behind
    Given converter check 6 passes

  Scenario: [converterAssertions] each one alone satisfies the "no assertion" guard (flat, page objects, data-driven)
    Given converter check 7 passes

  Scenario: [converterAssertions] an empty list of texts is no assertion: the guard stays
    Given converter check 8 passes

  Scenario: [converterAssertions] page-object and data-driven tests put the assertions inside the test (and inside the per-row loop)
    Given converter check 9 passes

  Scenario: [converterAssertions] --expect-text is repeatable, --expect-title and --expect-status combine, and with --strict the run still succeeds (they satisfy the guard)
    Given converter check 10 passes

  Scenario: [converterAssertions] --expect-text alone is enough for --strict, and without any of the three the output says so
    Given converter check 11 passes

  Scenario: [converterAssertions] --expect-title alone is enough for --strict, and without any of the three the output says so
    Given converter check 12 passes

  Scenario: [converterAssertions] the page-object and data-driven modes take the same options
    Given converter check 13 passes

  Scenario: [converterAssertions] a missing value or an unknown --fixture is a usage error (exit 2)
    Given converter check 14 passes

  Scenario: [converterAssertions] --help documents the new options next to --expect-status
    Given converter check 15 passes

  Scenario: [converterAssertions] the npm convert scripts import expect and the pages module from this repo (the package name does not resolve inside its own repo)
    Given converter check 16 passes

  Scenario: [converterAssertions] a recording made inside SAP (no logon steps) uses loggedInSap: flat, page objects, data-driven
    Given converter check 17 passes

  Scenario: [converterAssertions] a recording of the logon uses sap: flat, page objects, data-driven
    Given converter check 18 passes

  Scenario: [converterAssertions] the logon is recognised by the logon screen's fields, or a password field before anything is typed in SAP - not by a password changed later
    Given converter check 19 passes

  Scenario: [converterAssertions] --fixture decides when you know better: sap for a recording without logon, loggedInSap for one with
    Given converter check 20 passes

  Scenario: [converterAssertions] the header says where the logon comes from
    Given converter check 21 passes

  Scenario: [converterAssertions] CLI: --fixture, and the output names the fixture chosen
    Given converter check 22 passes

  Scenario: [converterAssertions] with sap on a fresh connection (the logon screen) it fails to find the command field - the problem loggedInSap solves
    Given converter check 23 passes

  Scenario: [converterAssertions] after loggedInSap's logon it creates the order
    Given converter check 24 passes

  Scenario: [converterAssertions] the committed generated example (it runs in this suite through sapFakeTest) is exactly what the converter writes
    Given converter check 25 passes

  Scenario: [converterAssertions] the README and the guide document the new converter options next to --expect-status
    Given converter check 26 passes

  # --- converterSecrets (19 checks) ---
  Scenario: [converterSecrets] the variable assigned the literal is read from the environment instead (flat and page-object output)
    Given converter check 27 passes

  Scenario: [converterSecrets] through several variables and a concatenation
    Given converter check 28 passes

  Scenario: [converterSecrets] a literal concatenated straight into a secret field is replaced as a whole
    Given converter check 29 passes

  Scenario: [converterSecrets] negative control: a variable that only goes into an ordinary field keeps its value
    Given converter check 30 passes

  Scenario: [converterSecrets] txtZ_PIN is read from SAP_PIN, as a string or a number
    Given converter check 31 passes

  Scenario: [converterSecrets] txtZLOGIN-OTP is read from SAP_OTP, as a string or a number
    Given converter check 32 passes

  Scenario: [converterSecrets] txtZ_ACCESS_TOKEN is read from SAP_TOKEN, as a string or a number
    Given converter check 33 passes

  Scenario: [converterSecrets] txtZAUTH-SECRET is read from SAP_SECRET, as a string or a number
    Given converter check 34 passes

  Scenario: [converterSecrets] names are judged by their words: a spinner or a mapping is not a PIN
    Given converter check 35 passes

  Scenario: [converterSecrets] a secret field reached through another property is replaced too
    Given converter check 36 passes

  Scenario: [converterSecrets] x = "literal" becomes an environment read, with Const and numbers too
    Given converter check 37 passes

  Scenario: [converterSecrets] are redacted when the line handles a secret, and the id stays so the line can be repaired
    Given converter check 38 passes

  Scenario: [converterSecrets] also in the conversion warnings that end up in the file header and on the console
    Given converter check 39 passes

  Scenario: [converterSecrets] a literal shaped like a JWT is redacted wherever it appears
    Given converter check 40 passes

  Scenario: [converterSecrets] negative control: an unsupported line about an ordinary field keeps its literals (that is what the human needs)
    Given converter check 41 passes

  Scenario: [converterSecrets] every statement inside is unsupported - nothing is resolved against the session
    Given converter check 42 passes

  Scenario: [converterSecrets] the typed value in there is redacted (the target could be a password field) and nothing is emitted against ""
    Given converter check 43 passes

  Scenario: [converterSecrets] nested With blocks inside it stay unsupported until the matching End With
    Given converter check 44 passes

  Scenario: [converterSecrets] negative control: a With on a known target still converts, including With session and With <element variable>
    Given converter check 45 passes

  # --- generator (16 checks) ---
  Scenario: [generator] a recorded password is never written to the output
    Given converter check 46 passes

  Scenario: [generator] a non-secret parameter keeps the recorded value only as a default
    Given converter check 47 passes

  Scenario: [generator] --param rules take precedence and can mark more fields as secrets or settings
    Given converter check 48 passes

  Scenario: [generator] strips the recorder session prefix by default and keeps it on request
    Given converter check 49 passes

  Scenario: [generator] sleeps are dropped with the reason, never turned into a wait
    Given converter check 50 passes

  Scenario: [generator] unsupported logic is carried as a TODO comment and listed in the header
    Given converter check 51 passes

  Scenario: [generator] strings are escaped so a recorded quote or backslash cannot break the generated code
    Given converter check 52 passes

  Scenario: [generator] variables become real variables, declared once
    Given converter check 53 passes

  Scenario: [generator] every generated body is syntactically valid JavaScript
    Given converter check 54 passes

  Scenario: [generator] lineComments: false omits the vbs trace comments
    Given converter check 55 passes

  Scenario: [generator] --test-import and tag are honoured
    Given converter check 56 passes

  Scenario: [generator] the file starts with CONSTANTS, then LOCATORS, then the test - and the steps only refer to them
    Given converter check 57 passes

  Scenario: [generator] CONSTANTS.inputs: typed values named after their control; secrets and settings are environment getters, never values
    Given converter check 58 passes

  Scenario: [generator] LOCATORS: one key per id, readable keys for the standard controls, cells carry their coordinates
    Given converter check 59 passes

  Scenario: [generator] the generated objects and steps run exactly as written (what the preamble defines, the body uses)
    Given converter check 60 passes

  Scenario: [generator] --inline writes neither object and keeps ids and values in the steps
    Given converter check 61 passes

  # --- memberPath (11 checks) ---
  Scenario: [memberPath] a plain member has no chain
    Given converter check 62 passes

  Scenario: [memberPath] walks objects before the final member, keeping literal args
    Given converter check 63 passes

  Scenario: [memberPath] string and boolean args, including commas and dots inside strings
    Given converter check 64 passes

  Scenario: [memberPath] garbage is rejected with the path in the message
    Given converter check 65 passes

  Scenario: [memberPath] is ASCII only (Windows PowerShell 5.1 reads BOM-less scripts in the system code page)
    Given converter check 66 passes

  Scenario: [memberPath] handles every transport op the framework can send
    Given converter check 67 passes

  Scenario: [memberPath] does not touch the network, the registry or the file system (apart from the screenshot SAP itself writes)
    Given converter check 68 passes

  Scenario: [memberPath] the only program it can start is SAP Logon, from the configured path, and only when SAP Logon is not running
    Given converter check 69 passes

  Scenario: [memberPath] classifies errors by what failed (HRESULT / FindById), keeping the English text only as the last fallback
    Given converter check 70 passes

  Scenario: [memberPath] a dead connection is not swallowed as "no such control" / "no such property"
    Given converter check 71 passes

  Scenario: [memberPath] braces and quotes are balanced (a cheap guard against an editing slip - not a PowerShell parser)
    Given converter check 72 passes

  # --- noAssertion (11 checks) ---
  Scenario: [noAssertion] says so in the header and at the end, and ends with a guard that fails
    Given converter check 73 passes

  Scenario: [noAssertion] the guard really fails when the generated lines run (negative control for the converted example passing silently)
    Given converter check 74 passes

  Scenario: [noAssertion] page-object mode does the same
    Given converter check 75 passes

  Scenario: [noAssertion] noAssertion: "todo" keeps the TODO and the header note but leaves the guard out
    Given converter check 76 passes

  Scenario: [noAssertion] the SAP-aware expect is imported even without an assertion, and kept "used" so the import is never reported as unused
    Given converter check 77 passes

  Scenario: [noAssertion] expectStatus writes the assertion instead: no TODO, no guard, the matcher imported
    Given converter check 78 passes

  Scenario: [noAssertion] the generated body (the statements) is unchanged: only the file gets the assertion lines
    Given converter check 79 passes

  Scenario: [noAssertion] convert, convert:pages and convert:data all pass --strict
    Given converter check 80 passes

  Scenario: [noAssertion] --strict is not tripped by the note that a secret was replaced (the converter doing its job), but is by real TODOs
    Given converter check 81 passes

  Scenario: [noAssertion] without --expect-status the output says that the test has no assertion and will fail; --allow-no-assertion and --expect-status change that
    Given converter check 82 passes

  Scenario: [noAssertion] the committed generated examples carry a real assertion (they run in the suite and must be able to fail)
    Given converter check 83 passes

  # --- pageobjects (25 checks) ---
  Scenario: [pageobjects] property names come from the field name, without the control-type prefix
    Given converter check 84 passes

  Scenario: [pageobjects] reserved words and leading digits are made safe
    Given converter check 85 passes

  Scenario: [pageobjects] the recording is cut into screens where SAP changes screen
    Given converter check 86 passes

  Scenario: [pageobjects] every technical id lives in the pages file - the spec has none of its own for page controls
    Given converter check 87 passes

  Scenario: [pageobjects] the command field, toolbar and status bar are in a shared base class, not repeated per screen
    Given converter check 88 passes

  Scenario: [pageobjects] a step on a screen of its own (typing the t-code) uses the frame class, not a raw id
    Given converter check 89 passes

  Scenario: [pageobjects] a table control becomes a table helper; direct members go through .locator, cells through .cell
    Given converter check 90 passes

  Scenario: [pageobjects] each page is waited for before it is used; variable names match the class numbers
    Given converter check 91 passes

  Scenario: [pageobjects] the recorded password is in none of the generated files
    Given converter check 92 passes

  Scenario: [pageobjects] sleeps are dropped, and logic the converter cannot translate is carried as a TODO
    Given converter check 93 passes

  Scenario: [pageobjects] a pop-up control is not put on a page (it is not part of the main screen)
    Given converter check 94 passes

  Scenario: [pageobjects] two fields with the same name on one screen get distinct properties
    Given converter check 95 passes

  Scenario: [pageobjects] flat mode is untouched: there is no pages file unless asked for
    Given converter check 96 passes

  Scenario: [pageobjects] recorded literals become columns; one row holds what was recorded
    Given converter check 97 passes

  Scenario: [pageobjects] values that come from the environment (user, client, password) are NOT in the data file
    Given converter check 98 passes

  Scenario: [pageobjects] the spec makes one test per row and reads each cell through a helper that names a missing column
    Given converter check 99 passes

  Scenario: [pageobjects] the same field set twice gets two columns
    Given converter check 100 passes

  Scenario: [pageobjects] without --data nothing is parameterised
    Given converter check 101 passes

  Scenario: [pageobjects] is exactly what the converter produces from the committed recording (so it cannot rot)
    Given converter check 102 passes

  Scenario: [pageobjects] --out is a folder unless it ends in .ts, and is created if missing
    Given converter check 103 passes

  Scenario: [pageobjects] --data writes the CSV next to the spec and says how many columns
    Given converter check 104 passes

  Scenario: [pageobjects] a single .ts path is still honoured for flat output
    Given converter check 105 passes

  Scenario: [pageobjects] both objects (exported) come first, then the page classes built from them
    Given converter check 106 passes

  Scenario: [pageobjects] the spec imports what it uses from the pages file and has no env and no ids of its own
    Given converter check 107 passes

  Scenario: [pageobjects] --data keeps typed values in the CSV; CONSTANTS then holds only what comes from the environment
    Given converter check 108 passes

  # --- parser (14 checks) ---
  Scenario: [parser] drops the connect-to-SAP preamble (the fixture attaches the session instead)
    Given converter check 109 passes

  Scenario: [parser] set, call, sendVKey with and without parentheses
    Given converter check 110 passes

  Scenario: [parser] With blocks: relative findById and bare .member resolve against the block target
    Given converter check 111 passes

  Scenario: [parser] chained access keeps literal arguments in the path
    Given converter check 112 passes

  Scenario: [parser] a variable inside a chained path is flagged, not guessed
    Given converter check 113 passes

  Scenario: [parser] line continuations and doubled quotes inside strings
    Given converter check 114 passes

  Scenario: [parser] an apostrophe inside a string is not a comment
    Given converter check 115 passes

  Scenario: [parser] element variables: Set btn = findById(...) then btn.press
    Given converter check 116 passes

  Scenario: [parser] reading a value into a variable
    Given converter check 117 passes

  Scenario: [parser] WScript.Sleep is recognised (and later dropped by the generator)
    Given converter check 118 passes

  Scenario: [parser] If/For logic is passed through as TODO, never executed unconditionally
    Given converter check 119 passes

  Scenario: [parser] MsgBox and friends have no meaning in an automated run and are reported
    Given converter check 120 passes

  Scenario: [parser] tolerates a BOM and CRLF line endings (files saved by the recorder on Windows)
    Given converter check 121 passes

  Scenario: [parser] table-control cell ids with [col,row] survive intact
    Given converter check 122 passes

  # --- recordingEncoding (3 checks) ---
  Scenario: [recordingEncoding] UTF-16 LE with a BOM (SAP GUI's default "Unicode"), UTF-16 BE, UTF-16 without a BOM, UTF-8 with and without a BOM and plain text all give the same text
    Given converter check 123 passes

  Scenario: [recordingEncoding] a Unicode recording converts to the same test as the same recording saved as UTF-8 (the old reader produced nothing usable)
    Given converter check 124 passes

  Scenario: [recordingEncoding] the converter command line accepts a UTF-16 recording
    Given converter check 125 passes

  # --- endToEnd (12 checks) ---
  Scenario: [endToEnd] the generated statements execute against the simulated SAP and create the order
    Given converter check 126 passes

  Scenario: [endToEnd] a run with the wrong password stops at the logon screen and says why
    Given converter check 127 passes

  Scenario: [endToEnd] the committed feature is exactly what the converter produces from the committed recording (drift guard D3)
    Given converter check 128 passes

  Scenario: [endToEnd] converts a file, writes <name>.feature, and never prints or writes the password
    Given converter check 129 passes

  Scenario: [endToEnd] converts a whole folder
    Given converter check 130 passes

  Scenario: [endToEnd] --param reads a field from the environment instead of embedding it
    Given converter check 131 passes

  Scenario: [endToEnd] --strict exits non-zero when something needs manual attention, and still writes the file
    Given converter check 132 passes

  Scenario: [endToEnd] without --strict the same input succeeds but reports the TODO
    Given converter check 133 passes

  Scenario: [endToEnd] usage errors exit 2 with the usage text
    Given converter check 134 passes

  Scenario: [endToEnd] convertVbsToFeature: the va01 recording converts with no TODOs and a status assertion step
    Given converter check 135 passes

  Scenario: [endToEnd] convertVbsToFeature: a recording without an assertion gets the TODO and the failing no-assertion step
    Given converter check 136 passes

  Scenario: [endToEnd] convertVbsToFeature: data mode makes a Scenario Outline whose Examples carry the recorded row
    Given converter check 137 passes
