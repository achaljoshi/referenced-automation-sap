# TEMPLATE - create a sales order (the feature form of the old tests/sapgui/03_create_sales_order.TEMPLATE.spec.ts)
#
# STEP 3 - a TEMPLATE for your own business flow, written the way every flow should be:
# the ids live in page objects (tests/sapgui/pages/), the test reads as intent, assertions retry.
#
# The ids in pages/SalesOrderPages.ts are the ones SAP's standard VA01 screens use, but your
# system's screens, mandatory fields and customising will differ - so this is switched off
# against a real SAP until you have made it yours:
#   1. record your own flow (see README), or `npm run doctor -- --dump` on each screen
#   2. fix the ids/values in pages/
#   3. set SAP_RUN_TEMPLATES=true
# It always runs against the built-in simulator (SAP_GUI_SIMULATOR=true).
#
# The original spec's guard, quoted verbatim (a feature file has no test.skip; this file lives in
# features/examples/, which playwright.config does not glob, so it is documentation-only and never runs):
#   test.skip(!env.getBoolean('SAP_GUI_SIMULATOR', false) && !env.getBoolean('SAP_RUN_TEMPLATES', false), 'template - adapt pages/SalesOrderPages.ts to your system, then set SAP_RUN_TEMPLATES=true');
# To use it: copy this file to features/<your-flow>.feature, adapt the values, and run it there.
#
# CONSTANTS - what this flow types and expects: change a value here and every step that uses it follows
# (the converters write the same shape). In the spec these were a CONSTANTS object; in a feature they are
# the values in the steps below:
#   order:    type 'OR', salesOrg '1000', channel '10', division '00', customer '1000',
#             item { material 'TG11', quantity '5' }
#   expected: saved /has been saved/i
#
# Anything SAP may put in front of a step is dealt with once, in the spec by a pop-up handler:
#   sap.onPopup('system message', { title: /System Message/i }, (s) => new SystemMessagePopup(s).dismiss());
# A feature has no pop-up-handler registration step in the shared vocabulary, so that line stays a
# comment here: register the handler in your project's steps/fixtures if your system raises it.
#
# The spec's page-object calls and their feature form below:
#   new EasyAccessPage(sap).open('VA01')                    -> I open transaction "VA01"
#   new CreateOrderInitialPage(sap).waitUntilDisplayed()    -> (the steps wait for their screen by themselves)
#   initial.enter({ type, salesOrg, channel, division })    -> the four "I enter ... in the field labelled ..." steps
#   order.customer.fill(customer)                           -> I enter "1000" in the field labelled "Sold-To Party"
#   order.addItem(0, item)                                  -> the material/quantity steps (table cells, by id in the spec's page object)
#   sap.evidence('order filled in')                         -> (evidence is taken by the framework; SAP_GUI_EVIDENCE decides)
#   order.save.click()                                      -> I click the toolbar button "Save"
#   expect(sap).toHaveStatusMessage(CONSTANTS.expected.saved, { type: 'S' })
#                                                           -> the status bar shows a success message containing "has been saved"

@sapgui @template
Feature: Create a sales order (template)
  As a sales administrator
  I want to create sales orders in SAP
  So that customers' orders are recorded

  Background:
    Given I am logged on to SAP

  Scenario: creates a standard sales order
    When I open transaction "VA01"
    And I enter "OR" in the field labelled "Order Type"
    And I enter "1000" in the field labelled "Sales Organization"
    And I enter "10" in the field labelled "Distribution Channel"
    And I enter "00" in the field labelled "Division"
    And I press Enter
    And I enter "1000" in the field labelled "Sold-To Party"
    # order.addItem(0, { material: 'TG11', quantity: '5' }): the item table cells have no labels on the
    # VA01 overview screen, so in the spec they are filled through the page object's table; a project
    # copying this template adds its own item step (or a page-object-backed step) for these two values:
    #   material 'TG11', quantity '5'
    And I click the toolbar button "Save"
    Then the status bar shows a success message containing "has been saved"
