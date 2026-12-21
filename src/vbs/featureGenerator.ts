import { assertionLines, fixtureNote, generateFromSteps, hasAssertion, NO_ASSERTION_TODO, type GenerateOptions } from './generator';
import { propertyName } from './names';
import { TABLE_CELL } from './names';
import { parseVbs, type ParseWarning, type Step } from './parser';

/**
 * Recording -> Gherkin feature, in the recorded-steps vocabulary (`registerRecordedSapSteps` in src/gui/steps.ts).
 *
 * The conversion reuses the flat spec generator with `inline: true`, so the body statements it translates are
 * exactly the statements the generated spec would run - same secret protection, same parameter rules, same
 * warnings. Each statement becomes one recorded step; a statement that has no step equivalent (a variable
 * expression, a `sap.call` whose arguments do not fit the vocabulary, ...) is NOT dropped: it becomes a
 * `# TODO(converter): ...` comment in the feature quoting the original statement, and is counted in `todos`.
 *
 * Secrets and settings never appear as literals: an `env.get('X', 'default')` read in the body becomes the
 * placeholder `{{env:X}}` in the step value (the BDD fixtures resolve it, with SAP_USER / SAP_PASSWORD /
 * SAP_CLIENT defaults), and the recorded default is written in a header comment so a reader can see what the
 * recording used without the value becoming a step literal anyone could mistake for the real setting.
 */

export interface FeatureGenerateOptions extends GenerateOptions {
  /** Turn every recorded literal typed into a field into a `<column>` of a Scenario Outline (the recorded row is returned in `data`). */
  dataDriven?: boolean;
}

export interface GeneratedFeature {
  /** The whole .feature file. */
  feature: string;
  /** How many `# TODO(converter):` comments the feature carries - statements (or the missing assertion) a human must convert by hand. */
  todos: number;
  warnings: ParseWarning[];
  /** The environment variables the steps read through `{{env:...}}` placeholders. */
  envVars: string[];
  /** The session fixture the equivalent spec would use: 'sap' (the recording logs on) or 'loggedInSap' (it starts inside SAP). */
  fixture: 'sap' | 'loggedInSap';
  /** Only with `dataDriven`: the columns of the Scenario Outline and its one recorded row. */
  data?: { columns: string[]; rows: Array<Record<string, string>> };
}

/** A value as it appears in a generated body statement, decoded. */
type BodyValue =
  | { kind: 'string'; value: string }
  | { kind: 'number'; value: number }
  | { kind: 'boolean'; value: boolean }
  | { kind: 'env'; envVar: string; recordedDefault?: string }
  | { kind: 'raw'; text: string };

/** Splits a call's argument list on top-level commas (quotes and parentheses are respected). */
function splitArgs(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inString = false;
  let current = '';
  for (let i = 0; i < text.length; i++) {
    const ch = text[i] as string;
    if (inString) {
      current += ch;
      if (ch === '\\') current += text[++i] ?? '';
      else if (ch === "'") inString = false;
      continue;
    }
    if (ch === "'") inString = true;
    else if (ch === '(' || ch === '[') depth++;
    else if (ch === ')' || ch === ']') depth--;
    if (ch === ',' && depth === 0) {
      parts.push(current.trim());
      current = '';
    } else current += ch;
  }
  if (current.trim() !== '') parts.push(current.trim());
  return parts;
}

/** Decodes a JavaScript string literal as the generator's `quote()` wrote it. */
function unquote(text: string): string | undefined {
  if (!/^'(?:[^'\\]|\\.)*'$/.test(text)) return undefined;
  return text.slice(1, -1).replace(/\\(.)/g, (_m, ch: string) => (ch === 'n' ? '\n' : ch === 'r' ? '\r' : ch === 't' ? '\t' : ch));
}

function parseBodyValue(text: string): BodyValue {
  const trimmed = text.trim();
  const str = unquote(trimmed);
  if (str !== undefined) return { kind: 'string', value: str };
  if (/^-?\d+(\.\d+)?$/.test(trimmed)) return { kind: 'number', value: Number(trimmed) };
  if (trimmed === 'true' || trimmed === 'false') return { kind: 'boolean', value: trimmed === 'true' };
  const env = /^env\.get\(('(?:[^'\\]|\\.)*')(?:\s*,\s*(.+))?\)$/.exec(trimmed);
  if (env) {
    const recordedDefault = env[2] !== undefined ? unquote(env[2].trim()) : undefined;
    return { kind: 'env', envVar: unquote(env[1] as string) as string, ...(recordedDefault !== undefined ? { recordedDefault } : {}) };
  }
  return { kind: 'raw', text: trimmed };
}

