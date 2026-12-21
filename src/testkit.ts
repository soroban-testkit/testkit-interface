export type CommandName = "coverage" | "limits" | "audit";
export type OptionalArgKey = "format" | "open" | "strict";

export interface CommandOptions {
  command: CommandName;
  path: string;
  format: "html" | "lcov" | "text";
  open: boolean;
  fn: string;
  ramp: string;
  strict: boolean;
  shell?: "bash" | "zsh" | "sh" | "fish";
  optionalArgOrder?: OptionalArgKey[];
}

// Issue #142: Flag explanations
export const flagExplanations: Record<string, string> = {
  // coverage flags
  "coverage.path": "Path to your contract project directory (default: current directory)",
  "coverage.format": "Output format: html (interactive report), lcov (machine-readable), or text (terminal summary)",
  "coverage.open": "Automatically open the HTML coverage report in your default browser",

  // limits flags
  "limits.path": "Path to compiled contract WASM artifact (default: target/wasm32v1-none/release/contract.wasm)",
  "limits.fn": "Function name to probe for resource limits (default: batch_payout)",
  "limits.ramp": "Parameter to ramp up (default: recipients)",

  // audit flags
  "audit.path": "Path to contract source code directory (default: ./src)",
  "audit.strict": "Enable strict mode for stricter security checks",
};

// Issue #139: Presets for common project layouts
export interface ConfigPreset {
  name: string;
  description: string;
  options: Partial<CommandOptions>;
}

export interface SavedPreset {
  name: string;
  options: Partial<CommandOptions>;
  savedAt: string;
  preferredWorkflow?: CommandName;
}

export const INSTALL_PROGRESS_STORAGE_KEY = "testkit.installation-progress";
export const LOCAL_PRESETS_STORAGE_KEY = "testkit.local-presets";

export function loadLocalPresets(raw: string | null): SavedPreset[] {
  if (!raw) return [];
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedPreset =>
        Boolean(item && typeof item === "object" && typeof (item as SavedPreset).name === "string" && (item as SavedPreset).options && typeof (item as SavedPreset).options === "object"),
    );
  } catch {
    return [];
  }
}

export function saveNamedPreset(
  presets: readonly SavedPreset[],
  name: string,
  options: Partial<CommandOptions>,
): SavedPreset[] {
  const trimmed = name.trim();
  if (!trimmed) return [...presets];
  const entry: SavedPreset = {
    name: trimmed,
    options: { ...options },
    savedAt: new Date().toISOString(),
  };
  const idx = presets.findIndex((p) => p.name === trimmed);
  if (idx >= 0) {
    return presets.map((p, i) => (i === idx ? entry : p));
  }
  return [...presets, entry];
}

export function duplicatePreset(presets: readonly SavedPreset[], source: SavedPreset): SavedPreset[] {
  const names = new Set(presets.map((p) => p.name));
  let candidate = `${source.name} (copy)`;
  let index = 2;
  while (names.has(candidate)) {
    candidate = `${source.name} (copy ${index++})`;
  }
  return [
    ...presets,
    {
      name: candidate,
      options: { ...source.options },
      savedAt: new Date().toISOString(),
    },
  ];
}

export function installationStepId(title: string): string {
  return `install-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "")}`;
}

export function loadInstallationProgress(raw: string | null, stepIds: readonly string[]): Record<string, boolean> {
  if (!raw) return {};
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return {};
    return Object.fromEntries(stepIds.filter((id) => (parsed as Record<string, unknown>)[id] === true).map((id) => [id, true]));
  } catch {
    return {};
  }
}

export function preferredPresetForWorkflow(presets: readonly SavedPreset[], workflow: CommandName): SavedPreset | undefined {
  return presets.find((preset) => preset.preferredWorkflow === workflow);
}

export interface PresetBundle {
  version: 1;
  presets: SavedPreset[];
}

export function restorePreset(preset: SavedPreset): Partial<CommandOptions> {
  return { ...preset.options };
}

export interface PresetOverrideField {
  key: keyof CommandOptions;
  from: string;
  to: string;
}

export function diffPresetOverrides(
  current: Partial<CommandOptions>,
  preset: SavedPreset,
): PresetOverrideField[] {
  const keys: (keyof CommandOptions)[] = ["command", "path", "format", "open", "fn", "ramp", "strict"];
  const diffs: PresetOverrideField[] = [];
  for (const key of keys) {
    const nextVal = preset.options[key];
    if (nextVal !== undefined && nextVal !== current[key]) {
      diffs.push({
        key,
        from: String(current[key] ?? ""),
        to: String(nextVal),
      });
    }
  }
  return diffs;
}

export function filterPresetsByQuery(
  presets: readonly SavedPreset[],
  query: string,
): SavedPreset[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...presets];
  return presets.filter((preset) => {
    const nameMatch = preset.name.toLowerCase().includes(q);
    const pathMatch = (preset.options.path ?? "").toLowerCase().includes(q);
    return nameMatch || pathMatch;
  });
}

export function exportPresetBundle(presets: SavedPreset[]): string {
  return JSON.stringify({ version: 1, presets }, null, 2);
}

export function importPresetBundle(raw: string, existingNames: Iterable<string> = []): SavedPreset[] {
  const parsed: unknown = JSON.parse(raw);
  if (!parsed || typeof parsed !== "object" || (parsed as PresetBundle).version !== 1 || !Array.isArray((parsed as PresetBundle).presets)) {
    throw new Error("Unsupported preset bundle");
  }
  const names = new Set(existingNames);
  return (parsed as PresetBundle).presets.map((preset) => {
    if (!preset || typeof preset.name !== "string" || !preset.options || typeof preset.options !== "object") {
      throw new Error("Invalid preset in bundle");
    }
    const base = preset.name;
    let name = base;
    let suffix = 2;
    while (names.has(name)) name = `${base} (${suffix++})`;
    names.add(name);
    return { ...preset, name };
  });
}

export const configPresets: ConfigPreset[] = [
  {
    name: "monorepo-contracts",
    description: "Typical monorepo structure with /contracts subdirectory",
    options: {
      path: "./contracts",
      command: "coverage",
      format: "html",
      open: true,
    },
  },
  {
    name: "single-contract",
    description: "Single contract in repository root",
    options: {
      path: ".",
      command: "coverage",
      format: "html",
      open: true,
    },
  },
  {
    name: "workspace-contract",
    description: "Rust workspace with contract as member",
    options: {
      path: "./contracts/my-contract",
      command: "coverage",
      format: "html",
      open: true,
    },
  },
  {
    name: "audit-strict",
    description: "Run security audit in strict mode",
    options: {
      command: "audit",
      path: "./src",
      strict: true,
    },
  },
  {
    name: "limits-custom-function",
    description: "Test custom function limits with ramped parameter",
    options: {
      command: "limits",
      path: "target/wasm32v1-none/release/contract.wasm",
      fn: "transfer",
      ramp: "amount",
    },
  },
];

export const moduleCategories = [
  "Environment",
  "Economics",
  "Assertions",
  "Security",
  "Storage",
] as const;

export type ModuleCategory = (typeof moduleCategories)[number];

export const modules: ReadonlyArray<{
  name: string;
  description: string;
  category: ModuleCategory;
}> = [
  { name: "core", description: "Deterministic environments and addresses", category: "Environment" },
  { name: "ledger", description: "Time, sequence, and clock control", category: "Environment" },
  { name: "money", description: "Adversarial values and conservation checks", category: "Economics" },
  { name: "events", description: "Typed capture and event assertions", category: "Assertions" },
  { name: "tokens", description: "Stellar Asset Contract test doubles", category: "Economics" },
  { name: "auth", description: "Privilege and authorization matrices", category: "Security" },
  { name: "ttl", description: "Storage lifetime and expiry simulation", category: "Storage" },
];

export const SUPPORTED_SHELLS = ["bash", "zsh", "sh", "fish"] as const;
export const DEFAULT_SHELL: NonNullable<CommandOptions["shell"]> = "bash";

/**
 * Quote exactly one CLI argument for the selected shell. Plain paths stay
 * unquoted for readability, and ordinary paths with spaces or brace
 * expressions retain double quotes so Bash does not split or brace-expand them.
 * Single quotes prevent expansion of dollars, command substitutions,
 * metacharacters and embedded newlines.
 */
export function quoteShellArg(
  value: string,
  shell: CommandOptions["shell"] = DEFAULT_SHELL,
  alwaysQuote = false,
): string {
  if (value.includes("\0")) throw new Error("Shell arguments cannot contain NUL characters");
  if (!alwaysQuote && /^[A-Za-z0-9_./:@%+=,-]+$/.test(value)) return value;
  const requiresSingleQuotes = ['"', "'", "$", String.fromCharCode(96), "\\", "!"]
    .some((character) => value.includes(character));
  if (!requiresSingleQuotes) return '"' + value + '"';
  if (shell === "fish") {
    return "'" + value.replace(/\\/g, "\\\\").replace(/'/g, "\\'") + "'";
  }
  return "'" + value.replace(/'/g, "'\"'\"'") + "'";
}
/**
 * A path that begins with "-" would be parsed by the CLI as an option flag
 * (e.g. "--format" or "-v"). Anchor such relative paths to the current
 * directory so they are always passed as a positional/value argument.
 */
const protectOptionPrefix = (value: string) =>
  value.startsWith("-") ? `./${value}` : value;

const hasPath = (value: string) => value.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, "").length > 0;

const quote = (value: string, options?: CommandOptions) =>
  quoteShellArg(value, options?.shell ?? DEFAULT_SHELL);

const quotePath = (value: string, options?: CommandOptions) =>
  quote(protectOptionPrefix(value), options);

