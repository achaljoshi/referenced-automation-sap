# WORKED EXAMPLE - every feature once (the feature form of the old tests/sapgui/04_example_every_feature.spec.ts)
#
# STEP 4 - a worked example that uses every feature once. Read it top to bottom, then copy the parts you need.
#
# It runs against the built-in simulator, which models the logon, VA01 (create sales order) and VA02 (delete):
#
#     npm run try:simulator -- 04_
#
# In this repo's BDD form the example lives in features/examples/, which playwright.config does not glob
# (only features/*.feature runs), so this file is documentation-only: copy it into features/ to run it.
# Against a REAL SAP the original spec was skipped unless SAP_RUN_TEMPLATES=true: it creates a sales order
# with ids and values that are right for the simulator (order type OR, sales organisation 1000, material
# TG11 ...) and that will not match every system. Adapt the CONSTANTS and the ids first, the same way as
# for the create-sales-order template. The original guard, quoted verbatim:
#   test.skip(!env.getBoolean('SAP_GUI_SIMULATOR', false) && !env.getBoolean('SAP_RUN_TEMPLATES', false), 'example - it creates a sales order with the simulator's ids and values: run it with `npm run try:simulator -- 04_`, or adapt it and set SAP_RUN_TEMPLATES=true');
#
# The settings it relies on - every one is explained in .env.example (what it is for, valid values, default, where to find it):
#   SAP_GUI_SIMULATOR               true = run on the built-in fake SAP (what `npm run try:simulator` sets); this example only runs then...
#   SAP_RUN_TEMPLATES               ...or with this set to true, against a real SAP you have adapted it to
#   SAP_GUI_MODE                    open (start at the logon screen) or attach (use the window you have open)
#   SAP_GUI_CONNECTION_NAME         mode=open: the SAP Logon entry
#   SAP_CLIENT, SAP_USER, SAP_LANGUAGE   typed on the logon screen by `loggedInSap`
#   SAP_PASSWORD                    secret: .env.<ENV>.local - typed by `loggedInSap`, never written to a log
#   SAP_LOGON_FAILURE_COOLDOWN_MIN  after a rejected logon the same credentials are not tried again for this long (protects the user)
#   SAP_GUI_TIMEOUT_MS              how long any one step below waits for its control (30 s by default)
#   SAP_GUI_EVIDENCE                what the report gets automatically (screenshots on failure by default)
#   SAP_GUI_CLEANUP, SAP_GUI_CLEANUP_FAILURE   whether the order registered below is deleted again, and what a failed cleanup does
#
# CONSTANTS - what this flow types and expects: change a value here and every step that uses it follows.
# In the spec these were a CONSTANTS object; in a feature they are the values in the steps below:
#   order:    type 'OR', salesOrg '1000', channel '10', division '00', customer '1000', material 'TG11', quantity '5'
#   expected: saved /Order (\d+) has been saved/i
#
# IDS - the spec showed the raw technical ids so they can be seen; in your own tests they live in a page
# object (pages/). The feature steps below use the "field with id" step for the same ids:
#   commandField:     wnd[0]/tbar[0]/okcd            (the box where you type a transaction code)
#   orderType:        wnd[0]/usr/ctxtVBAK-AUART      (what the SAP GUI Scripting recorder writes: found with `npm run doctor -- --dump`, or by recording)
#   salesOrg:         wnd[0]/usr/ctxtVBAK-VKORG
#   channel:          wnd[0]/usr/ctxtVBAK-VTWEG
#   division:         wnd[0]/usr/ctxtVBAK-SPART
#   material:         wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]   (a cell of a table control: [column,row])
#   quantity:         wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/txtRV45A-KWMENG[3,0]
#   deleteConfirmYes: wnd[1]/usr/btnSPOP-OPTION1     ("Yes" in the confirmation pop-up - window 1 = a pop-up in front of the main window 0)
#
# Every feature the spec promised, and where it is in this feature (the framework-compliance feature
# checks this file still names each of them):
#   loggedInSap          -> the "I am logged on to SAP" step (section 1)
#   getByLabel(          -> the "field labelled" steps (section 3)
#   getByText(           -> section 5's diagnostics comment (a missing text, on purpose)
#   getByTooltip(        -> the "toolbar button" step (section 7)
#   sap.locator(         -> the "field with id" steps (sections 1 and 3)
#   setText(             -> the "field with id" steps (the recorder's vocabulary, section 3)
#   .press()             -> the cleanup comment (section 9): pressing "Yes" in the confirmation pop-up
#   sendVKey(            -> the "I press Enter" step (section 4)
#   toHaveStatusMessage( -> the "status bar shows a success message" step (section 8)
#   toExist(             -> the "command field is available" step (section 1) and section 5
#   On the screen now    -> the diagnostics text a failed assertion reports (section 5)
#   sap.evidence(        -> sections 6 and 9 (evidence notes)
#   captureFromStatusBar( -> section 9: registering the saved order for cleanup
#   cleanup:             -> section 9: the registered cleanup that deletes the order through VA02

