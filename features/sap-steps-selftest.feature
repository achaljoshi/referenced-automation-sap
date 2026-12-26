Feature: The reusable SAP step vocabulary, tested against itself
  Self-referential scenarios converted from tests/gui/steps.spec.ts: each scenario writes a small plain
  Playwright spec that drives registerSapSteps (from the built package) against the in-memory simulator,
  runs it in a nested Playwright run, and asserts on what that run reported. No real SAP GUI is involved.

  Scenario: the vocabulary is stable (a rename would silently break every feature file that uses it)
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("the vocabulary is stable (a rename would silently break every feature file that uses it)", () => {
          expect([...registry().steps.keys()].sort()).toEqual(
            [
              'I am logged on to SAP',
              'I click the toolbar button {string}',
              'I click {string}',
              'I enter the remembered {string} in the field labelled {string}',
              'I enter {string} in the field labelled {string}',
              'I enter {string} in the field with id {string}',
              'I go back',
              'I open transaction {string}',
              'I press Enter',
              'I remember the number from the status bar matching {string} as {string}',
              'I tick the checkbox {string}',
              'the field labelled {string} contains {string}',
              'the screen title contains {string}',
              'the screen title does not contain {string}',
              'the status bar does not show an error',
              'the status bar does not show an error right now',
              'the status bar shows a success message containing {string}',
              'the status bar shows {string}',
            ].sort(),
          );
        });
      
      """
    When I run the nested specs
    Then the nested test "the vocabulary is stable (a rename would silently break every feature file that uses it)" passed

  Scenario: a whole feature, step by step: log on, create an order, read the number, check the result
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("a whole feature, step by step: log on, create an order, read the number, check the result", async () => {
          const { run } = registry();
          const { fixtures, sap } = await loggedOn();
          await run('I am logged on to SAP', fixtures);
          await run('I open transaction {string}', fixtures, 'VA01');
          await run('I enter {string} in the field labelled {string}', fixtures, 'OR', 'Order Type');
          await run(
            'I enter {string} in the field labelled {string}',
            fixtures,
            '1000',
            'Sales Organization',
          );
          await run('I press Enter', fixtures);
          await run('I enter {string} in the field labelled {string}', fixtures, '1000', 'Sold-To Party');
          await run(
            'I enter {string} in the field labelled {string}',
            fixtures,
            'E2E-REF',
            'Customer Reference',
          );
          await run(
            'the field labelled {string} contains {string}',
            fixtures,
            'Customer Reference',
            'E2E-REF',
          );
          await run('I click the toolbar button {string}', fixtures, 'Save');
          await run(
            'the status bar shows a success message containing {string}',
            fixtures,
            'has been saved',
          );
          await run('the status bar does not show an error', fixtures);
          await run('the screen title contains {string}', fixtures, 'Create Standard Order');
          await run('the screen title does not contain {string}', fixtures, 'SAP Easy Access');
          await expect(run('the screen title does not contain {string}', fixtures, 'Create Standard Order')).rejects.toThrow();
          await run(
            'I remember the number from the status bar matching {string} as {string}',
            fixtures,
            'Order (\\d+)',
            'order',
          );
          expect(fixtures.sapScenario.get('order')).toBe('4711');
          expect(fixtures.vars.get('order')).toBe('4711'); // also a {{placeholder}} for steps from the UI and API libraries
          expect(sap.journalText()).toContain('VA01');
        });
      
      """
    When I run the nested specs
    Then the nested test "a whole feature, step by step: log on, create an order, read the number, check the result" passed

  Scenario: every string in a step understands {{placeholders}}: saved values, random data, the remembered order number
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("every string in a step understands {{placeholders}}: saved values, random data, the remembered order number", async () => {
          const { run } = registry();
          const { fixtures } = await loggedOn();
          await run('I am logged on to SAP', fixtures);
          fixtures.vars.set('org', '1000');
          await run('I open transaction {string}', fixtures, 'VA01');
          await run('I enter {string} in the field labelled {string}', fixtures, 'OR', 'Order Type');
          await run(
            'I enter {string} in the field labelled {string}',
            fixtures,
            '{{org}}',
            'Sales Organization',
          );
          await run(
            'the field labelled {string} contains {string}',
            fixtures,
            'Sales Organization',
            '{{org}}',
          );
          await run('I press Enter', fixtures);
          await run('I enter {string} in the field labelled {string}', fixtures, '1000', 'Sold-To Party');
          await run(
            'I enter {string} in the field labelled {string}',
            fixtures,
            'REF-{{random:alnum(6)}}',
            'Customer Reference',
          );
          const reference = await fixtures.sap.getByLabel('Customer Reference').text();
          expect(reference).toMatch(/^REF-[A-Za-z0-9]{6}$/);
          await run('I click the toolbar button {string}', fixtures, 'Save');
          await run(
            'I remember the number from the status bar matching {string} as {string}',
            fixtures,
            'Order (\\d+)',
            'order',
          );
          await run('the status bar shows {string}', fixtures, 'Order {{order}} has been saved');
          await expect(
            run(
              'I enter {string} in the field labelled {string}',
              fixtures,
              '{{neverSet}}',
              'Sold-To Party',
            ),
          ).rejects.toThrow(/No scenario variable "neverSet"/);
        });
      
      """
    When I run the nested specs
    Then the nested test "every string in a step understands {{placeholders}}: saved values, random data, the remembered order number" passed

  Scenario: a value saved in `vars` by another library can be entered with the "remembered" step
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("a value saved in `vars` by another library can be entered with the \"remembered\" step", async () => {
          const { run } = registry();
          const { fixtures } = await loggedOn();
          await run('I am logged on to SAP', fixtures);
          await run('I open transaction {string}', fixtures, 'VA01');
          await run('I enter {string} in the field labelled {string}', fixtures, 'OR', 'Order Type');
          await run('I press Enter', fixtures);
          fixtures.vars.set('customer', '1000'); // e.g. remembered from an API response by the API step library
          await run(
            'I enter the remembered {string} in the field labelled {string}',
            fixtures,
            'customer',
            'Sold-To Party',
          );
          expect(await fixtures.sap.getByLabel('Sold-To Party').text()).toBe('1000');
        });
      
      """
    When I run the nested specs
    Then the nested test "a value saved in `vars` by another library can be entered with the \"remembered\" step" passed

  Scenario: remembered values can be used by a later step; asking for one that was never remembered says how to remember it
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("remembered values can be used by a later step; asking for one that was never remembered says how to remember it", async () => {
          const { run } = registry();
          const { fixtures } = await loggedOn();
          await run('I am logged on to SAP', fixtures);
          await run('I open transaction {string}', fixtures, 'VA01');
          await run('I enter {string} in the field labelled {string}', fixtures, 'OR', 'Order Type');
          await run('I press Enter', fixtures);
          fixtures.sapScenario.set('customer', '1000');
          await run(
            'I enter the remembered {string} in the field labelled {string}',
            fixtures,
            'customer',
            'Sold-To Party',
          );
          await expect(
            run(
              'I enter the remembered {string} in the field labelled {string}',
              fixtures,
              'nothing',
              'Sold-To Party',
            ),
          ).rejects.toThrow(
            /nothing was remembered as "nothing".*I remember the number from the status bar/,
          );
        });
      
      """
    When I run the nested specs
    Then the nested test "remembered values can be used by a later step; asking for one that was never remembered says how to remember it" passed

  Scenario: negative controls: a wrong expectation fails, and says what SAP actually showed
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("negative controls: a wrong expectation fails, and says what SAP actually showed", async () => {
          const { run } = registry();
          const { fixtures } = await loggedOn();
          await run('I am logged on to SAP', fixtures);
          await expect(
            run('the status bar shows a success message containing {string}', fixtures, 'has been saved'),
          ).rejects.toThrow();
          await expect(
            run('the field labelled {string} contains {string}', fixtures, 'Ghost field', 'x'),
          ).rejects.toThrow();
          await expect(
            run(
              'I remember the number from the status bar matching {string} as {string}',
              fixtures,
              'Order (\\d+)',
              'order',
            ),
          ).rejects.toThrow(/does not match Order/);
        });
      
      """
    When I run the nested specs
    Then the nested test "negative controls: a wrong expectation fails, and says what SAP actually showed" passed

  Scenario: "I am logged on" does nothing to a session that already is, and fails clearly without credentials
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("\"I am logged on\" does nothing to a session that already is, and fails clearly without credentials", async () => {
          const { run } = registry();
          const { fixtures, fake } = await loggedOn();
          await run('I am logged on to SAP', fixtures);
          const calls = fake.calls.length;
          await run('I am logged on to SAP', fixtures);
          expect(fake.calls.length).toBe(calls);
      
          const fresh = createSampleSapSystem({ transitionDelayMs: 0 });
          const sap = await SapGuiSession.attach(fresh, FAST);
          delete process.env.SAP_USER;
          delete process.env.SAP_PASSWORD;
          await expect(run('I am logged on to SAP', { sap, sapScenario: new Map() })).rejects.toThrow(
            /SAP_USER and SAP_PASSWORD must both be set/,
          );
        });
      
      """
    When I run the nested specs
    Then the nested test "\"I am logged on\" does nothing to a session that already is, and fails clearly without credentials" passed

  Scenario: an error that arrives after the screen has not settled yet is caught (the old `not.toHaveStatusMessage` passed on the empty status bar)
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("an error that arrives after the screen has not settled yet is caught (the old `not.toHaveStatusMessage` passed on the empty status bar)", async () => {
          const fixtures = await setup(lagging('E', 'Customer 1000 is blocked'));
          await fixtures.sap.press('wnd[0]/tbar[0]/btn[11]'); // returns at once: the answer is 150 ms away
          await expect(check(fixtures)).rejects.toThrow(/\[E\] Customer 1000 is blocked/);
        });
      
      """
    When I run the nested specs
    Then the nested test "an error that arrives after the screen has not settled yet is caught (the old `not.toHaveStatusMessage` passed on the empty status bar)" passed

  Scenario: an abort message (type A) is an error too - the old check only looked at E
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("an abort message (type A) is an error too - the old check only looked at E", async () => {
          const fixtures = await setup(lagging('A', 'Runtime error: SAPSQL_ARRAY_INSERT_DUPREC', 20));
          await fixtures.sap.press('wnd[0]/tbar[0]/btn[11]');
          await expect(check(fixtures)).rejects.toThrow(/\[A\] Runtime error/);
        });
      
      """
    When I run the nested specs
    Then the nested test "an abort message (type A) is an error too - the old check only looked at E" passed

  Scenario: waits for the outcome and then passes when it is a success (S) message
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("waits for the outcome and then passes when it is a success (S) message", async () => {
          const fixtures = await setup(lagging('S', 'Order 4711 has been saved'));
          await fixtures.sap.press('wnd[0]/tbar[0]/btn[11]');
          await expect(check(fixtures)).resolves.toBeUndefined();
        });
      
      """
    When I run the nested specs
    Then the nested test "waits for the outcome and then passes when it is a success (S) message" passed

  Scenario: passes when the screen moved on with no message at all (an empty status bar after the answer arrived)
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("passes when the screen moved on with no message at all (an empty status bar after the answer arrived)", async () => {
          const fixtures = await setup(lagging(undefined, undefined, 60));
          await fixtures.sap.press('wnd[0]/tbar[0]/btn[11]');
          await expect(check(fixtures)).resolves.toBeUndefined();
        });
      
      """
    When I run the nested specs
    Then the nested test "passes when the screen moved on with no message at all (an empty status bar after the answer arrived)" passed

  Scenario: FAILS when nothing at all is observed: an empty status bar on an unchanged screen proves nothing
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("FAILS when nothing at all is observed: an empty status bar on an unchanged screen proves nothing", async () => {
          const fake = lagging('S', 'unused', 60);
          const fixtures = await setup(fake);
          const start = Date.now();
          await expect(registry().run('the status bar does not show an error', fixtures)).rejects.toThrow(/nothing shows that SAP has answered/);
          expect(Date.now() - start).toBeGreaterThanOrEqual(4_000); // it kept looking for the whole (default 5 s) window
        });
      
      """
    When I run the nested specs
    Then the nested test "FAILS when nothing at all is observed: an empty status bar on an unchanged screen proves nothing" passed

  Scenario: "... right now" is the old instant check (still catching E and A) for the cases that truly have nothing to wait for
    Given a new nested run
    And a nested spec "steps.spec.js":
      """
      const { test, expect, registerSapSteps, createSampleSapSystem, FakeSapGui, SapGuiSession } = require(__FRAMEWORK__);
      const { placeholders } = require(__UTILS__);
      const FAST = { timeoutMs: 1500, pollMs: 10 };
      function registry() {
        const steps = new Map();
        const add = (_kind) => (pattern, implementation) => void steps.set(String(pattern), implementation);
        registerSapSteps({ Given: add('Given'), When: add('When'), Then: add('Then') });
        return {
          steps,
          run: async (pattern, fixtures, ...parameters) => {
            const step = steps.get(pattern);
            if (!step) throw new Error('no step "' + pattern + '"');
            await step(fixtures, ...parameters);
          },
        };
      }
      async function loggedOn() {
        const fake = createSampleSapSystem({ transitionDelayMs: 20 });
        const sap = await SapGuiSession.attach(fake, FAST);
        process.env.SAP_USER = 'TESTUSER';
        process.env.SAP_PASSWORD = 'correct-horse';
        process.env.SAP_CLIENT = '100';
        return { sap, fake, fixtures: { sap, sapScenario: new Map(), vars: new placeholders.ScenarioVariables() } };
      }
      test.afterEach(() => { for (const k of ['SAP_USER', 'SAP_PASSWORD', 'SAP_CLIENT']) delete process.env[k]; });
      const lagging = (type, text, lag = 150) => new FakeSapGui({
        start: 'a', transitionDelayMs: 0, responseLagMs: lag,
        screens: [
          { name: 'a', context: { transaction: 'ZA', program: 'PA', screen: '0100' }, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'A' } }, 'wnd[0]/tbar[0]/btn[11]': { type: 'GuiButton', props: { tooltip: 'Save' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar' } }, onPress: { 'wnd[0]/tbar[0]/btn[11]': () => 'b' } },
          { name: 'b', context: { transaction: 'ZA', program: 'PB', screen: '0200' }, status: text, elements: { 'wnd[0]': { type: 'GuiMainWindow', props: { text: 'B' } }, 'wnd[0]/sbar': { type: 'GuiStatusbar', props: type ? { messageType: type } : {} } } },
        ],
      });
      const setup = async (fake) => ({ sap: await SapGuiSession.attach(fake, { ...FAST, roundTripWaitMs: 0 }), vars: new placeholders.ScenarioVariables(), sapScenario: new Map() });
      const check = (fixtures) => registry().run('the status bar does not show an error', fixtures);
      
      test("\"... right now\" is the old instant check (still catching E and A) for the cases that truly have nothing to wait for", async () => {
          const fixtures = await setup(lagging('E', 'Customer 1000 is blocked', 0));
          await fixtures.sap.press('wnd[0]/tbar[0]/btn[11]');
          await expect(registry().run('the status bar does not show an error right now', fixtures)).rejects.toThrow(/\[E\]/);
          const quiet = await setup(lagging('S', 'unused', 60));
          await expect(registry().run('the status bar does not show an error right now', quiet)).resolves.toBeUndefined();
        });
      
      """
    When I run the nested specs
    Then the nested test "\"... right now\" is the old instant check (still catching E and A) for the cases that truly have nothing to wait for" passed