const getOptionalArgOrder = (options: CommandOptions): OptionalArgKey[] => {
  if (options.command === "coverage") {
    return options.optionalArgOrder && options.optionalArgOrder.length > 0
      ? options.optionalArgOrder
      : ["format", "open"];
  }

  if (options.command === "audit") {
    return options.optionalArgOrder && options.optionalArgOrder.length > 0
      ? options.optionalArgOrder
      : ["strict"];
  }

  return [];
};

const buildOptionalArgs = (options: CommandOptions): string[] => {
  const order = getOptionalArgOrder(options);
  const args: string[] = [];

  for (const key of order) {
    if (key === "format") {
      args.push(`--format ${options.format}`);
    }
    if (key === "open") {
      if (options.format === "html" && options.open) args.push("--open");
    }
    if (key === "strict") {
      if (options.strict) args.push("--strict");
    }
  }

  return args;
};

/**
 * Values `buildCommand` substitutes when a field is left empty. Exported so
 * the workbench can preview the effective command before copying it.
 */
export const fallbackValues = {
  limitsContract: "target/wasm32v1-none/release/contract.wasm",
  limitsFunction: "batch_payout",
  limitsRamp: "recipients",
  auditPath: "./src",
} as const;

const VALID_FORMATS = ["html", "lcov", "text"] as const;

function validateFormat(format: unknown): format is "html" | "lcov" | "text" {
  return VALID_FORMATS.includes(format as "html" | "lcov" | "text");
}

export function buildCommand(options: CommandOptions): string {
  if (options.command === "coverage") {
    if (!validateFormat(options.format)) {
      throw new Error(`Invalid format: ${options.format}. Must be one of: ${VALID_FORMATS.join(", ")}`);
    }
    return [
      "soroban-testkit coverage",
      hasPath(options.path) ? quotePath(options.path, options) : "",
      ...buildOptionalArgs(options),
    ]
      .filter(Boolean)
      .join(" ");
  }

  if (options.command === "limits") {
    return [
      "soroban-testkit limits",
      "--contract",
      quotePath(hasPath(options.path) ? options.path : fallbackValues.limitsContract, options),
      "--fn",
      quote(options.fn || fallbackValues.limitsFunction, options),
      "--ramp",
      quote(options.ramp || fallbackValues.limitsRamp, options),
    ].join(" ");
  }

  return [
    "soroban-testkit audit",
    quotePath(hasPath(options.path) ? options.path : fallbackValues.auditPath, options),
    ...buildOptionalArgs(options),
  ]
    .filter(Boolean)
    .join(" ");
}

export function formatCommandLine(
  options: CommandOptions,
  multiline = false,
): string {
  if (!multiline) {
    return buildCommand(options);
  }

  if (options.command === "coverage") {
    const args: string[] = [];
    if (hasPath(options.path)) args.push(quotePath(options.path, options));
    args.push(...buildOptionalArgs(options));

    if (args.length === 0) {
      return "soroban-testkit coverage";
    }

    return [
      "soroban-testkit coverage \\",
      ...args.map((arg, index) => `  ${arg}${index < args.length - 1 ? " \\" : ""}`),
    ].join("\n");
  }

  if (options.command === "limits") {
    const contractPath = quotePath(hasPath(options.path) ? options.path : fallbackValues.limitsContract, options);
    const fn = quote(options.fn || fallbackValues.limitsFunction, options);
    const ramp = quote(options.ramp || fallbackValues.limitsRamp, options);

    return [
      "soroban-testkit limits \\",
      `  --contract ${contractPath} \\`,
      `  --fn ${fn} \\`,
      `  --ramp ${ramp}`,
    ].join("\n");
  }

  // audit
  const auditPath = quotePath(hasPath(options.path) ? options.path : fallbackValues.auditPath, options);
  const auditArgs = buildOptionalArgs(options).map((arg) => `  ${arg}`);

  return [
    "soroban-testkit audit \\",
    `  ${auditPath}${auditArgs.length > 0 ? " \\" : ""}`,
    ...auditArgs.map((arg, index) => `${arg}${index < auditArgs.length - 1 ? " \\" : ""}`),
  ].join("\n");
}

// Issue #144: Format command with explanatory comments
// Comments appear as inline annotations on each continuation line so the
// generated block remains a single valid shell command.
export function formatCommandWithComments(options: CommandOptions): string {
  if (options.command === "coverage") {
    const pathPart = hasPath(options.path) ? quotePath(options.path, options) : "";
    const optionalArgs = buildOptionalArgs(options);
    const lines: string[] = ["# Generate contract-test coverage through cargo-llvm-cov", "soroban-testkit coverage \\"];
    if (pathPart) {
      const needsContinuation = optionalArgs.length > 0;
      lines.push(`  ${pathPart}${needsContinuation ? " \\" : ""}  # Project or contract path`);
    }
    optionalArgs.forEach((arg, index) => {
      const isLast = index === optionalArgs.length - 1;
      if (arg.includes("--format")) {
        lines.push(`  ${arg}${isLast ? "" : " \\"}  # Output format: html, lcov, or text`);
      } else if (arg.includes("--open")) {
        lines.push(`  ${arg}${isLast ? "" : " \\"}  # Open report in browser`);
      } else {
        lines.push(`  ${arg}${isLast ? "" : " \\"}`);
      }
    });
    if (!pathPart && optionalArgs.length === 0) {
      lines[lines.length - 1] = lines[lines.length - 1].replace(" \\", "");
    }
    return lines.join("\n");
  }

  if (options.command === "limits") {
    const contractPath = quotePath(hasPath(options.path) ? options.path : fallbackValues.limitsContract, options);
    const fn = quote(options.fn || fallbackValues.limitsFunction, options);
    const ramp = quote(options.ramp || fallbackValues.limitsRamp, options);
    return [
      "# Ramp a contract input to find its practical resource ceiling",
      "soroban-testkit limits \\",
      `  --contract ${contractPath} \\  # Path to compiled WASM artifact`,
      `  --fn ${fn} \\  # Function to probe for limits`,
      `  --ramp ${ramp}  # Parameter to increase`,
    ].join("\n");
  }

  // audit
  const auditPath = quotePath(hasPath(options.path) ? options.path : fallbackValues.auditPath, options);
  const optionalArgs = buildOptionalArgs(options);
  const lines: string[] = [
    "# Scan contract sources for auth, arithmetic, and TTL risks",
    "soroban-testkit audit \\",
  ];
  if (optionalArgs.length > 0) {
    lines.push(`  ${auditPath} \\  # Contract source directory`);
    optionalArgs.forEach((arg, index) => {
      const isLast = index === optionalArgs.length - 1;
      if (arg.includes("--strict")) {
        lines.push(`  ${arg}${isLast ? "" : " \\"}  # Fail on warnings`);
      } else {
        lines.push(`  ${arg}${isLast ? "" : " \\"}`);
      }
    });
  } else {
    lines.push(`  ${auditPath}  # Contract source directory`);
  }
  return lines.join("\n");
}

// Issue #145: Format command as a reusable shell script
// Issue #262: user-supplied values are shell-escaped and command parts are
// joined with continuations only between real parts, so every generated
// script parses as bash regardless of the workflow configuration.
const shellDoubleQuote = (value: string): string =>
  `"${value.replace(/[\\$`"]/g, "\\$&")}"`;

const joinCommandParts = (parts: string[]): string[] =>
  parts.map((part, index) => `${part}${index < parts.length - 1 ? " \\" : ""}`);

export function formatCommandAsScript(options: CommandOptions): string {
  const lines: string[] = [];
  lines.push("#!/usr/bin/env bash");
  lines.push("");
  lines.push("# Soroban Testkit command script");
  lines.push(`# Generated: ${new Date().toISOString()}`);
  lines.push(`# Workflow: ${options.command}`);
  lines.push("");
  lines.push("set -e  # Exit on error");
  lines.push("");

  if (options.command === "coverage") {
    lines.push("# Coverage workflow configuration");
    lines.push(`PROJECT_PATH=${shellDoubleQuote(protectOptionPrefix(hasPath(options.path) ? options.path : "."))}`);
    lines.push(`FORMAT=${shellDoubleQuote(options.format)}`);
    lines.push(`OPEN_REPORT=${options.format === "html" && options.open ? "true" : "false"}`);
    lines.push("");
    lines.push("# Generate coverage report");
    const optionalArgs = buildOptionalArgs(options).map((arg) =>
      arg === `--format ${options.format}` ? '--format "$FORMAT"' : arg,
    );
    lines.push(
      ...joinCommandParts([
        "soroban-testkit coverage",
        '  "$PROJECT_PATH"',
        ...optionalArgs.map((arg) => `  ${arg}`),
      ]),
    );
  } else if (options.command === "limits") {
    lines.push("# Resource limits configuration");
    lines.push(`CONTRACT=${shellDoubleQuote(protectOptionPrefix(hasPath(options.path) ? options.path : fallbackValues.limitsContract))}`);
    lines.push(`FUNCTION=${shellDoubleQuote(options.fn || fallbackValues.limitsFunction)}`);
    lines.push(`RAMP_PARAM=${shellDoubleQuote(options.ramp || fallbackValues.limitsRamp)}`);
    lines.push("");
    lines.push("# Run resource limits test");
    lines.push(
      ...joinCommandParts([
        "soroban-testkit limits",
        '  --contract "$CONTRACT"',
        '  --fn "$FUNCTION"',
        '  --ramp "$RAMP_PARAM"',
      ]),
    );
  } else {
    lines.push("# Audit workflow configuration");
    lines.push(`SOURCE_PATH=${shellDoubleQuote(protectOptionPrefix(hasPath(options.path) ? options.path : fallbackValues.auditPath))}`);
    lines.push(`STRICT_MODE=${options.strict ? "true" : "false"}`);
    lines.push("");
    lines.push("# Run security audit");
    const parts = ["soroban-testkit audit", '  "$SOURCE_PATH"'];
    if (options.strict) {
      parts.push("  --strict");
    }
    lines.push(...joinCommandParts(parts));
  }

  lines.push("");
  lines.push('echo "Command completed successfully"');

  return lines.join("\n");
}