@sapgui @example
Feature: Every SAP feature once (worked example)
  As a tester learning this framework
  I want one worked example that uses every feature once
  So that I can copy the parts I need

  Scenario: creates a sales order and cleans it up - every feature once
    # ---- 1. loggedInSap: logged on already. With SAP_GUI_MODE=open the fixture logged on with SAP_USER / SAP_PASSWORD /
    #         SAP_CLIENT / SAP_LANGUAGE; with attach mode on an open session it did nothing. (A test that records the logon
    #         itself asks for `sap` instead.) In the spec: expect(sap.locator(IDS.commandField)).toExist() - the command
    #         field exists on every screen once you are in.
    Given I am logged on to SAP
    Then the command field is available

    # ---- 2. startTransaction: like typing /nVA01 + Enter. Every call below waits for SAP by itself - there is not a
    #         single sleep here. In the spec the title assertion was expect(sap).toHaveTitle(/Create Sales Order/i), an
    #         assertion that retries until it holds (5 s by default; { timeout } changes it).
    When I open transaction "VA01"
    Then the screen title contains "Create Sales Order"

    # ---- 3. Finding controls three ways: by technical id, by the label the user sees, by tooltip / text.
    #         By id + setText (the recorder's vocabulary: setText, press, sendVKey ... works as is):
    When I enter "OR" in the field with id "wnd[0]/usr/ctxtVBAK-AUART"
    #         The same by locator: fill() knows what to do for a text field, a drop-down, a checkbox:
    And I enter "1000" in the field with id "wnd[0]/usr/ctxtVBAK-VKORG"
    And I enter "10" in the field with id "wnd[0]/usr/ctxtVBAK-VTWEG"
    And I enter "00" in the field with id "wnd[0]/usr/ctxtVBAK-SPART"

    # ---- 4. sendVKey: a function key to the main window (0 Enter, 3 Back, 8 Execute, 11 Save, 12 Cancel).
    And I press Enter

    #         By label: the field next to the text "Sold-To Party" (the label follows SAP_LANGUAGE):
    And I enter "1000" in the field labelled "Sold-To Party"
    And I enter "TG11" in the field with id "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]"
    And I enter "5" in the field with id "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/txtRV45A-KWMENG[3,0]"

    # ---- 5. Diagnostics: when a control is NOT on the screen, the assertion says what IS - title, status bar, texts with
    #         their ids and the closest matches - so the test can be repaired without opening SAP. In the spec this was
    #         TS sample code, not a flow step, so it stays a comment here: it deliberately asserted a text that does
    #         not exist on this screen (sap.getByText('Delivery address')), caught the failure, and checked the message
    #         contained 'On the screen now (wnd[0]): title' (+ status bar, "texts (N): ..." and "Closest to ...").
    #         The same happens for toHaveText, toContainText, toBeEditable and toBeChecked, and for the pop-up (wnd[1])
    #         when one is in front. A scenario cannot "expect a step to fail" in the shared vocabulary, so there is
    #         no step for it below - the behaviour is the framework's, exercised by the framework's own test suites.

    # ---- 6. Evidence: a screenshot that goes into the test report (`npx playwright show-report`). In the spec:
    #         await sap.evidence('order filled in'). SAP_GUI_EVIDENCE decides what is taken on its own; a feature has
    #         no evidence step in the shared vocabulary, so this stays a comment.

    # ---- 7. press / getByTooltip: toolbar buttons have no text, they are found by tooltip. click() presses a button,
    #         selects a tab, ticks a checkbox - it chooses by the control's type.
    When I click the toolbar button "Save"

    # ---- 8. The status bar: S success, E error, W warning, I information, A abort. The assertion waits for SAP's answer.
    Then the status bar shows a success message containing "has been saved"

    # ---- 9. Cleanup registration: read the order number SAP reported and say how to undo it. The cleanup runs after
    #         the scenario - passed or failed, and after every retry - so test orders do not pile up (SAP_GUI_CLEANUP=off
    #         keeps them; SAP_GUI_CLEANUP_FAILURE=warn stops a failed cleanup from failing the test). In the spec:
    #           const orderNo = await sapData.captureFromStatusBar('SalesOrder', CONSTANTS.expected.saved, {
    #             cleanup: async (s) => { await s.startTransaction('VA02'); await s.getByLabel('Order').fill(orderNo);
    #               await s.sendVKey(0); await s.getByTooltip('Delete').click();
    #               await s.locator(IDS.deleteConfirmYes).press(); // the confirmation pop-up
    #               await expect(s).toHaveStatusMessage(/has been deleted/i, { type: 'S' }); } });
    #           expect(orderNo).toMatch(/^\d+$/);
    #           await sap.evidence(`order ${orderNo} saved`);
    #         The shared vocabulary's form of the same registration is the step below (its cleanup deletes the order
    #         through VA02 exactly as the spec's cleanup: callback did, including pressing "Yes" in the pop-up).
    And the saved sales order is registered for cleanup as "order"
