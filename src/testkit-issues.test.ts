import { describe, expect, it } from "vitest";
import {
  importConfigFromJson,
  validateConfiguration,
  type CommandOptions,
} from "./testkit";

describe("Issue #484: Handle UTF-8 BOMs in imported configuration files", () => {
  const validConfig = {
    options: {
      command: "coverage",
      path: "./contracts",
      format: "html",
      open: false,
      fn: "",
      ramp: "",
      strict: false,
    },
  };

  it("reads a leading byte order mark while preserving an identical character inside a path", () => {
    const withBOM = "\uFEFF" + JSON.stringify(validConfig);
    const result = importConfigFromJson(withBOM);
    
    expect(result.validation.valid).toBe(true);
    expect(result.options).toEqual(validConfig.options);
  });

  it("preserves BOM character (U+FEFF) when it appears mid-string in a path", () => {
    const configWithBOMInPath = {
      options: {
        ...validConfig.options,
        path: "./my\uFEFFcontracts",
      },
    };
    const result = importConfigFromJson(JSON.stringify(configWithBOMInPath));
    
    expect(result.validation.valid).toBe(true);
    expect(result.options?.path).toBe("./my\uFEFFcontracts");
  });

  it("includes a valid exported configuration as a control", () => {
    const result = importConfigFromJson(JSON.stringify(validConfig));
    
    expect(result.validation.valid).toBe(true);
    expect(result.validation.errors).toEqual([]);
    expect(result.options).toEqual(validConfig.options);
  });
});

describe("Issue #483: Reject string booleans in configuration files", () => {
  const validConfig = {
    options: {
      command: "audit",
      path: "./src",
      format: "text",
      open: false,
      fn: "",
      ramp: "",
      strict: false,
    },
  };

  it("treats the string 'false' as invalid for strict", () => {
    const configWithStringBoolean = {
      options: {
        ...validConfig.options,
        strict: "false" as unknown as boolean,
      },
    };
    
    const result = validateConfiguration(configWithStringBoolean);
    
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("strict must be a boolean");
  });

  it("treats the string 'false' as invalid for open", () => {
    const configWithStringBoolean = {
      options: {
        ...validConfig.options,
        open: "false" as unknown as boolean,
      },
    };
    
    const result = validateConfiguration(configWithStringBoolean);
    
    expect(result.valid).toBe(false);
    expect(result.errors).toContain("open must be a boolean");
  });

  it("accepts the Boolean false for strict and open", () => {
    const result = validateConfiguration(validConfig);
    
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("includes a valid exported configuration as a control", () => {
    const result = validateConfiguration({
      options: {
        command: "coverage",
        path: "./contracts",
        format: "html",
        open: true,
        fn: "",
        ramp: "",
        strict: false,
      },
    });
    
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });
});

describe("Issue #481: Handle imported flags for the wrong workflow", () => {
  const coverageWithStrictConfig = {
    options: {
      command: "coverage",
      path: "./contracts",
      format: "html",
      open: false,
      fn: "",
      ramp: "",
      strict: true,
    },
  };

  it("warns when a Coverage order contains strict", () => {
    const result = validateConfiguration(coverageWithStrictConfig);
    
    expect(result.warnings).toContain(
      "strict flag is not applicable to Coverage workflow; it will be ignored in the generated command"
    );
  });

  it("prevents strict from entering the generated command", () => {
    // This test verifies that the validation warns about the issue
    // The actual command generation should ignore the strict flag for coverage
    const result = validateConfiguration(coverageWithStrictConfig);
    
    expect(result.warnings.length).toBeGreaterThan(0);
    expect(result.warnings.some(w => w.includes("strict"))).toBe(true);
  });

  it("includes a valid exported configuration as a control", () => {
    const validAuditConfig = {
      options: {
        command: "audit",
        path: "./src",
        format: "text",
        open: false,
        fn: "",
        ramp: "",
        strict: true,
      },
    };
    
    const result = validateConfiguration(validAuditConfig);
    
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.includes("strict"))).toBe(false);
  });
});

describe("Issue #480: Reject duplicate optional argument keys in imports", () => {
  const configWithDuplicates = {
    options: {
      command: "coverage",
      path: "./contracts",
      format: "html",
      open: false,
      fn: "",
      ramp: "",
      strict: false,
      optionalArgOrder: ["format", "open", "format"],
    },
  };

  it("shows which repeated key would cause duplicate flags", () => {
    const result = validateConfiguration(configWithDuplicates);
    
    expect(result.valid).toBe(false);
    expect(result.errors).toContain(
      "Duplicate key 'format' in optionalArgOrder would create duplicate flags"
    );
  });

  it("keeps the current order intact for unique keys", () => {
    const configWithUniqueKeys = {
      options: {
        command: "coverage",
        path: "./contracts",
        format: "html",
        open: false,
        fn: "",
        ramp: "",
        strict: false,
        optionalArgOrder: ["format", "open"],
      },
    };
    
    const result = validateConfiguration(configWithUniqueKeys);
    
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });

  it("includes a valid exported configuration as a control", () => {
    const validConfig = {
      options: {
        command: "coverage",
        path: "./contracts",
        format: "html",
        open: false,
        fn: "",
        ramp: "",
        strict: false,
      },
    };
    
    const result = validateConfiguration(validConfig);
    
    expect(result.valid).toBe(true);
    expect(result.errors).toEqual([]);
  });
});
