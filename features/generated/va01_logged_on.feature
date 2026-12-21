# Converted from examples/va01_logged_on.vbs by sap-vbs-to-playwright (feature mode).
# Review before committing:
#  - session: loggedInSap (the recording has no logon steps): the fixture logs on with SAP_USER / SAP_PASSWORD / SAP_CLIENT / SAP_LANGUAGE when SAP shows the logon screen and leaves an already logged-on session alone
#  - no waits are needed: every step waits for SAP to be idle and for its element to exist
Feature: recorded: va01_logged_on

  @sapgui-sample
  Scenario: recorded: va01_logged_on @sapgui-sample
    Given I am logged on to SAP
    When I call the method "maximize" on "wnd[0]"
    When I set the text of "wnd[0]/tbar[0]/okcd" to "/nVA01"
    When I send VKey 0 on the window
    When I set the text of "wnd[0]/usr/ctxtVBAK-AUART" to "OR"
    When I set the text of "wnd[0]/usr/ctxtVBAK-VKORG" to "1000"
    When I set the text of "wnd[0]/usr/ctxtVBAK-VTWEG" to "10"
    When I set the text of "wnd[0]/usr/ctxtVBAK-SPART" to "00"
    When I send VKey 0 on the window
    When I set the text of "wnd[0]/usr/ctxtKUAGV-KUNNR" to "1000"
    When I set the text of "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/ctxtRV45A-MABNR[1,0]" to "TG11"
    When I set the text of "wnd[0]/usr/tblSAPMV45ATCTRL_U_ERF_AUFTRAG/txtRV45A-KWMENG[3,0]" to "5"
    When I press "wnd[0]/tbar[0]/btn[11]"
    Then the title matches "Standard Order: Overview"
    Then the status bar matches "has been saved"
