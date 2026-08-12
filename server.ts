import express from "express";
import path from "path";
import * as fs from "fs";
import * as os from "os";
import http from "http";
import { WebSocketServer } from "ws";
import { exec, spawn } from "child_process";
import { createServer as createViteServer } from "vite";
import vm from "vm";

let _isPythonAvailable: boolean | null = null;
async function checkPythonAvailable(): Promise<boolean> {
  if (_isPythonAvailable !== null) return _isPythonAvailable;
  return new Promise((resolve) => {
    const proc = spawn("python3", ["--version"]);
    proc.on("error", () => {
      _isPythonAvailable = false;
      resolve(false);
    });
    proc.on("exit", (code) => {
      _isPythonAvailable = (code === 0);
      resolve(code === 0);
    });
  });
}

function translateImports(line: string): string {
  const trimmed = line.trim();
  
  // 1. Handle: from xxx import yyy, zzz
  const fromImportMatch = trimmed.match(/^from\s+([a-zA-Z0-9_.]+)\s+import\s+(.+)$/);
  if (fromImportMatch) {
    const moduleName = fromImportMatch[1];
    const importsStr = fromImportMatch[2];
    const imports = importsStr.split(',').map(s => s.trim());
    
    const jsImports = imports.map(imp => {
      const aliasMatch = imp.match(/^([a-zA-Z0-9_]+)\s+as\s+([a-zA-Z0-9_]+)$/);
      if (aliasMatch) {
        return `let ${aliasMatch[2]} = ${moduleName}.${aliasMatch[1]};`;
      }
      return `let ${imp} = ${moduleName}.${imp};`;
    });
    return jsImports.join(" ");
  }

  // 2. Handle: import xxx as yyy
  const importAsMatch = trimmed.match(/^import\s+([a-zA-Z0-9_.]+)\s+as\s+([a-zA-Z0-9_]+)$/);
  if (importAsMatch) {
    const moduleName = importAsMatch[1];
    const aliasName = importAsMatch[2];
    return `let ${aliasName} = ${moduleName};`;
  }

  // 3. Handle: import xxx, yyy
  if (trimmed.startsWith("import ")) {
    return `// ${trimmed}`;
  }

  return line;
}

function convertFStrings(str: string): string {
  // Triple-double quoted f-strings: f"""...""" or F"""..."""
  str = str.replace(/\b[fF]"""([^"\\]*(?:\\.[^"\\]*)*)"""/g, (match, content) => {
    let jsContent = content.replace(/\{([^}]+)\}/g, "${$1}");
    return "`" + jsContent + "`";
  });

  // Triple-single quoted f-strings: f'''...''' or F'''...'''
  str = str.replace(/\b[fF]'''([^'\\]*(?:\\.[^'\\]*)*)'''/g, (match, content) => {
    let jsContent = content.replace(/\{([^}]+)\}/g, "${$1}");
    return "`" + jsContent + "`";
  });

  // Double quoted f-strings: f"..." or F"..."
  str = str.replace(/\b[fF]"([^"\\]*(?:\\.[^"\\]*)*)"/g, (match, content) => {
    let jsContent = content.replace(/\{([^}]+)\}/g, "${$1}");
    return "`" + jsContent + "`";
  });

  // Single quoted f-strings: f'...' or F'...'
  str = str.replace(/\b[fF]'([^'\\]*(?:\\.[^'\\]*)*)'/g, (match, content) => {
    let jsContent = content.replace(/\{([^}]+)\}/g, "${$1}");
    return "`" + jsContent + "`";
  });

  return str;
}