/** A value as Gherkin step text: env reads become placeholders, everything else its plain text. */
function stepText(value: BodyValue, defaults: Map<string, string>): string | undefined {
  switch (value.kind) {
    case 'string':
      return value.value;
    case 'number':
      return String(value.value);
    case 'boolean':
      return String(value.value);
    case 'env':
      if (value.recordedDefault !== undefined && !defaults.has(value.envVar)) defaults.set(value.envVar, value.recordedDefault);
      return `{{env:${value.envVar}}}`;
    case 'raw':
      return undefined;
  }
}

/** Escapes a value for a double-quoted Gherkin string. */
const gherkin = (value: string): string => value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');

/** A regex argument of an assertion line (`/src/i` or `new RegExp('src', 'i')`) as its source text. */
function patternSource(text: string): string | undefined {
  const literal = /^\/(.*)\/[a-z]*$/.exec(text.trim());
  if (literal) return literal[1] as string;
  const constructed = /^new RegExp\(('(?:[^'\\]|\\.)*')(?:\s*,\s*'(?:[^'\\]|\\.)*')?\)$/.exec(text.trim());
  if (constructed) return unquote(constructed[1] as string);
  return undefined;
}

export function generateFeatureFromSteps(recorded: Step[], parseWarnings: ParseWarning[], options: FeatureGenerateOptions): GeneratedFeature {
  // inline: ids and values where they are used - the statements below are parsed back into steps.
  const generated = generateFromSteps(recorded, parseWarnings, { ...options, inline: true });
  const defaults = new Map<string, string>();
  const steps: string[] = [];
  let todos = 0;
  const todo = (text: string) => {
    todos++;
    steps.push(`# TODO(converter): ${text}`);
  };

  // Data-driven columns, named the way the page-object/data mode names them (one column per control, cells carry coordinates).
  const columns: string[] = [];
  const row: Record<string, string> = {};
  const usedColumns = new Set<string>();
  const columnFor = (id: string): string => {
    const cell = TABLE_CELL.exec(id);
    const base = cell ? `${propertyName(cell[2] as string)}_c${cell[3]}r${cell[4]}` : propertyName(id);
    let col = base;
    for (let n = 2; usedColumns.has(col); n++) col = `${base}_${n}`;
    usedColumns.add(col);
    columns.push(col);
    return col;
  };

  if (generated.fixture === 'loggedInSap') steps.push('Given I am logged on to SAP');

  const body = generated.body;
  for (let i = 0; i < body.length; i++) {
    const rawLine = body[i] as string;
    const line = rawLine.replace(/\s*\/\/ vbs:\d+\s*$/, '').trim();
    // The unsupported-line pair: the TODO line, then its reason indented under it.
    const manual = /^\/\/ TODO\(manual, vbs:(\d+)\): (.*)$/.exec(line);
    if (manual) {
      const reason = /^\/\/\s+(.*)$/.exec((body[i + 1] ?? '').trim());
      todo(`${manual[2]} (vbs:${manual[1]}${reason ? ` - ${reason[1]}` : ''})`);
      if (reason) i++;
      continue;
    }
    if (line.startsWith('//')) {
      // A recording comment, or the note that a WScript.Sleep was dropped: kept as a feature comment, not a step.
      steps.push(`# ${line.replace(/^\/\/\s?/, '')}`);
      continue;
    }
    const statement = line.endsWith(';') ? line.slice(0, -1) : line;
    let m: RegExpExecArray | null;

    if ((m = /^await sap\.setText\((.+)\)$/.exec(statement))) {
      const [idArg, valueArg] = splitArgs(m[1] as string);
      const id = idArg !== undefined ? unquote(idArg) : undefined;
      const value = valueArg !== undefined ? parseBodyValue(valueArg) : undefined;
      const text = value ? stepText(value, defaults) : undefined;
      if (id === undefined || text === undefined) {
        todo(`could not map statement: ${line}`);
      } else if (options.dataDriven && value?.kind === 'string') {
        const col = columnFor(id);
        row[col] = value.value;
        steps.push(`When I set the text of "${gherkin(id)}" to "<${col}>"`);
      } else {
        steps.push(`When I set the text of "${gherkin(id)}" to "${gherkin(text as string)}"`);
      }
      continue;
    }
    if ((m = /^await sap\.press\((.+)\)$/.exec(statement)) && unquote(m[1] as string) !== undefined) {
      steps.push(`When I press "${gherkin(unquote(m[1] as string) as string)}"`);
      continue;
    }
    if ((m = /^await sap\.select\((.+)\)$/.exec(statement)) && unquote(m[1] as string) !== undefined) {
      steps.push(`When I select "${gherkin(unquote(m[1] as string) as string)}"`);
      continue;
    }
    if ((m = /^await sap\.setFocus\((.+)\)$/.exec(statement)) && unquote(m[1] as string) !== undefined) {
      steps.push(`When I set focus on "${gherkin(unquote(m[1] as string) as string)}"`);
      continue;
    }
    if ((m = /^await sap\.setSelected\((.+)\)$/.exec(statement))) {
      const [idArg, valueArg] = splitArgs(m[1] as string);
      const id = idArg !== undefined ? unquote(idArg) : undefined;
      const value = valueArg !== undefined ? parseBodyValue(valueArg) : undefined;
      const text = value ? stepText(value, defaults) : undefined;
      if (id === undefined || text === undefined) todo(`could not map statement: ${line}`);
      else steps.push(`When I set the property "selected" of "${gherkin(id)}" to "${gherkin(text)}"`);
      continue;
    }
    if ((m = /^await sap\.set\((.+)\)$/.exec(statement))) {
      const [idArg, propArg, valueArg] = splitArgs(m[1] as string);
      const id = idArg !== undefined ? unquote(idArg) : undefined;
      const prop = propArg !== undefined ? unquote(propArg) : undefined;
      const value = valueArg !== undefined ? parseBodyValue(valueArg) : undefined;
      const text = value ? stepText(value, defaults) : undefined;
      if (id === undefined || prop === undefined || text === undefined) todo(`could not map statement: ${line}`);
      else steps.push(`When I set the property "${gherkin(prop)}" of "${gherkin(id)}" to "${gherkin(text)}"`);
      continue;
    }
    if ((m = /^await sap\.sendVKey\((.+)\)$/.exec(statement))) {
      const args = splitArgs(m[1] as string);
      const code = args[0] !== undefined ? parseBodyValue(args[0]) : undefined;
      const id = args[1] !== undefined ? unquote(args[1]) : undefined;
      if (code?.kind !== 'number' || (args.length > 1 && id === undefined)) todo(`could not map statement: ${line}`);
      else if (args.length > 1) steps.push(`When I send VKey ${code.value} on "${gherkin(id as string)}"`);
      else steps.push(`When I send VKey ${code.value} on the window`);
      continue;
    }
    if ((m = /^await sap\.startTransaction\((.+)\)$/.exec(statement))) {
      const value = parseBodyValue(m[1] as string);
      const text = stepText(value, defaults);
      if (text === undefined) todo(`could not map statement: ${line}`);
      else steps.push(`When I start transaction "${gherkin(text)}"`);
      continue;
    }
    if ((m = /^(?:(let|const) )?(\w+)?\s*=?\s*await sap\.get\((.+)\)$/.exec(statement)) && m[2]) {
      const [idArg, propArg] = splitArgs(m[3] as string);
      const id = idArg !== undefined ? unquote(idArg) : undefined;
      const prop = propArg !== undefined ? unquote(propArg) : undefined;
      if (id === undefined || prop === undefined) todo(`could not map statement: ${line}`);
      else steps.push(`When I remember the property "${gherkin(prop)}" of "${gherkin(id)}" as "${gherkin(m[2])}"`);
      continue;
    }
    if ((m = /^(?:let )?(\w+) = await sap\.call\((.+)\)$/.exec(statement)) || (m = /^await sap\.call\((.+)\)$/.exec(statement))) {
      const into = m.length === 3 ? (m[1] as string) : undefined;
      const args = splitArgs((m.length === 3 ? m[2] : m[1]) as string);
      const id = args[0] !== undefined ? unquote(args[0]) : undefined;
      const method = args[1] !== undefined ? unquote(args[1]) : undefined;
      const rest = args.slice(2);
      const argValue = rest.length === 1 ? parseBodyValue(rest[0] as string) : undefined;
      const argText = argValue ? stepText(argValue, defaults) : undefined;
      if (id === undefined || method === undefined || rest.length > 1 || (rest.length === 1 && argText === undefined)) {
        todo(`could not map statement: ${line}`);
      } else {
        const target = id === '' ? 'the session' : `"${gherkin(id)}"`;
        const argPart = rest.length === 1 ? ` with argument "${gherkin(argText as string)}"` : '';
        const intoPart = into ? ` and remember the result as "${gherkin(into)}"` : '';
        steps.push(`When I call the method "${gherkin(method)}" on ${target}${argPart}${intoPart}`);
      }
      continue;
    }
    if ((m = /^(?:let )?(\w+) = (.+)$/.exec(statement))) {
      const value = parseBodyValue(m[2] as string);
      const text = stepText(value, defaults);
      if (text === undefined) todo(`could not map statement: ${line}`);
      else steps.push(`When I remember the value "${gherkin(text)}" as "${gherkin(m[1] as string)}"`);
      continue;
    }
    todo(`could not map statement: ${line}`);
  }

  // Assertions: the same lines the spec generator would append, as Then steps of the recorded vocabulary.
  if (hasAssertion(options)) {
    for (const assertionLine of assertionLines(options)) {
      let m: RegExpExecArray | null;
      if ((m = /^await expect\(sap\.getByText\((.+)\)\.first\(\)\)\.toExist\(\);$/.exec(assertionLine))) {
        const text = unquote(m[1] as string);
        if (text === undefined) todo(`could not map assertion: ${assertionLine}`);
        else steps.push(`Then the text "${gherkin(text)}" is on the screen`);
      } else if ((m = /^await expect\(sap\)\.toHaveTitle\((.+)\);$/.exec(assertionLine))) {
        const pattern = patternSource(m[1] as string);
        if (pattern === undefined) todo(`could not map assertion: ${assertionLine}`);
        else steps.push(`Then the title matches "${gherkin(pattern)}"`);
      } else if ((m = /^await expect\(sap\)\.toHaveStatusMessage\((.+)\);$/.exec(assertionLine))) {
        const pattern = patternSource(m[1] as string);
        if (pattern === undefined) todo(`could not map assertion: ${assertionLine}`);
        else steps.push(`Then the status bar matches "${gherkin(pattern)}"`);
      } else {
        todo(`could not map assertion: ${assertionLine}`);
      }
    }
  } else {
    todos++;
    steps.push(`# ${NO_ASSERTION_TODO}`);
    // With noAssertion: 'todo' (--allow-no-assertion) the TODO comment is all the feature gets, like the spec
    // mode leaving the guard out; by default the final step fails with the guard's message until a human adds a check.
    if (options.noAssertion !== 'todo') steps.push('Then the converted recording has no assertion yet');
  }

  const tag = options.tag ?? '@sapgui';
  const outline = (options.dataDriven ?? false) && columns.length > 0;
  const header = [
    `# Converted from ${options.sourceName ?? 'a SAP GUI Scripting recording'} by sap-vbs-to-playwright (feature mode).`,
    '# Review before committing:',
    ...(generated.envVars.length > 0
      ? [`#  - reads ${generated.envVars.join(', ')} from the environment through {{env:...}} placeholders in the steps; none of those values is stored here`]
      : []),
    ...[...defaults.entries()].map(([name, recorded]) => `#  - recorded default for ${name}: '${recorded}' (the step reads {{env:${name}}}; set the variable to override it)`),
    '#' + fixtureNote(generated.fixture, options.fixture).replace(/^\s*\*/, ''),
    '#  - no waits are needed: every step waits for SAP to be idle and for its element to exist',
    ...(options.dataDriven ? ['#  - page objects are generated for the step layer (--page-objects writes them next to this feature); this feature itself uses the recorded vocabulary'] : []),
    ...generated.warnings.map((w) => `#  - line ${w.line}: ${w.message}`),
  ];
  const feature = [
    ...header,
    `Feature: ${options.testName}`,
    '',
    `  ${tag}`,
    `  Scenario${outline ? ' Outline' : ''}: ${`${options.testName} ${tag}`.trim()}`,
    ...steps.map((step) => (step.startsWith('#') ? `    ${step}` : `    ${step}`)),
    ...(outline
      ? [
          '',
          '    Examples:',
          `      | ${columns.join(' | ')} |`,
          `      | ${columns.map((col) => (row[col] ?? '').replace(/\|/g, '\\|')).join(' | ')} |`,
        ]
      : []),
    '',
  ].join('\n');

  return {
    feature,
    todos,
    warnings: generated.warnings,
    envVars: generated.envVars,
    fixture: generated.fixture,
    ...(options.dataDriven ? { data: { columns, rows: [row] } } : {}),
  };
}

/** VBScript recording in, Gherkin feature out. */
export function convertVbsToFeature(source: string, options: FeatureGenerateOptions): GeneratedFeature {
  const { steps, warnings } = parseVbs(source);
  return generateFeatureFromSteps(steps, warnings, options);
}