// Issue #140: Export configuration as JSON
export interface ConfigurationExport {
  version: string;
  exportedAt: string;
  options: CommandOptions;
  command: string;
}

export function exportConfigAsJson(options: CommandOptions): string {
  const config: ConfigurationExport = {
    version: "1.0",
    exportedAt: new Date().toISOString(),
    options,
    command: buildCommand(options),
  };
  return JSON.stringify(config, null, 2);
}

// Issue #138: Import configuration with validation
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  warnings: string[];
}

export function validateConfiguration(data: unknown): ValidationResult {
  const errors: string[] = [];
  const warnings: string[] = [];

  if (!data || typeof data !== "object") {
    errors.push("Configuration must be a valid JSON object");
    return { valid: false, errors, warnings };
  }

  const config = data as Record<string, unknown>;

  // Validate required fields
  if (!config.options || typeof config.options !== "object") {
    errors.push("Configuration must contain 'options' object");
    return { valid: false, errors, warnings };
  }

  const options = config.options as Record<string, unknown>;

  // Issue #477: Reject array values before reading properties
  if (Array.isArray(config.options)) {
    errors.push("options must be an object, not an array");
    return { valid: false, errors, warnings };
  }

  // Validate command
  const validCommands = ["coverage", "limits", "audit"];
  if (!options.command || !validCommands.includes(String(options.command))) {
    errors.push(`command must be one of: ${validCommands.join(", ")}`);
  }

  // Validate path (and guard against embedded NUL bytes — #478)
  if (options.path !== undefined) {
    if (typeof options.path !== "string") {
      errors.push("path must be a string");
    } else if (options.path.includes("\0")) {
      errors.push(
        "path contains an embedded NUL byte and is unrepresentable in a process argument",
      );
    }
  }

  // Validate shell (#479, #482)
  if (options.shell !== undefined) {
    if (
      typeof options.shell !== "string" ||
      !SUPPORTED_SHELLS.includes(options.shell as (typeof SUPPORTED_SHELLS)[number])
    ) {
      errors.push(`shell must be one of: ${SUPPORTED_SHELLS.join(", ")}`);
    }
  }

  // Validate format for coverage
  if (options.command === "coverage") {
    const validFormats = ["html", "lcov", "text"];
    if (options.format && !validFormats.includes(String(options.format))) {
      errors.push(`format must be one of: ${validFormats.join(", ")}`);
    }
  }

  // Issue #483: Reject string booleans - must be actual boolean type
  if (options.open !== undefined && typeof options.open !== "boolean") {
    errors.push("open must be a boolean");
  }
  if (options.strict !== undefined && typeof options.strict !== "boolean") {
    errors.push("strict must be a boolean");
  }

  // Issue #481: Warn if strict flag is used with Coverage workflow
  if (options.command === "coverage" && options.strict === true) {
    warnings.push("strict flag is not applicable to Coverage workflow; it will be ignored in the generated command");
  }

  // Validate string fields
  if (options.fn && typeof options.fn !== "string") {
    errors.push("fn must be a string");
  }
  if (options.ramp && typeof options.ramp !== "string") {
    errors.push("ramp must be a string");
  }

  // Issue #480: Check for duplicate keys in optionalArgOrder if present
  if (options.optionalArgOrder && Array.isArray(options.optionalArgOrder)) {
    const seen = new Set<string>();
    for (const key of options.optionalArgOrder) {
      if (seen.has(String(key))) {
        errors.push(`Duplicate key '${key}' in optionalArgOrder would create duplicate flags`);
      }
      seen.add(String(key));
    }
  }

  // Warnings for missing optional fields
  if (typeof options.path !== "string" || !hasPath(options.path)) {
    warnings.push("path is not set; default values will be used");
  }

  return {
    valid: errors.length === 0,
    errors,
    warnings,
  };
}

export function importConfigFromJson(jsonString: string): {
  options: CommandOptions | null;
  validation: ValidationResult;
} {
  // Issue #484: Strip UTF-8 BOM if present
  const cleanedString = jsonString.charCodeAt(0) === 0xFEFF ? jsonString.slice(1) : jsonString;
  
  let data: unknown;
  try {
    data = JSON.parse(cleanedString);
  } catch (e) {
    return {
      options: null,
      validation: {
        valid: false,
        errors: [`Invalid JSON: ${e instanceof Error ? e.message : String(e)}`],
        warnings: [],
      },
    };
  }

  const validation = validateConfiguration(data);
  if (!validation.valid) {
    return { options: null, validation };
  }

  const config = data as Record<string, unknown>;
  const rawOptions = config.options as CommandOptions;
  // Normalize missing shell metadata in older exports to DEFAULT_SHELL (#482)
  const options: CommandOptions = {
    ...rawOptions,
    shell: rawOptions.shell ?? DEFAULT_SHELL,
  };

  return { options, validation };
}

/**
 * Converts an absolute source path into a repository-root-relative path when
 * it lies under `repoRoot` (#475). Non-absolute paths or paths outside
 * `repoRoot` are returned unchanged.
 */
export function toRepoRelativePath(targetPath: string, repoRoot?: string): string {
  const trimmedPath = targetPath.trim();
  const trimmedRoot = repoRoot?.trim();
  if (!trimmedPath || !trimmedRoot) return targetPath;

  const normPath = trimmedPath.replace(/\\/g, "/").replace(/\/+$/, "") || "/";
  const normRoot = trimmedRoot.replace(/\\/g, "/").replace(/\/+$/, "") || "/";

  if (!normPath.startsWith("/") || !normRoot.startsWith("/")) {
    return targetPath;
  }
  if (normPath === normRoot) {
    return ".";
  }
  const prefix = normRoot === "/" ? "/" : `${normRoot}/`;
  if (normPath.startsWith(prefix)) {
    return `./${normPath.slice(prefix.length)}`;
  }
  return targetPath;
}

/**
 * Builds an Audit command preview, normalizing `options.path` relative to
 * `repoRoot` when it lies under the repository root (#475).
 */
export function previewAuditCommand(options: CommandOptions, repoRoot?: string): string {
  if (options.command !== "audit") {
    return buildCommand(options);
  }
  const resolvedPath = hasPath(options.path)
    ? toRepoRelativePath(options.path, repoRoot)
    : options.path;
  return buildCommand({ ...options, path: resolvedPath });
}

export interface EffectiveDefaultRow {
  key: "path" | "fn" | "ramp";
  label: string;
  input: string;
  value: string;
  applied: boolean;
}

/**
 * Lists the fields of the active workflow whose empty input falls back to a
 * default, with the value the generated command will actually use.
 */
export function effectiveDefaults(options: CommandOptions): EffectiveDefaultRow[] {
  if (options.command === "limits") {
    return [
      {
        key: "path",
        label: "Contract artifact",
        input: options.path,
        value: hasPath(options.path) ? options.path : fallbackValues.limitsContract,
        applied: !hasPath(options.path),
      },
      {
        key: "fn",
        label: "Function",
        input: options.fn,
        value: options.fn || fallbackValues.limitsFunction,
        applied: options.fn === "",
      },
      {
        key: "ramp",
        label: "Ramp parameter",
        input: options.ramp,
        value: options.ramp || fallbackValues.limitsRamp,
        applied: options.ramp === "",
      },
    ];
  }

  if (options.command === "audit") {
    return [
      {
        key: "path",
        label: "Project path",
        input: options.path,
        value: hasPath(options.path) ? options.path : fallbackValues.auditPath,
        applied: !hasPath(options.path),
      },
    ];
  }

  return [];
}

export interface SettingSummaryRow {
  label: string;
  value: string;
}

/**
 * Human-readable recap of the settings the active workflow will run with.
 * Falls back to the same defaults `buildCommand` applies, marked "(default)".
 */
export function summarizeConfiguration(
  options: CommandOptions,
): SettingSummaryRow[] {
  if (options.command === "coverage") {
    return [
      { label: "Project or contract path", value: hasPath(options.path) ? options.path : "(omitted)" },
      { label: "Report format", value: options.format },
      { label: "Open report when complete", value: options.format === "html" && options.open ? "On" : "Off" },
    ];
  }

  if (options.command === "limits") {
    return [
      {
        label: "Contract artifact",
        value: hasPath(options.path) ? options.path : `${fallbackValues.limitsContract} (default)`,
      },
      {
        label: "Function",
        value: options.fn || `${fallbackValues.limitsFunction} (default)`,
      },
      {
        label: "Ramp parameter",
        value: options.ramp || `${fallbackValues.limitsRamp} (default)`,
      },
    ];
  }

  return [
    {
      label: "Project path",
      value: hasPath(options.path) ? options.path : `${fallbackValues.auditPath} (default)`,
    },
    { label: "Fail on warnings", value: options.strict ? "On" : "Off" },
  ];
}

export interface ComparisonRow {
  key: string;
  label: string;
  a: string;
  b: string;
  changed: boolean;
}

/**
 * Compares two configurations setting by setting. Rows are included when the
 * setting applies to either side; sides that do not use the setting read
 * "n/a" and empty values read "(empty)".
 */