function translatePythonToJS(pythonCode: string): string {
  const lines = pythonCode.split(/\r?\n/);
  const jsLines: string[] = [];
  const indentStack: number[] = [-1]; // Starts with -1 to represent base scope
  
  let openBrackets = 0;
  let openParentheses = 0;
  let openBraces = 0;
  
  // Collect all function names defined with "def " so we can automatically prefix call sites with "await"
  const userFunctions = new Set<string>();
  for (let line of lines) {
    const trimmed = line.trim();
    const defMatch = trimmed.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
    if (defMatch) {
      userFunctions.add(defMatch[1]);
    }
  }

  // Helper to split line code and inline comments
  const splitLineComment = (line: string): { code: string; comment: string } => {
    let inSingleQuote = false;
    let inDoubleQuote = false;
    let commentStart = -1;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === "'" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
      } else if (char === '"' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
      } else if (char === '#' && !inSingleQuote && !inDoubleQuote) {
        commentStart = i;
        break;
      }
    }
    if (commentStart !== -1) {
      return {
        code: line.substring(0, commentStart),
        comment: line.substring(commentStart)
      };
    }
    return { code: line, comment: "" };
  };

  for (let i = 0; i < lines.length; i++) {
    const originalLine = lines[i];
    const trimmed = originalLine.trim();
    
    // Handle comments or empty lines
    if (trimmed === "") {
      jsLines.push("");
      continue;
    }

    // Split code and comment
    const { code: codePart, comment: commentPart } = splitLineComment(originalLine);
    const trimmedCode = codePart.trim();

    // If the entire line is a comment, keep it as is
    if (trimmedCode === "" && commentPart !== "") {
      jsLines.push(originalLine.replace("#", "//"));
      continue;
    }

    // Measure indentation (count of leading spaces/tabs)
    const leadingWhitespace = codePart.match(/^\s*/)?.[0] || "";
    const indent = leadingWhitespace.length;

    // Check if we need to close braces
    while (indentStack.length > 1 && indent <= indentStack[indentStack.length - 1]) {
      indentStack.pop();
      const closeWhitespace = " ".repeat(indentStack[indentStack.length - 1] === -1 ? 0 : indentStack[indentStack.length - 1]);
      jsLines.push(`${closeWhitespace}}`);
    }

    // Parse the line content
    let jsContent = trimmedCode;

    // Translate imports early
    if (jsContent.startsWith("import ") || jsContent.startsWith("from ")) {
      jsContent = translateImports(jsContent);
    }

    // Convert f-strings early
    jsContent = convertFStrings(jsContent);

    // Remove trailing colon if it is part of block statements (we add opening brace instead)
    const isBlockStarter = jsContent.endsWith(":") && (
      jsContent.startsWith("def ") ||
      jsContent.startsWith("if ") ||
      jsContent.startsWith("elif ") ||
      jsContent.startsWith("for ") ||
      jsContent.startsWith("while ") ||
      jsContent.startsWith("except ") ||
      jsContent.startsWith("class ") ||
      jsContent === "else:" ||
      jsContent === "try:" ||
      jsContent === "except:" ||
      jsContent === "finally:" ||
      jsContent.startsWith("if(") ||
      jsContent.startsWith("elif(") ||
      jsContent.startsWith("while(") ||
      jsContent.startsWith("with ")
    );
    if (isBlockStarter) {
      jsContent = jsContent.substring(0, jsContent.length - 1).trim();
    }

    let isBlockKeyword = false;

    // Handle with open(...) as var:
    const withOpenMatch = trimmedCode.match(/^with\s+open\s*\(\s*([^,)]+)\s*(?:,\s*([^)]+))?\s*\)\s*as\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:/);
    if (withOpenMatch) {
      const fileExpr = withOpenMatch[1].trim();
      const modeExpr = withOpenMatch[2] ? withOpenMatch[2].trim() : "'r'";
      const varName = withOpenMatch[3];
      jsContent = `let ${varName} = open(${fileExpr}, ${modeExpr}); {`;
      isBlockKeyword = true;
    }

    // 1. Convert "def function_name(args)"
    const defMatch = !withOpenMatch ? jsContent.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\((.*)\)/) : null;
    if (defMatch) {
      const funcName = defMatch[1];
      const funcArgs = defMatch[2];
      jsContent = `async function ${funcName}(${funcArgs}) {`;
      isBlockKeyword = true;
    }
    // 2. Convert "if / elif / else"
    else if (!withOpenMatch && (jsContent.startsWith("if ") || jsContent.startsWith("if("))) {
      let cond = jsContent.startsWith("if ") ? jsContent.substring(3).trim() : jsContent.substring(2).trim();
      jsContent = `if (${cond}) {`;
      isBlockKeyword = true;
    }
    else if (jsContent.startsWith("elif ") || jsContent.startsWith("elif(")) {
      let cond = jsContent.startsWith("elif ") ? jsContent.substring(5).trim() : jsContent.substring(4).trim();
      jsContent = `else if (${cond}) {`;
      isBlockKeyword = true;
    }
    else if (jsContent === "else") {
      jsContent = `else {`;
      isBlockKeyword = true;
    }
    // 3. Convert loops "for x in y" or "while x"
    else if (jsContent.startsWith("for ")) {
      const loopParts = jsContent.substring(4).trim().split(/\s+in\s+/);
      if (loopParts.length >= 2) {
        const loopVar = loopParts[0].trim();
        let loopIter = loopParts.slice(1).join(" in ").trim();
        // Handle range(start, end, step)
        if (loopIter.startsWith("range(")) {
          loopIter = `__range${loopIter.substring(5)}`;
        }
        jsContent = `for (let ${loopVar} of ${loopIter}) {`;
        isBlockKeyword = true;
      }
    }
    else if (jsContent.startsWith("while ") || jsContent.startsWith("while(")) {
      let cond = jsContent.startsWith("while ") ? jsContent.substring(6).trim() : jsContent.substring(5).trim();
      jsContent = `while (${cond}) {`;
      isBlockKeyword = true;
    }
    else if (jsContent === "try") {
      jsContent = "try {";
      isBlockKeyword = true;
    }
    else if (jsContent.startsWith("except ") || jsContent === "except") {
      const exceptMatch = jsContent.match(/^except\s+.*?\s+as\s+([a-zA-Z0-9_]+)/);
      const errVar = exceptMatch ? exceptMatch[1] : "err";
      jsContent = `catch (${errVar}) {`;
      isBlockKeyword = true;
    }
    else if (jsContent === "finally") {
      jsContent = "finally {";
      isBlockKeyword = true;
    }
    else if (jsContent.startsWith("class ")) {
      jsContent = `${jsContent} {`;
      isBlockKeyword = true;
    }

    if (isBlockKeyword) {
      indentStack.push(indent);
    }

    // Track open structural tokens on original trimmed code before translations modify it
    let inDoubleQuote = false;
    let inSingleQuote = false;
    for (let j = 0; j < trimmedCode.length; j++) {
      const char = trimmedCode[j];
      if (char === '\\') {
        j++;
        continue;
      }
      if (char === '"' && !inSingleQuote) {
        inDoubleQuote = !inDoubleQuote;
      } else if (char === "'" && !inDoubleQuote) {
        inSingleQuote = !inSingleQuote;
      } else if (!inDoubleQuote && !inSingleQuote) {
        if (char === '(') openParentheses++;
        else if (char === ')') openParentheses = Math.max(0, openParentheses - 1);
        else if (char === '[') openBrackets++;
        else if (char === ']') openBrackets = Math.max(0, openBrackets - 1);
        else if (char === '{') openBraces++;
        else if (char === '}') openBraces = Math.max(0, openBraces - 1);
      }
    }

    const hasOpenStructure = openBraces > 0 || openBrackets > 0 || openParentheses > 0;

    // Now, do Python specific functions and keywords translation
    // Boolean mapping
    jsContent = jsContent.replace(/\bTrue\b/g, "true").replace(/\bFalse\b/g, "false");
    // None mapping
    jsContent = jsContent.replace(/\bNone\b/g, "null");

    // Comparison operators: is not -> !==, is -> ===
    jsContent = jsContent.replace(/\bis\s+not\b/g, "!==").replace(/\bis\b/g, "===");

    // Negative indexes (like array[-1]) -> array.at(-1)
    jsContent = jsContent.replace(/\[\s*-\s*([0-9]+)\s*\]/g, ".at(-$1)");

    // Standard functions: len(), min(), max(), sum(), int(), str(), float()
    jsContent = jsContent.replace(/\blen\(([^)]*)\)/g, "__len($1)");
    jsContent = jsContent.replace(/\bint\(([^)]*)\)/g, "parseInt($1, 10)");
    jsContent = jsContent.replace(/\bstr\(([^)]*)\)/g, "String($1)");
    jsContent = jsContent.replace(/\bfloat\(([^)]*)\)/g, "parseFloat($1)");
    jsContent = jsContent.replace(/\bsum\(([^)]*)\)/g, "__sum($1)");
    jsContent = jsContent.replace(/\bmin\(([^)]*)\)/g, "__min($1)");
    jsContent = jsContent.replace(/\bmax\(([^)]*)\)/g, "__max($1)");

    // Membership: left not in right / left in right -> [!]__in(left, right)
    if (!trimmedCode.startsWith("for ")) {
      jsContent = jsContent.replace(/\b([a-zA-Z0-9_."'()\[\]]+)\s+not\s+in\s+([a-zA-Z0-9_."'()\[\]]+)\b/g, "!__in($1, $2)");
      jsContent = jsContent.replace(/\b([a-zA-Z0-9_."'()\[\]]+)\s+in\s+([a-zA-Z0-9_."'()\[\]]+)\b/g, "__in($1, $2)");
    }

    // logical operators: and, or, not
    jsContent = jsContent
      .replace(/\band\b/g, "&&")
      .replace(/\bor\b/g, "||")
      .replace(/\bnot\b/g, "!");

    // print() -> await __print()
    jsContent = jsContent.replace(/\bprint\(/g, "await __print(");
    // input() -> await __input()
    jsContent = jsContent.replace(/\binput\(/g, "await __input(");

    // Automatically prepend await to user function calls
    userFunctions.forEach((func) => {
      if (!trimmedCode.startsWith("def ")) {
        const regex = new RegExp(`\\b${func}\\(`, "g");
        jsContent = jsContent.replace(regex, (match, offset, str) => {
          const before = str.substring(Math.max(0, offset - 6), offset);
          if (before.trim().endsWith("await")) {
            return match;
          }
          return `await ${match}`;
        });
      }
    });

    // Append standard semicolon
    if (!jsContent.endsWith("{") && !jsContent.endsWith("}") && !jsContent.startsWith("//") && !hasOpenStructure) {
      jsContent = jsContent + ";";
    }

    // Reconstruct the line with the comment
    let jsComment = "";
    if (commentPart !== "") {
      jsComment = " //" + commentPart.substring(1);
    }

    jsLines.push(leadingWhitespace + jsContent + jsComment);
  }

  // Close any remaining blocks
  while (indentStack.length > 1) {
    indentStack.pop();
    const closeWhitespace = " ".repeat(indentStack[indentStack.length - 1] === -1 ? 0 : indentStack[indentStack.length - 1]);
    jsLines.push(`${closeWhitespace}}`);
  }

  return jsLines.join("\n");
}

async function runJavascriptSandbox(
  jsCode: string,
  onStdout: (data: string) => void,
  onStderr: (data: string) => void,
  onInputRequested: () => Promise<string>,
  onExit: (code: number) => void,
  virtualFiles: Record<string, string> = {}
) {
  try {
    // Inject prototypes safely
    const ArrayPolyfills = () => {
      if (!(Array.prototype as any).append) {
        Object.defineProperty(Array.prototype, "append", {
          value: function(item: any) { this.push(item); return this; },
          writable: true,
          configurable: true
        });
      }
      if (!(Array.prototype as any).extend) {
        Object.defineProperty(Array.prototype, "extend", {
          value: function(iterable: any) { this.push(...iterable); return this; },
          writable: true,
          configurable: true
        });
      }
      if (!(Array.prototype as any).insert) {
        Object.defineProperty(Array.prototype, "insert", {
          value: function(index: number, item: any) { this.splice(index, 0, item); return this; },
          writable: true,
          configurable: true
        });
      }
      if (!(Array.prototype as any).remove) {
        Object.defineProperty(Array.prototype, "remove", {
          value: function(item: any) {
            const idx = this.indexOf(item);
            if (idx !== -1) this.splice(idx, 1);
            else throw new Error("ValueError: list.remove(x): x not in list");
            return this;
          },
          writable: true,
          configurable: true
        });
      }
      if (!(Array.prototype as any).clear) {
        Object.defineProperty(Array.prototype, "clear", {
          value: function() { this.length = 0; return this; },
          writable: true,
          configurable: true
        });
      }
      if (!(Array.prototype as any).count) {
        Object.defineProperty(Array.prototype, "count", {
          value: function(item: any) { return this.filter((x: any) => x === item).length; },
          writable: true,
          configurable: true
        });
      }
    };

    const StringPolyfills = () => {
      if (!(String.prototype as any).strip) {
        Object.defineProperty(String.prototype, "strip", {
          value: function() { return this.trim(); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).lstrip) {
        Object.defineProperty(String.prototype, "lstrip", {
          value: function() { return this.trimStart(); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).rstrip) {
        Object.defineProperty(String.prototype, "rstrip", {
          value: function() { return this.trimEnd(); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).lower) {
        Object.defineProperty(String.prototype, "lower", {
          value: function() { return this.toLowerCase(); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).upper) {
        Object.defineProperty(String.prototype, "upper", {
          value: function() { return this.toUpperCase(); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).startswith) {
        Object.defineProperty(String.prototype, "startswith", {
          value: function(prefix: string) { return this.startsWith(prefix); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).endswith) {
        Object.defineProperty(String.prototype, "endswith", {
          value: function(suffix: string) { return this.endsWith(suffix); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).isdigit) {
        Object.defineProperty(String.prototype, "isdigit", {
          value: function() { return /^\d+$/.test(this); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).isalpha) {
        Object.defineProperty(String.prototype, "isalpha", {
          value: function() { return /^[a-zA-Z]+$/.test(this); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).count) {
        Object.defineProperty(String.prototype, "count", {
          value: function(sub: string) { return this.split(sub).length - 1; },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).find) {
        Object.defineProperty(String.prototype, "find", {
          value: function(sub: string) { return this.indexOf(sub); },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).join) {
        Object.defineProperty(String.prototype, "join", {
          value: function(iterable: any) {
            if (!iterable) return "";
            return Array.from(iterable).join(this);
          },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).title) {
        Object.defineProperty(String.prototype, "title", {
          value: function() {
            return this.replace(/\b\w/g, (c: string) => c.toUpperCase());
          },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).capitalize) {
        Object.defineProperty(String.prototype, "capitalize", {
          value: function() {
            if (this.length === 0) return this;
            return this.charAt(0).toUpperCase() + this.slice(1).toLowerCase();
          },
          writable: true,
          configurable: true
        });
      }
      if (!(String.prototype as any).isalnum) {
        Object.defineProperty(String.prototype, "isalnum", {
          value: function() {
            return /^[a-zA-Z0-9]+$/.test(this);
          },
          writable: true,
          configurable: true
        });
      }
    };

    ArrayPolyfills();
    StringPolyfills();

    // Helpers
    const __len = (obj: any) => {
      if (obj === null || obj === undefined) return 0;
      if (typeof obj.length === 'number') return obj.length;
      if (typeof obj.size === 'number') return obj.size;
      if (typeof obj === 'object') return Object.keys(obj).length;
      return 0;
    };

    const __range = (start: number, end?: number, step: number = 1) => {
      if (end === undefined) {
        end = start;
        start = 0;
      }
      const arr = [];
      if (step > 0) {
        for (let i = start; i < end; i += step) arr.push(i);
      } else if (step < 0) {
        for (let i = start; i > end; i += step) arr.push(i);
      }
      return arr;
    };

    const __print = async (...args: any[]) => {
      const out = args.map(arg => {
        if (arg === null) return 'None';
        if (arg === true) return 'True';
        if (arg === false) return 'False';
        if (arg === undefined) return 'None';
        if (typeof arg === 'object') {
          try {
            return JSON.stringify(arg)
              .replace(/:/g, ': ')
              .replace(/,/g, ', ')
              .replace(/"/g, "'");
          } catch {
            return String(arg);
          }
        }
        return String(arg);
      }).join(' ') + '\n';
      onStdout(out);
    };

    const __input = async (promptMsg?: string) => {
      if (promptMsg) {
        onStdout(promptMsg);
      }
      return await onInputRequested();
    };

    const __in = (x: any, y: any) => {
      if (Array.isArray(y) || typeof y === 'string') {
        return y.includes(x);
      }
      if (y && typeof y === 'object') {
        return x in y;
      }
      return false;
    };

    const __sum = (arr: number[]) => arr.reduce((a, b) => a + b, 0);

    const __min = (...args: any[]) => {
      if (args.length === 1 && (Array.isArray(args[0]) || args[0] instanceof Set || args[0] instanceof Map)) {
        const arr = Array.from(args[0]);
        if (arr.length === 0) throw new Error("ValueError: min() arg is an empty sequence");
        return Math.min(...arr.map(Number));
      }
      return Math.min(...args);
    };

    const __max = (...args: any[]) => {
      if (args.length === 1 && (Array.isArray(args[0]) || args[0] instanceof Set || args[0] instanceof Map)) {
        const arr = Array.from(args[0]);
        if (arr.length === 0) throw new Error("ValueError: max() arg is an empty sequence");
        return Math.max(...arr.map(Number));
      }
      return Math.max(...args);
    };

    const abs = Math.abs;
    const len = __len;
    const sum = __sum;
    const min = __min;
    const max = __max;

    const round = (x: number, ndigits = 0): number => {
      const factor = Math.pow(10, ndigits);
      return Math.round(x * factor) / factor;
    };

    const str = (x: any): string => {
      if (x === null || x === undefined) return 'None';
      if (x === true) return 'True';
      if (x === false) return 'False';
      if (Array.isArray(x)) return '[' + x.map(str).join(', ') + ']';
      return String(x);
    };

    const int = (x: any, base?: number): number => {
      if (x === undefined || x === null || x === '') return 0;
      if (typeof x === 'number') return Math.floor(x);
      if (base !== undefined) return parseInt(String(x), base);
      return parseInt(String(x), 10);
    };

    const float = (x: any): number => {
      if (x === undefined || x === null || x === '') return 0.0;
      return parseFloat(x);
    };

    const list = (x: any): any[] => {
      if (x === undefined || x === null) return [];
      if (x instanceof Set || x instanceof Map) return Array.from(x);
      if (typeof x === 'string') return Array.from(x);
      if (Array.isArray(x)) return [...x];
      return Array.from(x);
    };

    const dict = (x: any): any => {
      if (!x) return {};
      if (Array.isArray(x)) return Object.fromEntries(x);
      return { ...x };
    };

    const set = (x: any): Set<any> => {
      if (!x) return new Set();
      return new Set(Array.from(x));
    };

    const tuple = (x: any): any[] => list(x);
    const range = __range;

    const enumerate = (iterable: any, start = 0): [number, any][] => {
      return Array.from(iterable).map((val, idx) => [idx + start, val]);
    };

    const zip = (...iterables: any[]): any[][] => {
      const arrs = iterables.map(it => Array.from(it));
      const minLen = Math.min(...arrs.map(a => a.length));
      const res: any[][] = [];
      for (let i = 0; i < minLen; i++) {
        res.push(arrs.map(a => a[i]));
      }
      return res;
    };

    const any = (iterable: any): boolean => {
      if (!iterable) return false;
      return Array.from(iterable).some(Boolean);
    };

    const all = (iterable: any): boolean => {
      if (!iterable) return true;
      return Array.from(iterable).every(Boolean);
    };

    const pyIn = (item: any, iterable: any): boolean => {
      if (!iterable) return false;
      if (typeof iterable.includes === 'function') {
        return iterable.includes(item);
      }
      if (iterable instanceof Set || iterable instanceof Map) {
        return iterable.has(item);
      }
      if (typeof iterable === 'object') {
        return item in iterable;
      }
      if (typeof iterable === 'string') {
        return iterable.includes(item);
      }
      return false;
    };

    const map = (func: any, iterable: any): any[] => {
      return Array.from(iterable).map(func);
    };

    const filter = (func: any, iterable: any): any[] => {
      return Array.from(iterable).filter(func);
    };

    const sorted = (iterable: any, key?: any, reverse = false): any[] => {
      const arr = Array.from(iterable);
      arr.sort((a, b) => {
        let valA = key ? key(a) : a;
        let valB = key ? key(b) : b;
        if (valA < valB) return reverse ? 1 : -1;
        if (valA > valB) return reverse ? -1 : 1;
        return 0;
      });
      return arr;
    };

    const math = {
      pi: Math.PI,
      e: Math.E,
      inf: Infinity,
      nan: NaN,
      sqrt: Math.sqrt,
      floor: Math.floor,
      ceil: Math.ceil,
      pow: Math.pow,
      sin: Math.sin,
      cos: Math.cos,
      tan: Math.tan,
      log: Math.log,
      log2: Math.log2,
      log10: Math.log10,
      exp: Math.exp,
      fabs: Math.abs,
      gcd: (a: number, b: number): number => {
        let x = Math.abs(a);
        let y = Math.abs(b);
        while (y) {
          const t = y;
          y = x % y;
          x = t;
        }
        return x;
      },
      factorial: (n: number): number => {
        if (n < 0) return NaN;
        if (n === 0 || n === 1) return 1;
        let r = 1;
        for (let i = 2; i <= n; i++) r *= i;
        return r;
      },
      comb: (n: number, k: number): number => {
        if (k < 0 || k > n) return 0;
        if (k === 0 || k === n) return 1;
        let actualK = k;
        if (actualK > n / 2) actualK = n - actualK;
        let res = 1;
        for (let i = 1; i <= actualK; i++) {
          res = res * (n - actualK + i) / i;
        }
        return Math.round(res);
      },
      perm: (n: number, k?: number): number => {
        let actualK = k;
        if (actualK === undefined) actualK = n;
        if (actualK < 0 || actualK > n) return 0;
        let res = 1;
        for (let i = 0; i < actualK; i++) {
          res *= (n - i);
        }
        return res;
      }
    };

    const random = {
      random: () => Math.random(),
      seed: () => {},
      randint: (a: number, b: number) => Math.floor(Math.random() * (b - a + 1)) + a,
      choice: (seq: any[]) => {
        if (!seq || seq.length === 0) throw new Error("IndexError: choice from empty sequence");
        return seq[Math.floor(Math.random() * seq.length)];
      },
      choices: (population: any[], k = 1) => {
        const res = [];
        for (let i = 0; i < k; i++) {
          res.push(population[Math.floor(Math.random() * population.length)]);
        }
        return res;
      },
      shuffle: (seq: any[]) => {
        for (let i = seq.length - 1; i > 0; i--) {
          const j = Math.floor(Math.random() * (i + 1));
          const temp = seq[i];
          seq[i] = seq[j];
          seq[j] = temp;
        }
        return seq;
      },
      randrange: (start: number, stop?: number, step = 1) => {
        let actualStart = start;
        let actualStop = stop;
        if (actualStop === undefined) {
          actualStop = actualStart;
          actualStart = 0;
        }
        const elements = [];
        for (let i = actualStart; i < actualStop; i += step) {
          elements.push(i);
        }
        if (elements.length === 0) throw new Error("ValueError: empty range for randrange()");
        return elements[Math.floor(Math.random() * elements.length)];
      },
      uniform: (a: number, b: number) => Math.random() * (b - a) + a
    };

    class DefaultDict {
      constructor(defaultFactory: any) {
        return new Proxy({}, {
          get: (target: any, name: any) => {
            if (name === 'constructor' || name === 'prototype' || typeof name === 'symbol') {
              return target[name];
            }
            if (!(name in target)) {
              target[name] = typeof defaultFactory === 'function' ? defaultFactory() : defaultFactory;
            }
            return target[name];
          },
          set: (target: any, name: any, value: any) => {
            target[name] = value;
            return true;
          }
        });
      }
    }

    class Counter {
      constructor(iterable: any) {
        const self = new Proxy({} as any, {
          get: (target: any, name: any) => {
            if (name === 'most_common') {
              return (n?: number) => {
                const entries = Object.entries(target).map(([k, v]) => [isNaN(Number(k)) ? k : Number(k), v]);
                entries.sort((a: any, b: any) => b[1] - a[1]);
                return n === undefined ? entries : entries.slice(0, n);
              };
            }
            if (name === 'constructor' || name === 'prototype' || typeof name === 'symbol') {
              return target[name];
            }
            return name in target ? target[name] : 0;
          },
          set: (target: any, name: any, value: any) => {
            target[name] = value;
            return true;
          }
        });
        if (iterable) {
          for (const item of iterable) {
            self[item] = self[item] + 1;
          }
        }
        return self;
      }
    }

    class Deque {
      arr: any[];
      constructor(iterable?: any) {
        this.arr = iterable ? Array.from(iterable) : [];
      }
      append(x: any) { this.arr.push(x); }
      appendleft(x: any) { this.arr.unshift(x); }
      pop() { return this.arr.pop(); }
      popleft() { return this.arr.shift(); }
      extend(iterable: any) { this.arr.push(...iterable); }
      extendleft(iterable: any) { this.arr.unshift(...Array.from(iterable).reverse()); }
      rotate(n = 1) {
        if (this.arr.length === 0) return;
        if (n > 0) {
          for (let i = 0; i < n % this.arr.length; i++) {
            this.arr.unshift(this.arr.pop());
          }
        } else {
          for (let i = 0; i < Math.abs(n) % this.arr.length; i++) {
            this.arr.push(this.arr.shift());
          }
        }
      }
      clear() { this.arr = []; }
      get length() { return this.arr.length; }
    }

    const collections = {
      defaultdict: DefaultDict,
      Counter: Counter,
      deque: Deque
    };

    const heapq = {
      heappush: (heap: any[], item: any) => {
        heap.push(item);
        let idx = heap.length - 1;
        const compare = (a: any, b: any) => {
          if (Array.isArray(a) && Array.isArray(b)) {
            return a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0);
          }
          return a < b ? -1 : (a > b ? 1 : 0);
        };
        while (idx > 0) {
          const pIdx = Math.floor((idx - 1) / 2);
          if (compare(heap[idx], heap[pIdx]) < 0) {
            const temp = heap[idx];
            heap[idx] = heap[pIdx];
            heap[pIdx] = temp;
            idx = pIdx;
          } else {
            break;
          }
        }
      },
      heappop: (heap: any[]) => {
        if (heap.length === 0) return undefined;
        const res = heap[0];
        const last = heap.pop();
        if (heap.length > 0) {
          heap[0] = last;
          let idx = 0;
          const compare = (a: any, b: any) => {
            if (Array.isArray(a) && Array.isArray(b)) {
              return a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0);
            }
            return a < b ? -1 : (a > b ? 1 : 0);
          };
          while (true) {
            const left = 2 * idx + 1;
            const right = 2 * idx + 2;
            let smallest = idx;
            if (left < heap.length && compare(heap[left], heap[smallest]) < 0) {
              smallest = left;
            }
            if (right < heap.length && compare(heap[right], heap[smallest]) < 0) {
              smallest = right;
            }
            if (smallest !== idx) {
              const temp = heap[idx];
              heap[idx] = heap[smallest];
              heap[smallest] = temp;
              idx = smallest;
            } else {
              break;
            }
          }
        }
        return res;
      },
      heapify: (x: any[]) => {
        const temp = [...x];
        x.length = 0;
        temp.forEach(item => heapq.heappush(x, item));
      },
      heappushpop: (heap: any[], item: any) => {
        heapq.heappush(heap, item);
        return heapq.heappop(heap);
      },
      heapreplace: (heap: any[], item: any) => {
        const res = heap[0];
        heap[0] = item;
        let idx = 0;
        const compare = (a: any, b: any) => {
          if (Array.isArray(a) && Array.isArray(b)) {
            return a[0] < b[0] ? -1 : (a[0] > b[0] ? 1 : 0);
          }
          return a < b ? -1 : (a > b ? 1 : 0);
        };
        while (true) {
          const left = 2 * idx + 1;
          const right = 2 * idx + 2;
          let smallest = idx;
          if (left < heap.length && compare(heap[left], heap[smallest]) < 0) {
            smallest = left;
          }
          if (right < heap.length && compare(heap[right], heap[smallest]) < 0) {
            smallest = right;
          }
          if (smallest !== idx) {
            const temp = heap[idx];
            heap[idx] = heap[smallest];
            heap[smallest] = temp;
            idx = smallest;
          } else {
            break;
          }
        }
        return res;
      }
    };

    const re = {
      search: (pattern: any, string: string) => {
        const rx = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
        const match = string.match(rx);
        if (!match) return null;
        return {
          group: (i = 0) => match[i],
          start: () => match.index,
          end: () => (match.index || 0) + match[0].length
        };
      },
      match: (pattern: any, string: string) => {
        const rx = typeof pattern === 'string' ? new RegExp('^' + pattern) : pattern;
        const match = string.match(rx);
        if (!match) return null;
        return {
          group: (i = 0) => match[i],
          start: () => match.index,
          end: () => (match.index || 0) + match[0].length
        };
      },
      findall: (pattern: any, string: string) => {
        const rx = typeof pattern === 'string' ? new RegExp(pattern, 'g') : pattern;
        return string.match(rx) || [];
      },
      sub: (pattern: any, repl: string, string: string) => {
        const rx = typeof pattern === 'string' ? new RegExp(pattern, 'g') : pattern;
        return string.replace(rx, repl);
      },
      split: (pattern: any, string: string) => {
        const rx = typeof pattern === 'string' ? new RegExp(pattern) : pattern;
        return string.split(rx);
      }
    };

    const json = {
      loads: (string: string) => JSON.parse(string),
      dumps: (obj: any) => JSON.stringify(obj),
    };

    const sys = {
      maxsize: Number.MAX_SAFE_INTEGER,
      version: "3.10.0",
      argv: ["solution.py"]
    };

    const time = {
      time: () => Date.now() / 1000,
      sleep: async (seconds: number) => {
        return new Promise<void>((resolve) => setTimeout(resolve, seconds * 1000));
      }
    };

    const next = (iterator: any, defaultVal?: any): any => {
      if (!iterator) {
        if (defaultVal !== undefined) return defaultVal;
        throw new Error("TypeError: object is not an iterator");
      }
      if (typeof iterator.next === 'function') {
        const res = iterator.next();
        if (res.done) {
          if (defaultVal !== undefined) return defaultVal;
          throw new Error("StopIteration");
        }
        return res.value;
      }
      if (typeof iterator[Symbol.iterator] === 'function') {
        const iter = iterator[Symbol.iterator]();
        if (typeof iter.next === 'function') {
          const res = iter.next();
          if (res.done) {
            if (defaultVal !== undefined) return defaultVal;
            throw new Error("StopIteration");
          }
          return res.value;
        }
      }
      if (defaultVal !== undefined) return defaultVal;
      throw new Error("TypeError: object is not an iterator");
    };

    const open = (filename: string, mode = 'r') => {
      let cleanName = filename.replace(/^\.\//, '').replace(/^\//, '');
      
      // Fallback: If cleanName is not directly present, try extracting the base filename 
      // to support full paths like "/Users/sreeragg/Downloads/employees.txt"
      if (!(cleanName in virtualFiles)) {
        const parts = cleanName.split(/[\/\\]/);
        const baseName = parts[parts.length - 1];
        if (baseName in virtualFiles) {
          cleanName = baseName;
        }
      }

      if (mode.startsWith('r')) {
        if (!(cleanName in virtualFiles)) {
          throw new Error(`FileNotFoundError: [Errno 2] No such file or directory: '${filename}'`);
        }
        const content = virtualFiles[cleanName];
        const lines = content.split('\n');
        return {
          read: () => content,
          readline: () => {
            let idx = 0;
            return () => {
              if (idx >= lines.length) return '';
              return lines[idx++] + '\n';
            };
          },
          readlines: () => lines.map((l, idx, arr) => l + (idx < arr.length - 1 ? '\n' : '')),
          close: () => {},
          __enter__: function() { return this; },
          __exit__: function() { this.close(); },
          _generatorInstance: null as any,
          next: function() {
            if (!this._generatorInstance) {
              this._generatorInstance = (function* () {
                for (let i = 0; i < lines.length; i++) {
                  yield lines[i] + (i < lines.length - 1 ? '\n' : '');
                }
              })();
            }
            return this._generatorInstance.next();
          },
          // Implement Symbol.iterator so 'for line in f:' works seamlessly and is stateful
          [Symbol.iterator]: function() {
            return this;
          }
        };
      } else if (mode.startsWith('w') || mode.startsWith('a')) {
        let currentContent = mode.startsWith('a') ? (virtualFiles[cleanName] || '') : '';
        return {
          write: (text: string) => {
            currentContent += text;
            virtualFiles[cleanName] = currentContent;
          },
          close: () => {},
          __enter__: function() { return this; },
          __exit__: function() { this.close(); }
        };
      }
      throw new Error(`ValueError: invalid mode: '${mode}'`);
    };

    const sandbox: Record<string, any> = Object.create(null);
    const helpers = {
      __len,
      __range,
      __print,
      __input,
      __in,
      __sum,
      __min,
      __max,
      len,
      sum,
      min,
      max,
      abs,
      round,
      str,
      int,
      float,
      list,
      dict,
      set,
      tuple,
      range,
      enumerate,
      zip,
      any,
      all,
      pyIn,
      map,
      filter,
      sorted,
      math,
      random,
      collections,
      heapq,
      re,
      json,
      sys,
      time,
      open,
      next
    };

    const proxy = new Proxy(sandbox, {
      has() { return true; },
      get(target, key) {
        if (typeof key === "symbol") return (target as any)[key];
        if (key === "Symbol.unscopables") return undefined;
        if (key in target) return target[key];
        if (key in helpers) return (helpers as any)[key];
        
        // Allow safe globals
        const safeGlobals = [
          "console", "Math", "Date", "JSON", "String", "Array", "RegExp",
          "parseInt", "parseFloat", "isNaN", "isFinite", "Object", "Set", "Map",
          "Error", "TypeError", "ReferenceError", "SyntaxError", "RangeError", "URIError", "EvalError"
        ];
        if (safeGlobals.includes(key as string)) {
          return (globalThis as any)[key];
        }
        return undefined;
      },
      set(target, key, value) {
        if (typeof key === "symbol") {
          (target as any)[key] = value;
        } else {
          target[key] = value;
        }
        return true;
      }
    });

    // 1. Validate syntax first using vm.Script to catch compilation syntax errors with line numbers
    try {
      new vm.Script(jsCode, { filename: "main.py" });
    } catch (syntaxErr: any) {
      const match = syntaxErr.stack && syntaxErr.stack.match(/main.py:(\d+)/);
      const lineNum = match ? parseInt(match[1], 10) : "unknown";
      onStderr(`Traceback (most recent call last):\n  File "main.py", line ${lineNum}\nSyntaxError: ${syntaxErr.message || syntaxErr}\n`);
      onExit(1);
      return;
    }

    // 2. Build one-liner wrapped executable code to preserve precise runtime line offsets
    const executableCode = `with(sandboxProxy){return(async()=>{\n${jsCode}\n})()}`;

    const execFn = new Function("sandboxProxy", executableCode);
    await execFn(proxy);
    onExit(0);
  } catch (err: any) {
    let lineNum: string | number = "unknown";
    if (err.stack) {
      const match = err.stack.match(/<anonymous>:(\d+):/);
      if (match) {
        const compiledLine = parseInt(match[1], 10);
        lineNum = Math.max(1, compiledLine - 3);
      }
    }
    const errType = err.name || "RuntimeError";
    onStderr(`Traceback (most recent call last):\n  File "main.py", line ${lineNum}\n${errType}: ${err.message || err}\n`);
    onExit(1);
  }
}

async function startServer() {
  const app = express();
  const PORT = process.env.PORT || 3000;

  // Create HTTP server to attach WebSockets
  const httpServer = http.createServer(app);

  // Use JSON middleware with increased payload size for files
  app.use(express.json({ limit: "50mb" }));

  // Python Code Sandbox Runner API (HTTP Fallback)
  app.post("/api/run-python", async (req, res) => {
    const { code, virtualFiles = {} } = req.body;

    if (typeof code !== "string") {
      res.status(400).json({ error: "Code must be a string." });
      return;
    }

    const pythonAvailable = await checkPythonAvailable();
    if (!pythonAvailable) {
      try {
        const jsCode = translatePythonToJS(code);
        let output = "";
        let error = "";
        
        await runJavascriptSandbox(
          jsCode,
          (stdoutData) => { output += stdoutData; },
          (stderrData) => { error += stderrData; },
          async () => { return ""; }, // stateless HTTP returns empty
          (exitCode) => {},
          virtualFiles
        );

        res.json({
          success: true,
          output,
          error,
          virtualFiles,
        });
      } catch (compilerErr: any) {
        res.json({
          success: false,
          output: "",
          error: `[Compiler Error] Failed to parse Python structure: ${compilerErr.message}`,
          virtualFiles,
        });
      }
      return;
    }

    // 1. Create temporary workspace directory
    let tempDir = "";
    try {
      tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gazetrack-"));
    } catch (err: any) {
      res.status(500).json({ error: `Failed to create virtual execution workspace: ${err.message}` });
      return;
    }

    try {
      // 2. Mount virtual files into the temp directory
      Object.entries(virtualFiles).forEach(([filename, content]) => {
        const sanitizedFilename = path.basename(filename);
        if (sanitizedFilename) {
          const filePath = path.join(tempDir, sanitizedFilename);
          fs.writeFileSync(filePath, String(content), "utf-8");
        }
      });

      // Write the user's primary code to main.py
      const mainPath = path.join(tempDir, "main.py");
      fs.writeFileSync(mainPath, code, "utf-8");

      // 3. Perform Syntax Check using Python ast.parse first
      const syntaxCheckCommand = `python3 -c "import ast; ast.parse(open('main.py', 'rb').read())"`;

      exec(syntaxCheckCommand, { cwd: tempDir, timeout: 5000 }, (syntaxErr, stdoutCheck, stderrCheck) => {
        if (syntaxErr) {
          const cleanedError = stderrCheck
            .replace(new RegExp(tempDir, "g"), "")
            .replace(new RegExp(os.tmpdir(), "g"), "");

          // Clean up temp dir
          try {
            fs.rmSync(tempDir, { recursive: true, force: true });
          } catch (e) {}

          res.json({
            success: false,
            output: "",
            error: cleanedError || syntaxErr.message,
            virtualFiles: virtualFiles,
          });
          return;
        }

        // 4. Run the Python script exactly as written with CPython
        exec("python3 main.py", { cwd: tempDir, timeout: 10000, maxBuffer: 10 * 1024 * 1024 }, (runErr, stdout, stderr) => {
          // 5. Scan the workspace directory for any created or modified files to send back
          const updatedVirtualFiles: Record<string, string> = { ...virtualFiles };
          try {
            const files = fs.readdirSync(tempDir);
            files.forEach((file) => {
              if (file === "main.py") return;
              try {
                const filePath = path.join(tempDir, file);
                const stat = fs.statSync(filePath);
                if (stat.isFile()) {
                  const content = fs.readFileSync(filePath, "utf-8");
                  updatedVirtualFiles[file] = content;
                }
              } catch (e) {}
            });
          } catch (readErr) {
            console.error("Failed to read back updated virtual files:", readErr);
          }

          // 6. Clean up temporary directory
          try {
            fs.rmSync(tempDir, { recursive: true, force: true });
          } catch (e) {}

          // 7. Process stderr and tracebacks to look clean (remove temp path references)
          let cleanedError = stderr;
          if (cleanedError) {
            cleanedError = cleanedError
              .replace(new RegExp(tempDir + "/?", "g"), "")
              .replace(new RegExp(tempDir, "g"), "");
          }

          res.json({
            success: true,
            output: stdout,
            error: cleanedError,
            virtualFiles: updatedVirtualFiles,
          });
        });
      });
    } catch (outerErr: any) {
      try {
        fs.rmSync(tempDir, { recursive: true, force: true });
      } catch (e) {}

      res.status(500).json({ error: `Internal execution engine failure: ${outerErr.message}` });
    }
  });

  // Set up WebSocket server for real-time interactive stdout/stdin streaming (supporting input())
  const wss = new WebSocketServer({ noServer: true });

  wss.on("connection", (ws) => {
    let pyProcess: any = null;
    let tempDir = "";
    let resolveInput: ((val: string) => void) | null = null;

    ws.on("message", async (message: string) => {
      try {
        const payload = JSON.parse(message);
        
        if (payload.type === "start") {
          const { code, virtualFiles = {} } = payload;

          if (typeof code !== "string") {
            ws.send(JSON.stringify({ type: "error", message: "Code must be a string." }));
            ws.close();
            return;
          }

          const pythonAvailable = await checkPythonAvailable();
          if (!pythonAvailable) {
            ws.send(JSON.stringify({ type: "stdout", data: "[Initializing Sandboxed Interpreter fallback...]\n" }));
            try {
              const jsCode = translatePythonToJS(code);
              
              runJavascriptSandbox(
                jsCode,
                (stdoutData) => {
                  ws.send(JSON.stringify({ type: "stdout", data: stdoutData }));
                },
                (stderrData) => {
                  ws.send(JSON.stringify({ type: "stderr", data: stderrData }));
                },
                () => {
                  return new Promise<string>((resolve) => {
                    resolveInput = resolve;
                  });
                },
                (exitCode) => {
                  ws.send(JSON.stringify({ type: "exit", code: exitCode, virtualFiles }));
                },
                virtualFiles
              );
            } catch (compilerErr: any) {
              ws.send(JSON.stringify({ type: "stderr", data: `[Compiler Error] Failed to parse Python structure: ${compilerErr.message}\n` }));
              ws.send(JSON.stringify({ type: "exit", code: 1, virtualFiles }));
            }
            return;
          }

          // Create temporary workspace
          try {
            tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "gazetrack-ws-"));
          } catch (err: any) {
            ws.send(JSON.stringify({ type: "error", message: `Failed to create workspace: ${err.message}` }));
            ws.close();
            return;
          }

          // Mount virtual files
          Object.entries(virtualFiles).forEach(([filename, content]) => {
            const sanitizedFilename = path.basename(filename);
            if (sanitizedFilename) {
              fs.writeFileSync(path.join(tempDir, sanitizedFilename), String(content), "utf-8");
            }
          });

          // Write main.py
          fs.writeFileSync(path.join(tempDir, "main.py"), code, "utf-8");

          // Run Python unbuffered (-u) so we get live stream output and input() prompts instantly
          pyProcess = spawn("python3", ["-u", "main.py"], { cwd: tempDir });

          pyProcess.stdout.on("data", (data: any) => {
            ws.send(JSON.stringify({ type: "stdout", data: data.toString() }));
          });

          pyProcess.stderr.on("data", (data: any) => {
            const cleaned = data.toString()
              .replace(new RegExp(tempDir + "/?", "g"), "")
              .replace(new RegExp(tempDir, "g"), "");
            ws.send(JSON.stringify({ type: "stderr", data: cleaned }));
          });

          pyProcess.on("exit", (exitCode: number) => {
            const updatedVirtualFiles: Record<string, string> = { ...virtualFiles };
            try {
              const files = fs.readdirSync(tempDir);
              files.forEach((file) => {
                if (file === "main.py") return;
                try {
                  const filePath = path.join(tempDir, file);
                  const stat = fs.statSync(filePath);
                  if (stat.isFile()) {
                    const content = fs.readFileSync(filePath, "utf-8");
                    updatedVirtualFiles[file] = content;
                  }
                } catch (e) {}
              });
            } catch (readErr) {
              console.error("Failed to read back updated files:", readErr);
            }

            // Cleanup temp workspace
            try {
              fs.rmSync(tempDir, { recursive: true, force: true });
            } catch (e) {}

            ws.send(JSON.stringify({ type: "exit", code: exitCode, virtualFiles: updatedVirtualFiles }));
          });

          pyProcess.on("error", (err: any) => {
            ws.send(JSON.stringify({ type: "error", message: err.message }));
          });

          // Safety timeout (e.g. kill after 60s to prevent infinite loop memory/CPU exhaustion)
          setTimeout(() => {
            if (pyProcess && pyProcess.exitCode === null) {
              ws.send(JSON.stringify({ type: "stderr", data: "\n[Execution Timed Out after 60 seconds - Process Terminated]\n" }));
              pyProcess.kill("SIGKILL");
            }
          }, 60000);

        } else if (payload.type === "input") {
          if (pyProcess && pyProcess.exitCode === null) {
            pyProcess.stdin.write(payload.value + "\n");
          } else if (resolveInput) {
            resolveInput(payload.value);
            resolveInput = null;
          }
        }
      } catch (err: any) {
        ws.send(JSON.stringify({ type: "error", message: `Server execution exception: ${err.message}` }));
      }
    });

    ws.on("close", () => {
      if (pyProcess && pyProcess.exitCode === null) {
        pyProcess.kill("SIGKILL");
      }
      if (tempDir) {
        try {
          fs.rmSync(tempDir, { recursive: true, force: true });
        } catch (e) {}
      }
    });
  });

  // Handle WS Upgrades
  httpServer.on("upgrade", (request, socket, head) => {
    if (request.url?.includes("run-python-ws")) {
      wss.handleUpgrade(request, socket, head, (ws) => {
        wss.emit("connection", ws, request);
      });
    } else {
      socket.destroy();
    }
  });

  // Serve static assets in production, otherwise use Vite's HMR middleware
  if (process.env.NODE_ENV !== "production") {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  // Listen on the HTTP server (which holds express and websockets)
  httpServer.listen(PORT, "0.0.0.0", () => {
    console.log(`Express and WebSocket Server running on port ${PORT}`);
  });
}

startServer();
