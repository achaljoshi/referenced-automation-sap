# Converted from examples/va01_create_order.vbs by sap-vbs-to-playwright (feature mode).
# Review before committing:
#  - reads SAP_CLIENT, SAP_USER, SAP_PASSWORD, SAP_LANGUAGE from the environment through {{env:...}} placeholders in the steps; none of those values is stored here
#  - recorded default for SAP_CLIENT: '100' (the step reads {{env:SAP_CLIENT}}; set the variable to override it)
#  - recorded default for SAP_USER: 'TESTUSER' (the step reads {{env:SAP_USER}}; set the variable to override it)
#  - recorded default for SAP_LANGUAGE: 'EN' (the step reads {{env:SAP_LANGUAGE}}; set the variable to override it)
#  - session: sap (the recording contains the logon): the test starts on whatever the connection shows - the logon screen with SAP_GUI_MODE=open; in attach mode be on the logon screen too
#  - no waits are needed: every step waits for SAP to be idle and for its element to exist
#  - line 18: the recorded value for "wnd[0]/usr/pwdRSYST-BCODE" was replaced with env SAP_PASSWORD - it is not in the generated file
Feature: recorded: va01_create_order

  @sapgui-sample
  Scenario: recorded: va01_create_order @sapgui-sample
    When I call the method "maximize" on "wnd[0]"
    When I set the text of "wnd[0]/usr/txtRSYST-MANDT" to "{{env:SAP_CLIENT}}"
    When I set the text of "wnd[0]/usr/txtRSYST-BNAME" to "{{env:SAP_USER}}"
    When I set the text of "wnd[0]/usr/pwdRSYST-BCODE" to "{{env:SAP_PASSWORD}}"
    When I set the text of "wnd[0]/usr/txtRSYST-LANGU" to "{{env:SAP_LANGUAGE}}"
    When I send VKey 0 on the window
    When I set the text of "wnd[0]/tbar[0]/okcd" to "/nVA01"
    When I send VKey 0 on the window
    When I set the text of "wnd[0]/usr/ctxtVBAK-AUART" to "OR"
    When I set the text of "wnd[0]/usr/ctxtVBAK-VKORG" to "1000"
    When I set the text of "wnd[0]/usr/ctxtVBAK-VTWEG" to "10"
    When I set the text of "wnd[0]/usr/ctxtVBAK-SPART" to "00"
    When I set focus on "wnd[0]/usr/ctxtVBAK-SPART"
    When I set the property "caretPosition" of "wnd[0]/usr/ctxtVBAK-SPART" to "2"
    When I send VKey 0 on the window
    # WScript.Sleep(500) dropped - waiting for SAP is automatic, a fixed sleep is either too short or too slow
    When I set the text of "wnd[0]/usr/ctxtKUAGV-KUNNR" to "1000"
    When I set the property "columns.elementAt(1).width" of "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG" to "18"
    When I set the text of "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]" to "TG11"
    When I set the text of "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/txtRV45A-KWMENG[3,0]" to "5"
    When I press "wnd[0]/tbar[0]/btn[11]"
    Then the status bar matches "has been saved"