export function compareConfigurations(
  a: CommandOptions,
  b: CommandOptions,
): ComparisonRow[] {
  const usesCoverage = a.command === "coverage" || b.command === "coverage";
  const usesLimits = a.command === "limits" || b.command === "limits";
  const usesAudit = a.command === "audit" || b.command === "audit";

  const fields: Array<{
    key: string;
    label: string;
    applicable: boolean;
    value: (options: CommandOptions) => string;
  }> = [
    { key: "command", label: "Workflow", applicable: true, value: (o) => o.command },
    {
      key: "path",
      label: "Project or contract path",
      applicable: true,
      value: (o) => (hasPath(o.path) ? o.path : "(empty)"),
    },
    {
      key: "format",
      label: "Report format",
      applicable: usesCoverage,
      value: (o) => (o.command === "coverage" ? o.format : "n/a"),
    },
    {
      key: "open",
      label: "Open report when complete",
      applicable: usesCoverage,
      value: (o) => (o.command === "coverage" ? (o.open ? "On" : "Off") : "n/a"),
    },
    {
      key: "fn",
      label: "Function",
      applicable: usesLimits,
      value: (o) => (o.command === "limits" ? o.fn || "(empty)" : "n/a"),
    },
    {
      key: "ramp",
      label: "Ramp parameter",
      applicable: usesLimits,
      value: (o) => (o.command === "limits" ? o.ramp || "(empty)" : "n/a"),
    },
    {
      key: "strict",
      label: "Fail on warnings",
      applicable: usesAudit,
      value: (o) => (o.command === "audit" ? (o.strict ? "On" : "Off") : "n/a"),
    },
  ];

  return fields
    .filter((field) => field.applicable)
    .map((field) => {
      const aValue = field.value(a);
      const bValue = field.value(b);
      return {
        key: field.key,
        label: field.label,
        a: aValue,
        b: bValue,
        changed: aValue !== bValue,
      };
    });
}

export interface CliCompatibility {
  version: string;
  sorobanSdk: string;
  stellarCli: string;
  rustTarget: string;
  status: "Current" | "Supported" | "Upcoming";
  notes: string;
  workflows?: readonly CommandName[];
}

export const cliCompatibility: readonly CliCompatibility[] = [
  {
    version: "v0.2.0",
    sorobanSdk: "27.0.x",
    stellarCli: ">= 22.0.0",
    rustTarget: "wasm32v1-none (Rust >= 1.84)",
    status: "Current",
    notes:
      "AuthMatrix multi-actor enforcement, auth-mocked limits ramp, SAC heuristic mocking, cargo-llvm-cov integration.",
    workflows: ["coverage", "limits", "audit"],
  },
  {
    version: "v0.1.0",
    sorobanSdk: "22.x - 26.x",
    stellarCli: ">= 21.0.0",
    rustTarget: "wasm32-unknown-unknown / wasm32v1-none",
    status: "Supported",
    notes:
      "Deterministic TestEnv, ledger timestamp/sequence warping, conservation balance checks, AST source code audit scanner.",
    workflows: ["coverage", "audit"],
  },
  {
    version: "v0.3.0",
    sorobanSdk: "28.0.x+",
    stellarCli: ">= 23.0.0",
    rustTarget: "wasm32v1-none (Rust 2024)",
    status: "Upcoming",
    notes:
      "Extended persistent TTL storage simulation, multi-contract cross-call limits ramp, and gas telemetry export.",
    workflows: ["limits"],
  },
];

/** Returns compatibility rows relevant to the selected CLI workflow. */
export function filterCompatibilityRows(
  rows: readonly CliCompatibility[],
  workflow: CommandName | "all",
): CliCompatibility[] {
  if (workflow === "all") return [...rows];
  return rows.filter((row) => row.workflows?.includes(workflow));
}

export interface InstallationTroubleshootingEntry {
  title: string;
  cause: string;
  solution: string;
  command?: string;
}

/** Troubleshooting guidance for the most common first-run failures. */
export const installationTroubleshooting: readonly InstallationTroubleshootingEntry[] = [
  {
    title: "soroban-testkit: command not found",
    cause: "Cargo's bin directory is not included in the current shell's PATH.",
    solution: "Add Cargo's bin directory to your shell startup file, reload it, and verify the CLI resolves.",
    command: 'echo \'export PATH="$HOME/.cargo/bin:$PATH"\' >> ~/.bashrc && source ~/.bashrc && soroban-testkit --help',
  },
  {
    title: "wasm32v1-none target is missing",
    cause: "Rust cannot find the WebAssembly target required by Soroban contracts.",
    solution: "Update the stable toolchain, then install the target explicitly and verify it is listed.",
    command: "rustup update stable && rustup target add wasm32v1-none && rustup target list --installed",
  },
];

export type HostPlatform = "linux" | "macos" | "windows";

export interface PlatformInstallationStep {
  title: string;
  description: string;
  command: string;
}

export const platformInstallationSteps: Record<HostPlatform, readonly PlatformInstallationStep[]> = {
  linux: [
    { title: "Install build tools", description: "Install the native compiler and linker used by Rust crates.", command: "sudo apt update && sudo apt install -y build-essential" },
    { title: "Install Rust", description: "Install the stable Rust toolchain with rustup.", command: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh" },
  ],
  macos: [
    { title: "Install Xcode tools", description: "Install Apple's command-line compiler and linker.", command: "xcode-select --install" },
    { title: "Install Rust", description: "Install the stable Rust toolchain with rustup.", command: "curl --proto '=https' --tlsv1.2 -sSf https://sh.rustup.rs | sh" },
  ],
  windows: [
    { title: "Install Visual Studio Build Tools", description: "Install the Desktop development with C++ workload.", command: "winget install Microsoft.VisualStudio.2022.BuildTools" },
    { title: "Install Rust", description: "Install the stable Rust toolchain with rustup-init.exe.", command: "winget install Rustlang.Rustup" },
  ],
};

export function installationStepsForPlatform(platform: HostPlatform): readonly PlatformInstallationStep[] {
  return platformInstallationSteps[platform];
}

/** Produces a portable Markdown checklist users can save with their project. */
export function installationInstructionsMarkdown(platform: HostPlatform = "linux"): string {
  const platformName = platform[0].toUpperCase() + platform.slice(1);
  const steps = [...platformInstallationSteps[platform], ...installationSteps];
  return [
    "# Soroban Testkit installation",
    "",
    `Platform: **${platformName}**`,
    "",
    ...steps.flatMap((step, index) => [`${index + 1}. **${step.title}** — ${step.description}`, "   ```sh", `   ${step.command}`, "   ```", ""]),
    "## Troubleshooting",
    "",
    ...installationTroubleshooting.flatMap((entry) => [`### ${entry.title}`, "", `**Cause:** ${entry.cause}`, "", `**Solution:** ${entry.solution}`, ...(entry.command ? ["", "```sh", entry.command, "```"] : []), ""]),
  ].join("\n");
}

export interface InstallStep {
  title: string;
  description: string;
  command: string;
}

/**
 * First-time installation workflow, mirrored from the CLI documentation in
 * `testkit-blockchain`. Ordered: each step builds on the previous one.
 */
export const installationSteps: readonly InstallStep[] = [
  {
    title: "Add the WebAssembly target",
    description:
      "Testkit probes compiled contracts on the pinned Rust stable toolchain, so the wasm32v1-none target has to be present.",
    command: "rustup target add wasm32v1-none",
  },
  {
    title: "Install the soroban-testkit CLI",
    description:
      "Installs the companion binary from crates.io. From a workspace checkout, install the local crate instead with: cargo install --path crates/cli --locked",
    command: "cargo install soroban-testkit-cli --locked",
  },
  {
    title: "Install the coverage wrapper",
    description:
      "The coverage workflow shells out to cargo-llvm-cov, which Testkit calls but does not bundle. Skip this step if you only use limits or audit.",
    command: "cargo install cargo-llvm-cov",
  },
  {
    title: "Add the crate to your contract",
    description:
      "Adds Testkit as a dev-dependency so contract tests can import the prelude and the focused testing modules.",
    command: "cargo add --dev soroban-testkit",
  },
  {
    title: "Verify the installation",
    description:
      "Confirms the binary resolves on your PATH and lists the supported subcommands.",
    command: "soroban-testkit --help",
  },
  {
    title: "Build your first command",
    description:
      "The workbench below generates coverage, limits, and audit commands, previews every default that will be applied, and copies the exact line to your terminal.",
    command: "soroban-testkit coverage . --format html --open",
  },
];

/** Short path for developers who already have Rust and cargo installed (#527). */
export const existingRustInstallationSteps: readonly InstallStep[] = [
  { title: "Add the WebAssembly target", description: "Use your existing rustup toolchain.", command: "rustup target add wasm32v1-none" },
  { title: "Install the Testkit CLI", description: "Install the command without reinstalling Rust.", command: "cargo install soroban-testkit-cli --locked" },
  { title: "Verify", description: "Confirm the CLI is available on your PATH.", command: "soroban-testkit --help" },
];

export interface InstallationVerificationSummary {
  verified: number;
  total: number;
  ready: boolean;
  missing: string[];
}

export function summarizeInstallationVerification(
  checks: ReadonlyArray<{ label: string; checked: boolean }>,
): InstallationVerificationSummary {
  const missing = checks.filter((check) => !check.checked).map((check) => check.label);
  return { verified: checks.length - missing.length, total: checks.length, ready: missing.length === 0, missing };
}

export interface LocalFileGuide {
  command: CommandName;
  title: string;
  summary: string;
  defaultPath: string;
  resolvedPathExample: (path: string) => string;
  filesRead: string[];
  filesWritten: string[];
  offlineGuarantee: string;
}

export const localFileGuides: Record<CommandName, LocalFileGuide> = {
  coverage: {
    command: "coverage",
    title: "Contract Coverage (cargo-llvm-cov)",
    summary:
      "Instruments contract crates and runs local test suites to compute exact source and branch coverage.",
    defaultPath: ".",
    resolvedPathExample: (p) => (p || ".").replace(/\/$/, "") + "/Cargo.toml",
    filesRead: [
      "Cargo.toml / Cargo.lock (crate dependencies and test harness)",
      "src/**/*.rs (contract source files)",
      "tests/**/*.rs (integration test suites)",
    ],
    filesWritten: [
      "target/llvm-cov/html/** (interactive report when --format html)",
      "target/llvm-cov/lcov.info (coverage trace when --format lcov)",
      "None (stdout summary only when --format text)",
    ],
    offlineGuarantee:
      "Execution is 100% offline. No contract bytecode or source files are ever transmitted remotely.",
  },
  limits: {
    command: "limits",
    title: "Resource Limit Ramp (soroban-testkit limits)",
    summary:
      "Probes compiled WASM bytecode across stepped parameter values to find exact instruction and memory boundaries.",
    defaultPath: "target/wasm32v1-none/release/contract.wasm",
    resolvedPathExample: (p) =>
      p || "target/wasm32v1-none/release/contract.wasm",
    filesRead: [
      "Pre-compiled contract WebAssembly bytecode (.wasm artifact)",
      "Local function export table and symbol signatures",
    ],
    filesWritten: [
      "None (metrics and resource ceilings stream directly to terminal stdout)",
    ],
    offlineGuarantee:
      "100% offline. Probes execute in isolated local child processes using in-memory mock ledger state with zero network RPC calls.",
  },
  audit: {
    command: "audit",
    title: "Static Source Audit (soroban-testkit audit)",
    summary:
      "Performs AST-level static security checks for authentication gating, arithmetic safety, and TTL state.",
    defaultPath: "./src",
    resolvedPathExample: (p) => (p || "./src").replace(/\/$/, "") + "/*.rs",
    filesRead: [
      "Rust source files (*.rs) in the specified project directory",
      "Syntax trees for require_auth, arithmetic operations, and storage keys",
    ],
    filesWritten: [
      "None (findings and warning locations stream directly to terminal stdout)",
    ],
    offlineGuarantee:
      "100% offline, read-only and non-destructive. Source code is parsed locally without external telemetry.",
  },
};

// Issue #473: Audit source tree example
export interface AuditSourceTreeExample {
  title: string;
  description: string;
  structure: string;
  nestedExample: {
    path: string;
    strictOutput: string;
    standardOutput: string;
  };
}

export const auditSourceTreeExample: AuditSourceTreeExample = {
  title: "Understanding the audit source tree",
  description: "The audit command scans Rust source files recursively within the specified directory. Here's how nested source directories work:",
  structure: `project-root/
├── contracts/
│   ├── escrow/
│   │   └── src/
│   │       ├── lib.rs
│   │       └── auth.rs
│   └── token/
│       └── src/
│           └── lib.rs
└── shared/
    └── utils.rs`,
  nestedExample: {
    path: "./contracts/escrow/src",
    strictOutput: "Scanned 2 files (lib.rs, auth.rs)\nFound 1 warning: Missing require_auth in transfer\n--strict enabled: exit code 1",
    standardOutput: "Scanned 2 files (lib.rs, auth.rs)\nFound 1 warning: Missing require_auth in transfer\nStandard mode: exit code 0",
  },
};

// Issue #476: Audit output triage guide
export interface AuditTriageEntry {
  symptom: string;
  cause: string;
  nextStep: string;
}

export const auditOutputTriageGuide: AuditTriageEntry[] = [
  {
    symptom: "Path not found or no .rs files",
    cause: "The specified directory doesn't exist, is empty, or contains no Rust source files.",
    nextStep: "Verify the path points to your contract's src/ directory. Try `ls -la <path>` to confirm .rs files exist.",
  },
  {
    symptom: "Authentication warnings in multiple files",
    cause: "Entry points are missing require_auth() or require_auth_for_args() calls before privileged operations.",
    nextStep: "Review each flagged function. Add address.require_auth() at the start of privileged entry points.",
  },
  {
    symptom: "Arithmetic overflow warnings",
    cause: "Unchecked arithmetic operations (+, -, *) may panic on overflow in WASM builds.",
    nextStep: "Replace with checked_add(), checked_sub(), checked_mul() and return contract errors on overflow.",
  },
  {
    symptom: "TTL extension missing warnings",
    cause: "Persistent storage entries are accessed without calling extend_ttl(), risking data expiration.",
    nextStep: "Call env.storage().persistent().extend_ttl() after reads and before writes for critical keys.",
  },
  {
    symptom: "No findings reported",
    cause: "Either the code passes all checks, or the audit patterns don't cover your specific security model.",
    nextStep: "Review the scan output for 'Scanned N files'. If N=0, check the path. If N>0, consider manual review.",
  },
];

// Issue #474: Audit rerun note structure
export interface AuditRerunNote {
  command: string;
  revision: string;
  outcome: string;
  timestamp: string;
}

export function generateAuditRerunNote(command: string, revision: string = ""): string {
  const timestamp = new Date().toISOString();
  const note = `# Audit rerun note
Command: ${command}
Revision: ${revision || "(capture git SHA or tag here)"}
Timestamp: ${timestamp}
Outcome: (record findings count and exit status after running)

## Instructions
1. Copy this note before running the audit
2. Fill in the git revision: \`git rev-parse HEAD\`
3. Run the command and record the outcome
4. Save this note with your security review documentation

This ensures audit results are reproducible across code changes.`;
  return note;
}

// Issues #453-#456: Coverage format guide, command variants, workspace member
// picker and troubleshooting lookup. All helpers are pure and never run commands.

export type CoverageConsumer = "browser" | "terminal" | "tool";

export interface CoverageFormatRecommendation {
  format: CommandOptions["format"];
  reason: string;
}

/** Recommends a Coverage report format from how the output will be read (#453). */
export function recommendCoverageFormat(consumer: CoverageConsumer): CoverageFormatRecommendation {
  switch (consumer) {
    case "browser":
      return { format: "html", reason: "Interactive HTML report for viewing in a browser." };
    case "terminal":
      return { format: "text", reason: "Plain terminal summary for reading in the shell." };
    case "tool":
      return { format: "lcov", reason: "Machine-readable lcov trace for CI and coverage tools." };
  }
}

/** Applies a recommended format only after the user explicitly confirms it (#453). */
export function applyCoverageFormatRecommendation(
  options: CommandOptions,
  recommendation: CoverageFormatRecommendation,
  confirmed: boolean,
): CommandOptions {
  if (!confirmed) return options;
  return { ...options, format: recommendation.format };
}

export interface CoverageHtmlVariants {
  withoutOpen: string;
  withOpen: string;
}

const coverageHtmlCommand = (path: string, open: boolean): string => {
  const target = hasPath(path) ? quoteShellArg(protectOptionPrefix(path)) : ".";
  return ["soroban-testkit coverage", target, "--format html", ...(open ? ["--open"] : [])].join(" ");
};

/**
 * Both HTML Coverage commands, each copyable on its own (#455). Paths with
 * spaces are quoted once, so the output matches the selected report format.
 */
export function buildCoverageHtmlVariants(options: Pick<CommandOptions, "path">): CoverageHtmlVariants {
  return {
    withoutOpen: coverageHtmlCommand(options.path, false),
    withOpen: coverageHtmlCommand(options.path, true),
  };
}

/** Parses pasted workspace member entries, from Cargo.toml snippets or plain lines (#454). */
export function parseWorkspaceMembers(pasted: string): string[] {
  const members: string[] = [];
  for (const rawLine of pasted.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const quoted = [...line.matchAll(/"([^"]+)"|'([^']+)'/g)]
      .map((match) => (match[1] ?? match[2]).trim())
      .filter(Boolean);
    if (quoted.length > 0) {
      members.push(...quoted);
      continue;
    }
    if (/[=[\]]/.test(line)) continue;
    const plain = line.replace(/,$/, "").trim();
    if (plain) members.push(plain);
  }
  return [...new Set(members)];
}

/** Sets the selected project path from pasted workspace members (#454). */
export function populateProjectPathFromMembers(
  options: CommandOptions,
  pasted: string,
  index = 0,
): CommandOptions {
  const members = parseWorkspaceMembers(pasted);
  if (index < 0 || index >= members.length) return options;
  return { ...options, path: members[index] };
}

export interface CoverageTroubleshootingEntry {
  id: string;
  symptoms: readonly string[];
  check: string;
  command: string;
}

/** Distinct local checks for missing-project and missing-tool symptoms (#456). */
export const coverageTroubleshootingLookup: readonly CoverageTroubleshootingEntry[] = [
  {
    id: "missing-project",
    symptoms: ["could not find cargo.toml", "no cargo.toml", "project not found", "missing project"],
    check: "Confirm the selected path contains the Cargo.toml of the contract crate (a path with spaces must be quoted).",
    command: 'ls -la "<project path>/Cargo.toml"',
  },
  {
    id: "missing-cli",
    symptoms: ["soroban-testkit: command not found", "soroban-testkit not found"],
    check: "Confirm the soroban-testkit binary resolves on your PATH.",
    command: "command -v soroban-testkit && soroban-testkit --help",
  },
  {
    id: "missing-tool",
    symptoms: ["cargo-llvm-cov", "llvm-cov not found", "no such command: `llvm-cov`"],
    check: "Confirm the cargo-llvm-cov wrapper is installed and resolves.",
    command: "cargo llvm-cov --version",
  },
];

/** Returns the lookup entries whose symptom text matches the reported problem (#456). */
export function lookupCoverageTroubleshooting(symptom: string): CoverageTroubleshootingEntry[] {
  const query = symptom.trim().toLowerCase();
  if (!query) return [];
  return coverageTroubleshootingLookup.filter((entry) =>
    entry.symptoms.some((text) => query.includes(text)),
  );
}

/** Generates a GitHub Actions YAML run step for the audit command (#470). */
export function buildAuditCiStep(path: string, strict = false): string {
  const dir = path.trim().replace(/(?<=.)\/+$/, "") || "./src";
  const command = ["soroban-testkit audit", quoteShellArg(dir.startsWith("-") ? `./${dir}` : dir), ...(strict ? ["--strict"] : [])].join(" ");
  return `- name: Audit contract${strict ? " (strict)" : ""}\n  run: ${JSON.stringify(command)}`;
// Issue #457: one Limits command per unique function name. Pure; never executes.
export function parseFunctionNames(input: string | readonly string[]): string[] {
  const raw = typeof input === "string" ? input.split(/[\s,]+/) : input;
  return [...new Set(raw.map((name) => name.trim()).filter(Boolean))];
}

export function buildLimitsCommandsForFunctions(
  options: CommandOptions,
  functions: string | readonly string[],
): string[] {
  return parseFunctionNames(functions).map((fn) => buildCommand({ ...options, command: "limits", fn }));
/** Joins a workspace, package and src directory without duplicate separators (#472). */
export function buildAuditPath(workspace: string, pkg: string, srcDir = "src"): string {
  const clean = (s: string) => s.trim().replace(/\\/g, "/");
  const head = clean(workspace);
  const rest = [pkg, srcDir].map(clean).flatMap((s) => s.split("/")).filter((s) => s && s !== ".");
  const prefix = head.startsWith("/") ? "/" : head.startsWith("./") || !head || head === "." ? "./" : "";
  const headParts = head.split("/").filter((s) => s && s !== ".");
  return prefix + [...headParts, ...rest].join("/");
// Issue #464: local build and artifact verification checklist for Limits. Pure; never executes.
export interface LimitsBuildStep {
  id: "enter-target" | "build" | "verify-artifact" | "run-limits";
  label: string;
  command: string;
}

export function buildLimitsChecklist(options: CommandOptions, targetDir = "."): LimitsBuildStep[] {
  const dir = targetDir.trim() || ".";
  const artifact = options.path || fallbackValues.limitsContract;
  const q = (value: string) => quoteShellArg(protectOptionPrefix(value));
  return [
    { id: "enter-target", label: "Enter the selected target directory", command: `cd ${q(dir)}` },
    { id: "build", label: "Build the contract locally", command: "stellar contract build" },
    {
      id: "verify-artifact",
      label: "Verify the WASM artifact exists",
      command: `test -f ${q(artifact)} && echo "artifact ok: "${q(artifact)}`,
    },
    { id: "run-limits", label: "Run Limits against the artifact", command: buildCommand({ ...options, command: "limits" }) },
  ];
}
// Issue #461: debug and release Limits previews from one contract name. Pure; never executes.
export type BuildProfile = "debug" | "release";
export const BUILD_PROFILES: readonly BuildProfile[] = ["debug", "release"];

export function profileArtifactPath(contractName: string, profile: BuildProfile): string {
  const name = contractName.trim().replace(/\.wasm$/, "");
  return `target/wasm32v1-none/${profile}/${name}.wasm`;
}

export interface ProfilePreview {
  profile: BuildProfile;
/** Builds one quoted audit command per distinct source directory, skipping empty lines (#467). */
export function buildAuditCommandsForRoots(roots: string | readonly string[], strict = false, shell: CommandOptions["shell"] = DEFAULT_SHELL): string[] {
  const lines = typeof roots === "string" ? roots.split(/\r?\n/) : roots;
  const seen = new Set<string>();
  const commands: string[] = [];
  for (const line of lines) {
    const dir = line.trim().replace(/(?<=.)\/+$/, "");
    if (!dir || seen.has(dir)) continue;
    seen.add(dir);
    commands.push(["soroban-testkit audit", quoteShellArg(dir.startsWith("-") ? `./${dir}` : dir, shell), ...(strict ? ["--strict"] : [])].join(" "));
  }
  return commands;
// Issue #462: Limits measurement worksheet. Pure helpers; never execute contracts.
export const LIMITS_WORKSHEET_MEASUREMENT_COLUMNS = ["cpu_instructions", "memory_bytes"] as const;
export const LIMITS_WORKSHEET_COLUMNS = [
  "function",
  "ramp",
  "input_size",
  ...LIMITS_WORKSHEET_MEASUREMENT_COLUMNS,
] as const;
export const DEFAULT_LIMITS_INPUT_SIZES = [10, 50, 100, 500] as const;

export interface LimitsWorksheetRow {
  functionName: string;
  ramp: string;
  inputSize: number;
  artifactPath: string;
  command: string;
}

/** Parses comma, space, or newline separated positive integral input sizes. */
export function parseLimitsInputSizes(
  input: string | readonly (string | number)[],
): number[] {
  const rawValues = typeof input === "string" ? input.split(/[\s,;]+/) : input.map(String);
  const seen = new Set<number>();
  const sizes: number[] = [];
  for (const raw of rawValues) {
    const trimmed = raw.trim();
    if (!trimmed) continue;
    const value = Number(trimmed);
    if (!Number.isInteger(value) || value <= 0 || seen.has(value)) continue;
    seen.add(value);
    sizes.push(value);
  }
  return sizes;
}

/** Builds worksheet rows with the shared function and ramp across input sizes. */
export function buildLimitsWorksheetRows(
  options: CommandOptions,
  inputSizes: string | readonly (string | number)[] = DEFAULT_LIMITS_INPUT_SIZES,
): LimitsWorksheetRow[] {
  const sizes = parseLimitsInputSizes(inputSizes);
  const effectiveSizes = sizes.length > 0 ? sizes : [...DEFAULT_LIMITS_INPUT_SIZES];
  const artifactPath = hasPath(options.path) ? options.path : fallbackValues.limitsContract;
  const functionName = options.fn.trim() || fallbackValues.limitsFunction;
  const ramp = options.ramp.trim() || fallbackValues.limitsRamp;
  const command = buildCommand({ ...options, command: "limits", path: artifactPath, fn: functionName, ramp });
  return effectiveSizes.map((inputSize) => ({
    functionName,
    ramp,
    inputSize,
    artifactPath,
    command,
  }));
}

const escapeCsvCell = (value: string | number): string => {
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
};

/**
 * Builds a downloadable CSV with function, ramp, input size, and blank
 * measurement columns for recording CPU instructions and memory bytes.
 */
export function buildLimitsWorksheetCsv(
  options: CommandOptions,
  inputSizes: string | readonly (string | number)[] = DEFAULT_LIMITS_INPUT_SIZES,
): string {
  const rows = buildLimitsWorksheetRows(options, inputSizes);
  const lines = [LIMITS_WORKSHEET_COLUMNS.join(",")];
  for (const row of rows) {
    lines.push(
      [
        escapeCsvCell(row.functionName),
        escapeCsvCell(row.ramp),
        escapeCsvCell(row.inputSize),
        ...LIMITS_WORKSHEET_MEASUREMENT_COLUMNS.map(() => ""),
      ].join(","),
    );
  }
  return `${lines.join("\n")}\n`;
}

// Issue #463: Suggest ramp parameter names from pasted Rust signatures.
export interface RustSignatureParameter {
  name: string;
  type: string;
}

const splitRustParameters = (parameterList: string): string[] => {
  const parts: string[] = [];
  let current = "";
  let angleDepth = 0;
  let parenDepth = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  for (const character of parameterList) {
    if (character === "<") angleDepth += 1;
    if (character === ">") angleDepth = Math.max(0, angleDepth - 1);
    if (character === "(") parenDepth += 1;
    if (character === ")") parenDepth = Math.max(0, parenDepth - 1);
    if (character === "[") bracketDepth += 1;
    if (character === "]") bracketDepth = Math.max(0, bracketDepth - 1);
    if (character === "{") braceDepth += 1;
    if (character === "}") braceDepth = Math.max(0, braceDepth - 1);
    if (
      character === "," &&
      angleDepth === 0 &&
      parenDepth === 0 &&
      bracketDepth === 0 &&
      braceDepth === 0
    ) {
      parts.push(current);
      current = "";
    } else {
      current += character;
    }
  }
  if (current.trim()) parts.push(current);
  return parts;
};

const isEnvironmentParameter = (parameter: RustSignatureParameter): boolean => {
  const name = parameter.name.toLowerCase();
  if (name === "env" || name === "_env" || name === "environment") return true;
  const compactType = parameter.type.replace(/\s+/g, "");
  return /(?:^|[<&,(])(?:[A-Za-z_][A-Za-z0-9_]*::)*(?:Env|TestEnv)(?=$|[>,)])/.test(compactType);
};

/** Parses named parameters from every Rust `fn` signature in the pasted text. */
export function parseRustFunctionParameters(pasted: string): RustSignatureParameter[] {
  const source = pasted
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/\/\/[^\n\r]*/g, "");
  const parameters: RustSignatureParameter[] = [];
  const signaturePattern = /\bfn\s+[A-Za-z_][A-Za-z0-9_]*\s*(?:<[^>{}()]*>)?\s*\(/g;
  let signature = signaturePattern.exec(source);
  while (signature) {
    const openIndex = signaturePattern.lastIndex - 1;
    let depth = 0;
    let closeIndex = -1;
    for (let index = openIndex; index < source.length; index += 1) {
      if (source[index] === "(") depth += 1;
      else if (source[index] === ")") {
        depth -= 1;
        if (depth === 0) {
          closeIndex = index;
          break;
        }
      }
    }
    if (closeIndex < 0) break;
    const parameterList = source.slice(openIndex + 1, closeIndex);
    for (const rawPart of splitRustParameters(parameterList)) {
      const part = rawPart
        .replace(/^\s*(?:#\[[^\]]*\]\s*)+/, "")
        .trim();
      if (!part || /^(?:&\s*)?(?:mut\s+)?self(?:\s*:.*)?$/.test(part)) continue;
      const colonIndex = part.indexOf(":");
      if (colonIndex < 0) continue;
      const namePart = part.slice(0, colonIndex).replace(/^(?:mut|ref)\s+/, "").trim();
      const type = part.slice(colonIndex + 1).trim();
      const nameMatch = namePart.match(/([A-Za-z_][A-Za-z0-9_]*)\s*$/);
      if (!nameMatch || !type || nameMatch[1] === "_") continue;
      if (isEnvironmentParameter({ name: nameMatch[1], type })) continue;
      parameters.push({ name: nameMatch[1], type });
    }
    signaturePattern.lastIndex = closeIndex + 1;
    signature = signaturePattern.exec(source);
  }
  return parameters;
}

/** Lists unique named parameters from pasted Rust signatures, excluding the environment argument. */
export function suggestRampNamesFromRustSignature(pasted: string): string[] {
  const seen = new Set<string>();
  const names: string[] = [];
  for (const parameter of parseRustFunctionParameters(pasted)) {
    if (isEnvironmentParameter(parameter)) continue;
    if (seen.has(parameter.name)) continue;
    seen.add(parameter.name);
    names.push(parameter.name);
  }
  return names;
}

export interface RustSignatureHighlight {
  text: string;
  highlighted: boolean;
}

/** Splits a Rust signature so the selected named parameter can be highlighted. */
export function highlightRustSignatureParameter(
  signature: string,
  selectedParameter: string,
): RustSignatureHighlight[] {
  const selected = selectedParameter.trim();
  if (!selected) return [{ text: signature, highlighted: false }];

  const escaped = selected.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  const matcher = new RegExp(`\\b${escaped}(?=\\s*:)`, "g");
  const parts: RustSignatureHighlight[] = [];
  let cursor = 0;
  let match = matcher.exec(signature);
  while (match) {
    if (match.index > cursor) {
      parts.push({ text: signature.slice(cursor, match.index), highlighted: false });
    }
    parts.push({ text: match[0], highlighted: true });
    cursor = match.index + match[0].length;
    match = matcher.exec(signature);
  }
  if (cursor < signature.length) {
    parts.push({ text: signature.slice(cursor), highlighted: false });
  }
  return parts.length > 0 ? parts : [{ text: signature, highlighted: false }];
}

export const suggestRampNames = suggestRampNamesFromRustSignature;
export const suggestRampParameters = suggestRampNamesFromRustSignature;
export const suggestRampsFromRustSignature = suggestRampNamesFromRustSignature;
export const parseRustSignatureParameters = parseRustFunctionParameters;

// Issue #465: Compare Limits commands for two WASM artifact versions with shared inputs.
export interface LimitsVersionComparison {
  version: "A" | "B";
  label: string;
  artifactPath: string;
  command: string;
}

/**
 * Previews Limits for both profiles. A custom WASM path containing a
 * /release/ or /debug/ segment has that segment swapped per profile; any other
 * custom path is used unchanged. Without a custom path, paths come from the contract name.
 */
export function previewLimitsProfiles(
  options: CommandOptions,
  contractName = "contract",
  customPath = "",
): ProfilePreview[] {
  return BUILD_PROFILES.map((profile) => {
    const custom = customPath.trim();
    const artifactPath = custom
      ? custom.replace(/\/(release|debug)\//, `/${profile}/`)
      : profileArtifactPath(contractName, profile);
    return { profile, artifactPath, command: buildCommand({ ...options, command: "limits", path: artifactPath }) };
  });
 * Generates two Limits commands using the same function and ramp inputs while
 * pointing each command at a different WASM artifact path.
 */
export function compareLimitsCommands(
  options: CommandOptions,
  artifactPathA: string,
  artifactPathB: string,
): LimitsVersionComparison[] {
  const fallbackPath = hasPath(options.path) ? options.path : fallbackValues.limitsContract;
  const paths: Array<{ version: "A" | "B"; label: string; artifactPath: string }> = [
    { version: "A", label: "Version A", artifactPath: artifactPathA.trim() || fallbackPath },
    { version: "B", label: "Version B", artifactPath: artifactPathB.trim() || fallbackPath },
  ];
  const fn = options.fn.trim() || fallbackValues.limitsFunction;
  const ramp = options.ramp.trim() || fallbackValues.limitsRamp;
  return paths.map((entry) => ({
    ...entry,
    command: buildCommand({ ...options, command: "limits", path: entry.artifactPath, fn, ramp }),
  }));
}

export const compareLimitsVersions = compareLimitsCommands;
export const buildLimitsVersionComparison = compareLimitsCommands;
export const compareLimitsAcrossVersions = compareLimitsCommands;

// Issue #466: Distinguish Limits artifact loading, function lookup, and argument selection failures.
export type LimitsFailureStageId = "artifact-loading" | "function-lookup" | "argument-selection";

export interface LimitsFailureStageExplanation {
  id: LimitsFailureStageId;
  stage: "Artifact loading" | "Function lookup" | "Argument selection";
  summary: string;
  exampleError: string;
  cause: string;
  nextCheck: string;
  exampleCommand: string;
}

/**
 * Builds examples for the three failure stages using the configured WASM path,
 * function, and ramp parameter. Pure; no contract or CLI command is executed.
 */
export function explainLimitsFailureStages(options: CommandOptions): LimitsFailureStageExplanation[] {
  const artifactPath = hasPath(options.path) ? options.path : fallbackValues.limitsContract;
  const fn = options.fn.trim() || fallbackValues.limitsFunction;
  const ramp = options.ramp.trim() || fallbackValues.limitsRamp;
  const command = buildCommand({ ...options, command: "limits", path: artifactPath, fn, ramp });
  const quotedArtifact = quoteShellArg(protectOptionPrefix(artifactPath));
  return [
    {
      id: "artifact-loading",
      stage: "Artifact loading",
      summary: "The compiled WASM artifact could not be read or decoded before exports were inspected.",
      exampleError: `Error: failed to load WASM artifact "${artifactPath}": No such file or directory`,
      cause: "The --contract path is missing, points to a directory, or references a build that has not produced the file.",
      nextCheck: `Confirm the custom artifact exists before re-running: test -f ${quotedArtifact}`,
      exampleCommand: command,
    },
    {
      id: "function-lookup",
      stage: "Function lookup",
      summary: "The artifact loaded, but the requested function name was not found in its export table.",
      exampleError: `Error: function "${fn}" was not found in artifact "${artifactPath}"`,
      cause: "The --fn value does not match an exported entry point, differs by case, or comes from a stale artifact.",
      nextCheck: `Check that "${fn}" is exported by the contract that produced this WASM artifact.`,
      exampleCommand: command,
    },
    {
      id: "argument-selection",
      stage: "Argument selection",
      summary: "The function was found, but the ramp value did not match a selectable named argument.",
      exampleError: `Error: ramp parameter "${ramp}" is not a named argument of "${fn}"`,
      cause: "The --ramp value is not present in the function signature, or the environment argument was selected instead.",
      nextCheck: `Paste the Rust signature for "${fn}" and choose a named parameter other than env.`,
      exampleCommand: command,
    },
  ];
}

/** Classifies a Limit failure message into one of the three user-facing stages. */
export function classifyLimitsFailure(errorMessage: string): LimitsFailureStageId | null {
  const message = errorMessage.toLowerCase();
  if (!message.trim()) return null;
  const mentionsFunction = /\b(?:function|fn|exports?|exported|symbol)\b/.test(message);
  const describesLookupFailure =
    /\b(?:not found|missing|unknown|unrecognized|unsupported|lookup|no such|not exported|does not exist|absent|invalid)\b/.test(
      message,
    );
  if (mentionsFunction && describesLookupFailure) {
    return "function-lookup";
  }
  const mentionsArtifact = /\b(?:wasm|artifact|file|path)\b|\.wasm\b|--contract/.test(message);
  const describesArtifactFailure =
    /\b(?:not found|missing|load|read|open|decode|exist|denied|invalid|corrupt|parse|malformed|failed|error|unable|enoent)\b/.test(
      message,
    );
  if (
    (mentionsArtifact && describesArtifactFailure) ||
    /\b(?:no such file|enoent)\b/.test(message)
  ) {
    return "artifact-loading";
  }
  if (/\b(?:ramp|argument|parameter|signature|named arg)\b/.test(message)) {
    return "argument-selection";
  }
  return null;
}

export const classifyLimitsError = classifyLimitsFailure;
export const explainLimitsFailure = explainLimitsFailureStages;
export const getLimitsFailureStages = explainLimitsFailureStages;
export const buildLimitsWorksheet = buildLimitsWorksheetRows;
export const buildLimitsMeasurementWorksheet = buildLimitsWorksheetRows;
export const buildLimitsWorksheetCsvDownload = buildLimitsWorksheetCsv;
export const buildLimitsMeasurementWorksheetCsv = buildLimitsWorksheetCsv;

// Issue #468: Compare strict and standard Audit commands for the same source path.
export interface AuditModeComparison {
  path: string;
  standardCommand: string;
  strictCommand: string;
  flagDifference: string[];
}

/**
 * Builds the standard and strict Audit commands for one source path so the
 * only difference between them is the `--strict` flag (#468).
 */
export function compareAuditModes(options: CommandOptions): AuditModeComparison {
  const base: CommandOptions = { ...options, command: "audit", optionalArgOrder: ["strict"] };
  const standardCommand = buildCommand({ ...base, strict: false });
  const strictCommand = buildCommand({ ...base, strict: true });
  const standardArgs = new Set(standardCommand.split(" "));
  const flagDifference = strictCommand.split(" ").filter((arg) => !standardArgs.has(arg));
  return {
    path: hasPath(options.path) ? options.path : fallbackValues.auditPath,
    standardCommand,
    strictCommand,
    flagDifference,
  };
}

// Issue #452: Coverage report handoff note.
const coverageHandoffInstructions: Record<CommandOptions["format"], string[]> = {
  html: [
    "Run the command from the repository root.",
    "Open the generated HTML report in a browser to review covered and uncovered lines.",
    "Share screenshots or the report folder if you need a second review.",
  ],
  lcov: [
    "Run the command from the repository root.",
    "Upload or attach the generated lcov trace to your CI or coverage tool.",
    "Compare totals against the previous lcov trace before merging.",
  ],
  text: [
    "Run the command from the repository root.",
    "Read the coverage summary printed in the terminal.",
    "Paste the summary into the review thread or ticket.",
  ],
};

/**
 * Generates a Markdown handoff note for a Coverage draft with the project
 * path, chosen report format, exact command and recipient instructions (#452).
 */
export function buildCoverageHandoffNote(options: CommandOptions): string {
  const format = validateFormat(options.format) ? options.format : "html";
  const coverageOptions: CommandOptions = { ...options, command: "coverage", format };
  const projectPath = hasPath(options.path) ? options.path : ".";
  const command = buildCommand(coverageOptions);
  return [
    "# Coverage report handoff",
    "",
    `- **Project path:** \`${projectPath}\``,
    `- **Report format:** \`${format}\``,
    "",
    "## Command",
    "",
    "```bash",
    command,
    "```",
    "",
    "## Instructions for the recipient",
    "",
    ...coverageHandoffInstructions[format].map((step, index) => `${index + 1}. ${step}`),
    "",
  ].join("\n");
}

// Issue #458: Derive the Limits WASM path from a crate name.
export const LIMITS_WASM_TARGET_DIR = "target/wasm32v1-none/release";

export interface LimitsWasmPathPreview {
  crateName: string;
  artifactName: string;
  path: string;
  normalized: boolean;
  error: string | null;
}

/**
 * Previews the release WASM artifact path Cargo produces for a crate. Cargo
 * replaces hyphens with underscores in artifact names, so `batch-payout`
 * becomes `batch_payout.wasm` (#458).
 */
export function deriveLimitsWasmPath(crateName: string): LimitsWasmPathPreview {
  const trimmed = crateName.trim();
  const artifactName = trimmed.replace(/-/g, "_");
  let error: string | null = null;
  if (!trimmed) error = "Enter a crate name.";
  else if (!/^[A-Za-z][A-Za-z0-9_-]*$/.test(trimmed)) {
    error = "Crate names may only contain letters, digits, hyphens and underscores, and must start with a letter.";
  }
  return {
    crateName: trimmed,
    artifactName,
    path: error ? "" : `${LIMITS_WASM_TARGET_DIR}/${artifactName}.wasm`,
    normalized: artifactName !== trimmed,
    error,
  };
}

// Issue #460: Import Limits function names from contract spec JSON.
export interface ContractSpecImport {
  functions: string[];
  errors: string[];
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === "object" && value !== null && !Array.isArray(value);

const RUST_IDENTIFIER = /^[A-Za-z_][A-Za-z0-9_]*$/;

function specEntryFunctionName(entry: unknown): { name?: string; isFunction: boolean } {
  if (!isRecord(entry)) return { isFunction: false };
  // Stellar CLI JSON: { "type": "function", "name": "..." }
  if (entry.type === "function") {
    return { name: typeof entry.name === "string" ? entry.name : undefined, isFunction: true };
  }
  // XDR-style JSON: { "function_v0": { "name": "..." } }
  const wrapped = entry.function_v0 ?? entry.functionV0;
  if (wrapped !== undefined) {
    return {
      name: isRecord(wrapped) && typeof wrapped.name === "string" ? wrapped.name : undefined,
      isFunction: true,
    };
  }
  return { isFunction: false };
}

/**
 * Lists callable function names from a contract spec JSON document and reports
 * malformed specs instead of throwing (#460). Accepts an array of spec entries
 * or an object with a `functions` / `spec` array. Constructor and internal
 * `__`-prefixed entries are skipped because Limits cannot call them directly.
 */
export function parseContractSpecFunctions(raw: string): ContractSpecImport {
  const errors: string[] = [];
  if (!raw.trim()) return { functions: [], errors: ["Paste a contract spec JSON document."] };
  let data: unknown;
  try {
    data = JSON.parse(raw);
  } catch (error) {
    return { functions: [], errors: [`Malformed spec: ${(error as Error).message}`] };
  }
  const entries = Array.isArray(data)
    ? data
    : isRecord(data) && Array.isArray(data.functions)
      ? data.functions.map((fn) => (isRecord(fn) && fn.type === undefined ? { type: "function", ...fn } : fn))
      : isRecord(data) && Array.isArray(data.spec)
        ? data.spec
        : null;
  if (!entries) {
    return { functions: [], errors: ["Malformed spec: expected an array of spec entries or a \"functions\" array."] };
  }
  const functions: string[] = [];
  entries.forEach((entry, index) => {
    const { name, isFunction } = specEntryFunctionName(entry);
    if (!isFunction) return;
    if (!name) {
      errors.push(`Entry ${index} is a function without a string "name".`);
      return;
    }
    if (!RUST_IDENTIFIER.test(name)) {
      errors.push(`Entry ${index} has an invalid function name "${name}".`);
      return;
    }
    if (name.startsWith("__")) return;
    if (!functions.includes(name)) functions.push(name);
  });
  if (functions.length === 0 && errors.length === 0) errors.push("No callable functions found in the spec.");
  return { functions, errors };
}

// Issue #469: Audit pull request checklist Markdown export.
export interface AuditExportContext {
  scopePath: string;
  mode: "strict" | "standard";
  command: string;
}

const formatMarkdownInlineCode = (value: string): string => {
  if (!value.includes("`")) return `\`${value}\``;
  const longestRun = Math.max(...(value.match(/`+/g) ?? [""]).map((run) => run.length));
  const fence = "`".repeat(longestRun + 1);
  const pad = value.startsWith("`") || value.endsWith("`") ? " " : "";
  return `${fence}${pad}${value}${pad}${fence}`;
};

/** Resolves the normalized scope path, strict/standard mode, and generated Audit command. */
export function resolveAuditExportContext(
  options: CommandOptions,
  repoRoot?: string,
): AuditExportContext {
  const scopePath = hasPath(options.path)
    ? toRepoRelativePath(options.path, repoRoot)
    : fallbackValues.auditPath;
  const mode = options.strict ? "strict" : "standard";
  const command = buildCommand({ ...options, command: "audit", path: scopePath });
  return { scopePath, mode, command };
}

/**
 * Generates a Markdown pull request checklist with checkboxes for scope,
 * command, findings, and follow-up based on the active Audit configuration (#469).
 */
export function buildAuditPrChecklistMarkdown(
  options: CommandOptions,
  repoRoot?: string,
): string {
  const { scopePath, mode, command } = resolveAuditExportContext(options, repoRoot);
  const modeDetail =
    mode === "strict"
      ? "warnings fail the run with a non-zero exit status"
      : "warnings are informational and exit with status 0";

  return [
    "## Audit pull request checklist",
    "",
    `- [ ] **Scope:** Confirmed audit source directory ${formatMarkdownInlineCode(scopePath)} (${mode} mode).`,
    `- [ ] **Command:** Ran ${formatMarkdownInlineCode(command)} locally against the target revision.`,
    `- [ ] **Findings:** Reviewed reported authentication, arithmetic, and TTL warnings (${modeDetail}).`,
    "- [ ] **Follow-up:** Recorded owners, fixes, and regression tests for any open findings.",
    "",
  ].join("\n");
}

// Issue #471: Audit findings worksheet (empty table with location, observation, owner, resolution).
export const AUDIT_FINDINGS_WORKSHEET_COLUMNS = [
  "location",
  "observation",
  "owner",
  "resolution",
] as const;

export const DEFAULT_AUDIT_FINDINGS_ROWS = 3;

const normalizeWorksheetRowCount = (rowCount: number): number =>
  Number.isInteger(rowCount) && rowCount > 0 ? rowCount : DEFAULT_AUDIT_FINDINGS_ROWS;

/**
 * Builds a downloadable CSV containing an empty Audit findings table with
 * location, observation, owner, and resolution columns (#471).
 */
export function buildAuditFindingsWorksheetCsv(
  rowCount = DEFAULT_AUDIT_FINDINGS_ROWS,
): string {
  const rows = normalizeWorksheetRowCount(rowCount);
  const emptyRow = AUDIT_FINDINGS_WORKSHEET_COLUMNS.map(() => "").join(",");
  return [
    AUDIT_FINDINGS_WORKSHEET_COLUMNS.join(","),
    ...Array.from({ length: rows }, () => emptyRow),
    "",
  ].join("\n");
}

/**
 * Builds a downloadable Markdown Audit findings worksheet recording the active
 * source directory, strict/standard command, and an empty table with
 * location, observation, owner, and resolution columns (#471).
 */
export function buildAuditFindingsWorksheetMarkdown(
  options: CommandOptions,
  repoRoot?: string,
  rowCount = DEFAULT_AUDIT_FINDINGS_ROWS,
): string {
  const { scopePath, mode, command } = resolveAuditExportContext(options, repoRoot);
  const rows = normalizeWorksheetRowCount(rowCount);
  const modeDetail =
    mode === "strict"
      ? "strict (warnings fail with a non-zero exit status)"
      : "standard (warnings exit with status 0)";
  const emptyRow = `| ${AUDIT_FINDINGS_WORKSHEET_COLUMNS.map(() => "").join(" | ")} |`;

  return [
    "# Audit findings worksheet",
    "",
    `- **Scope:** ${formatMarkdownInlineCode(scopePath)}`,
    `- **Mode:** ${modeDetail}`,
    `- **Command:** ${formatMarkdownInlineCode(command)}`,
    "",
    "| Location | Observation | Owner | Resolution |",
    "| --- | --- | --- | --- |",
    ...Array.from({ length: rows }, () => emptyRow),
    "",
  ].join("\n");
}
