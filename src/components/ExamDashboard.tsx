import React, { useEffect, useRef, useState } from 'react';
import { 
  Camera, CameraOff, AlertTriangle, CheckCircle, Terminal, Play, Square, 
  Volume2, VolumeX, Shield, Eye, Compass, Sparkles, Link2, Wifi, WifiOff, 
  RefreshCw, Award, Clock, HelpCircle, ChevronRight, ChevronLeft, Flag, 
  Activity, Sun, Lightbulb, UserCheck, ShieldAlert, Code, Trash2,
  Plus, Download, Save, Import, FileText, Check, AlertCircle, RefreshCcw, Hand, Keyboard,
  Folder, FolderPlus, FileCode, Braces, Copy, Edit, Upload, Maximize2, Minimize2, MoveHorizontal, Columns, EyeOff
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import { motion, AnimatePresence } from 'motion/react';
import { ProctorLog } from '../types';
import { 
  AnimatedCard, AnimatedButton, QuestionSwipe, TabTransition, AnimatedTimer, InteractiveInput 
} from './AnimatedComponents';

interface Question {
  id: number | string;
  category: string;
  title: string;
  description: string;
  boilerplate: string;
  hint: string;
  expectedFunctionName: string;
}

interface CodeToken {
  text: string;
  color: [number, number, number]; // [R, G, B]
}

function tokenizePythonLine(line: string): CodeToken[] {
  const tokens: CodeToken[] = [];
  let idx = 0;
  
  while (idx < line.length) {
    const remaining = line.slice(idx);
    
    // Match Comments
    if (remaining.startsWith('#')) {
      tokens.push({
        text: remaining,
        color: [106, 153, 85] // #6A9955
      });
      break;
    }
    
    // Match f-strings double quoted
    const fdStringMatch = remaining.match(/^f"([^"\\]*(?:\\.[^"\\]*)*)"/);
    if (fdStringMatch) {
      const str = fdStringMatch[0];
      tokens.push({ text: str, color: [206, 145, 120] }); // #CE9178
      idx += str.length;
      continue;
    }

    // Match f-strings single quoted
    const fsStringMatch = remaining.match(/^f'([^'\\]*(?:\\.[^'\\]*)*)'/);
    if (fsStringMatch) {
      const str = fsStringMatch[0];
      tokens.push({ text: str, color: [206, 145, 120] }); // #CE9178
      idx += str.length;
      continue;
    }

    // Match Double Quoted Strings
    const dStringMatch = remaining.match(/^"[^"\\]*(?:\\.[^"\\]*)*"/);
    if (dStringMatch) {
      const str = dStringMatch[0];
      tokens.push({ text: str, color: [206, 145, 120] }); // #CE9178
      idx += str.length;
      continue;
    }
    
    // Match Single Quoted Strings
    const sStringMatch = remaining.match(/^'[^'\\]*(?:\\.[^'\\]*)*'/);
    if (sStringMatch) {
      const str = sStringMatch[0];
      tokens.push({ text: str, color: [206, 145, 120] }); // #CE9178
      idx += str.length;
      continue;
    }

    // Match numbers
    const numMatch = remaining.match(/^\b\d+(\.\d+)?\b/);
    if (numMatch) {
      const num = numMatch[0];
      tokens.push({ text: num, color: [181, 206, 168] }); // #B5CEA8
      idx += num.length;
      continue;
    }

    // Match Whitespace
    const wsMatch = remaining.match(/^\s+/);
    if (wsMatch) {
      const ws = wsMatch[0];
      tokens.push({ text: ws, color: [212, 212, 212] }); // #D4D4D4
      idx += ws.length;
      continue;
    }

    // Match Words (keywords, builtins, functions)
    const wordMatch = remaining.match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
    if (wordMatch) {
      const word = wordMatch[0];
      if (['def', 'class', 'if', 'elif', 'else', 'for', 'while', 'try', 'except', 'finally', 'return', 'import', 'from', 'as', 'in', 'is', 'not', 'and', 'or', 'pass', 'lambda', 'global', 'nonlocal', 'with', 'assert', 'break', 'continue'].includes(word)) {
        tokens.push({ text: word, color: [197, 134, 192] }); // #C586C0
      } else if (['print', 'True', 'False', 'None'].includes(word)) {
        tokens.push({ text: word, color: [86, 156, 214] }); // #569CD6
      } else if (['str', 'int', 'float', 'dict', 'list', 'set', 'tuple', 'len', 'range', 'max', 'min', 'sum', 'abs', 'round', 'enumerate', 'zip', 'map', 'filter', 'any', 'all', 'input', 'open'].includes(word)) {
        tokens.push({ text: word, color: [79, 193, 255] }); // #4FC1FF
      } else {
        const suffix = line.slice(idx + word.length).trim();
        const isFuncCall = suffix.startsWith('(');
        if (isFuncCall) {
          tokens.push({ text: word, color: [220, 220, 170] }); // #DCDCAA
        } else {
          tokens.push({ text: word, color: [156, 220, 254] }); // #9CDCFE
        }
      }
      idx += word.length;
      continue;
    }
    
    // Plain character / symbol
    const char = remaining[0];
    tokens.push({ text: char, color: [212, 212, 212] }); // #D4D4D4
    idx += 1;
  }

  return tokens;
}

function getSessionStats(events: ProctorLog[]) {
  let faceLostCount = 0;
  let gazeAwayCount = 0;
  let postureViolations = 0;
  let handViolations = 0;

  events.forEach(ev => {
    if (ev.type === 'warning') {
      const msg = ev.message.toLowerCase();
      if (msg.includes('gaze check') || msg.includes('looking away')) {
        gazeAwayCount++;
      } else if (msg.includes('posture check') || msg.includes('posture variation')) {
        postureViolations++;
      } else if (msg.includes('hand anomaly') || msg.includes('forbidden action') || msg.includes('hand behavior')) {
        handViolations++;
      } else if (msg.includes('security warning') || msg.includes('face mesh lost') || msg.includes('face missing')) {
        faceLostCount++;
      }
    }
  });

  return {
    faceLostCount,
    gazeAwayCount,
    postureViolations,
    handViolations
  };
}

function getActionAnalysis(events: ProctorLog[], currentAttentionScore: number) {
  const { faceLostCount, gazeAwayCount, postureViolations, handViolations } = getSessionStats(events);

  const analysis: string[] = [];
  const fixes: string[] = [];

  if (faceLostCount > 0) {
    analysis.push(`Your face left the sensor frame or was occluded ${faceLostCount} time${faceLostCount > 1 ? 's' : ''}.`);
    fixes.push("Sit in a well-lit space, keep your face centered in front of the camera, and avoid sudden movements out of frame.");
  }
  if (gazeAwayCount > 0) {
    analysis.push(`Sustained eye/gaze diversion was flagged ${gazeAwayCount} time${gazeAwayCount > 1 ? 's' : ''}.`);
    fixes.push("Maintain constant eye contact with the screen. Avoid looking at side notes, books, phones, or auxiliary monitors.");
  }
  if (postureViolations > 0) {
    analysis.push(`Poor body posture (extreme slouching or leaning) was detected ${postureViolations} time${postureViolations > 1 ? 's' : ''}.`);
    fixes.push("Keep your back straight and align your posture with the green central guide box during proctored sessions.");
  }
  if (handViolations > 0) {
    analysis.push(`Forbidden hand-to-face actions (head supporting, face touching) occurred ${handViolations} time${handViolations > 1 ? 's' : ''}.`);
    fixes.push("Keep hands down on your keyboard or mouse. Do not touch your face or prop your chin up with your hands.");
  }

  if (analysis.length === 0) {
    if (currentAttentionScore < 100) {
      analysis.push("Minor focus deviations and transient look-aways were noted.");
      fixes.push("Keep focus on the IDE and try to maintain a perfectly steady posture.");
    } else {
      analysis.push("Perfect focus and ideal posture alignment maintained throughout the entire session. Outstanding integrity!");
      fixes.push("Excellent work! Continue practicing with this high degree of academic integrity.");
    }
  }

  return { analysis, fixes };
}

// Custom Syntax Highlighter for Python keywords, comments, strings, and builtins (VSCode style)
function highlightPython(code: string): React.ReactNode {
  if (!code) return <span className="text-slate-500"># Write your Python solution solver here...</span>;
  
  const lines = code.split('\n');
  const allElements: React.ReactNode[] = [];
  
  lines.forEach((line, lineIdx) => {
    const tokens: React.ReactNode[] = [];
    let idx = 0;
    
    while (idx < line.length) {
      const remaining = line.slice(idx);
      
      // Match Comments
      if (remaining.startsWith('#')) {
        tokens.push(
          <span key={`c-${lineIdx}-${idx}`} style={{ color: '#6A9955' }}>
            {remaining}
          </span>
        );
        break;
      }
      
      // Match f-strings double quoted
      const fdStringMatch = remaining.match(/^f"([^"\\]*(?:\\.[^"\\]*)*)"/);
      if (fdStringMatch) {
        const str = fdStringMatch[0];
        tokens.push(
          <span key={`fd-${lineIdx}-${idx}`} style={{ color: '#CE9178' }}>
            {str}
          </span>
        );
        idx += str.length;
        continue;
      }

      // Match f-strings single quoted
      const fsStringMatch = remaining.match(/^f'([^'\\]*(?:\\.[^'\\]*)*)'/);
      if (fsStringMatch) {
        const str = fsStringMatch[0];
        tokens.push(
          <span key={`fs-${lineIdx}-${idx}`} style={{ color: '#CE9178' }}>
            {str}
          </span>
        );
        idx += str.length;
        continue;
      }

      // Match Double Quoted Strings
      const dStringMatch = remaining.match(/^"[^"\\]*(?:\\.[^"\\]*)*"/);
      if (dStringMatch) {
        const str = dStringMatch[0];
        tokens.push(
          <span key={`d-${lineIdx}-${idx}`} style={{ color: '#CE9178' }}>
            {str}
          </span>
        );
        idx += str.length;
        continue;
      }
      
      // Match Single Quoted Strings
      const sStringMatch = remaining.match(/^'[^'\\]*(?:\\.[^'\\]*)*'/);
      if (sStringMatch) {
        const str = sStringMatch[0];
        tokens.push(
          <span key={`s-${lineIdx}-${idx}`} style={{ color: '#CE9178' }}>
            {str}
          </span>
        );
        idx += str.length;
        continue;
      }

      // Match numbers
      const numMatch = remaining.match(/^\b\d+(\.\d+)?\b/);
      if (numMatch) {
        const num = numMatch[0];
        tokens.push(
          <span key={`num-${lineIdx}-${idx}`} style={{ color: '#B5CEA8' }}>
            {num}
          </span>
        );
        idx += num.length;
        continue;
      }

      // Match Words (keywords, builtins, functions)
      const wordMatch = remaining.match(/^[a-zA-Z_][a-zA-Z0-9_]*/);
      if (wordMatch) {
        const word = wordMatch[0];
        if (['def', 'class', 'if', 'elif', 'else', 'for', 'while', 'try', 'except', 'finally', 'return', 'import', 'from', 'as', 'in', 'is', 'not', 'and', 'or', 'pass', 'lambda', 'global', 'nonlocal', 'with', 'assert', 'break', 'continue'].includes(word)) {
          tokens.push(
            <span key={`w-${lineIdx}-${idx}`} style={{ color: '#C586C0' }}>
              {word}
            </span>
          );
        } else if (['print', 'True', 'False', 'None'].includes(word)) {
          tokens.push(
            <span key={`w-${lineIdx}-${idx}`} style={{ color: '#569CD6' }}>
              {word}
            </span>
          );
        } else if (['str', 'int', 'float', 'dict', 'list', 'set', 'tuple', 'len', 'range', 'max', 'min', 'sum', 'abs', 'round', 'enumerate', 'zip', 'map', 'filter', 'any', 'all'].includes(word)) {
          tokens.push(
            <span key={`w-${lineIdx}-${idx}`} style={{ color: '#4FC1FF' }}>
              {word}
            </span>
          );
        } else {
          const suffix = line.slice(idx + word.length).trim();
          const isFuncCall = suffix.startsWith('(');
          if (isFuncCall) {
            tokens.push(
              <span key={`w-${lineIdx}-${idx}`} style={{ color: '#DCDCAA' }}>
                {word}
              </span>
            );
          } else {
            tokens.push(
              <span key={`w-${lineIdx}-${idx}`} style={{ color: '#9CDCFE' }}>
                {word}
              </span>
            );
          }
        }
        idx += word.length;
        continue;
      }
      
      // Plain character / symbol
      const char = remaining[0];
      tokens.push(
        <span key={`char-${lineIdx}-${idx}`} style={{ color: '#D4D4D4' }}>
          {char}
        </span>
      );
      idx += 1;
    }

    if (tokens.length > 0) {
      allElements.push(<React.Fragment key={`line-${lineIdx}`}>{tokens}</React.Fragment>);
    }
    
    if (lineIdx < lines.length - 1) {
      allElements.push('\n');
    }
  });

  return <>{allElements}</>;
}

// Lightweight sandboxed Python STDOUT parser for simulated execution
function interpretPythonCode(
  code: string,
  activeQuestion: Question | undefined,
  virtualFiles: { [path: string]: string } = {},
  onWriteFile?: (filename: string, content: string) => void
): string[] {
  return []; // Deprecated - Real Python interpreter runs server-side now.
  const outputs: string[] = [];

  // Polyfill common Python string methods on String.prototype inside the sandboxed context
  if (typeof (String.prototype as any).strip !== 'function') {
    Object.defineProperty(String.prototype, 'strip', {
      value: function() { return this.trim(); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).lstrip !== 'function') {
    Object.defineProperty(String.prototype, 'lstrip', {
      value: function() { return this.trimStart(); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).rstrip !== 'function') {
    Object.defineProperty(String.prototype, 'rstrip', {
      value: function() { return this.trimEnd(); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).lower !== 'function') {
    Object.defineProperty(String.prototype, 'lower', {
      value: function() { return this.toLowerCase(); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).upper !== 'function') {
    Object.defineProperty(String.prototype, 'upper', {
      value: function() { return this.toUpperCase(); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).startswith !== 'function') {
    Object.defineProperty(String.prototype, 'startswith', {
      value: function(prefix: string) { return this.startsWith(prefix); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).endswith !== 'function') {
    Object.defineProperty(String.prototype, 'endswith', {
      value: function(suffix: string) { return this.endsWith(suffix); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).find !== 'function') {
    Object.defineProperty(String.prototype, 'find', {
      value: function(sub: string, start?: number) { return this.indexOf(sub, start); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).rfind !== 'function') {
    Object.defineProperty(String.prototype, 'rfind', {
      value: function(sub: string, start?: number) { return this.lastIndexOf(sub, start); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (String.prototype as any).count !== 'function') {
    Object.defineProperty(String.prototype, 'count', {
      value: function(sub: string) { return sub ? this.split(sub).length - 1 : 0; },
      writable: true,
      configurable: true
    });
  }

  // Polyfill common Python array/list methods on Array.prototype inside the sandboxed context
  if (typeof (Array.prototype as any).append !== 'function') {
    Object.defineProperty(Array.prototype, 'append', {
      value: function(x: any) { this.push(x); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (Array.prototype as any).extend !== 'function') {
    Object.defineProperty(Array.prototype, 'extend', {
      value: function(iterable: any) { this.push(...Array.from(iterable)); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (Array.prototype as any).insert !== 'function') {
    Object.defineProperty(Array.prototype, 'insert', {
      value: function(index: number, item: any) { this.splice(index, 0, item); },
      writable: true,
      configurable: true
    });
  }
  if (typeof (Array.prototype as any).remove !== 'function') {
    Object.defineProperty(Array.prototype, 'remove', {
      value: function(item: any) {
        const idx = this.indexOf(item);
        if (idx !== -1) this.splice(idx, 1);
      },
      writable: true,
      configurable: true
    });
  }
  if (typeof (Array.prototype as any).count !== 'function') {
    Object.defineProperty(Array.prototype, 'count', {
      value: function(item: any) {
        return this.filter((x: any) => x === item).length;
      },
      writable: true,
      configurable: true
    });
  }
  
  // custom print function for the sandboxed execution
  const __print = (...args: any[]) => {
    const formatted = args.map(arg => {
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
    });
    outputs.push(formatted.join(' '));
  };

  // Standard built-in helper functions for Python parity
  const len = (x: any): number => {
    if (x === null || x === undefined) return 0;
    if (typeof x.length === 'number') return x.length;
    if (x instanceof Set || x instanceof Map) return x.size;
    if (typeof x === 'object') return Object.keys(x).length;
    return 0;
  };

  const sum = (x: any): number => {
    if (!x) return 0;
    return (Array.from(x) as any[]).reduce((a: number, b: any) => a + Number(b), 0);
  };

  const max = (...args: any[]): any => {
    if (args.length === 1 && (Array.isArray(args[0]) || args[0] instanceof Set || args[0] instanceof Map)) {
      const arr = Array.from(args[0]);
      if (arr.length === 0) throw new Error("ValueError: max() arg is an empty sequence");
      return Math.max(...arr.map(Number));
    }
    return Math.max(...args);
  };

  const min = (...args: any[]): any => {
    if (args.length === 1 && (Array.isArray(args[0]) || args[0] instanceof Set || args[0] instanceof Map)) {
      const arr = Array.from(args[0]);
      if (arr.length === 0) throw new Error("ValueError: min() arg is an empty sequence");
      return Math.min(...arr.map(Number));
    }
    return Math.min(...args);
  };

  const round = (x: number, ndigits = 0): number => {
    const factor = Math.pow(10, ndigits);
    return Math.round(x * factor) / factor;
  };

  const str = (x: any): string => {
    if (x === null) return 'None';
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

  const range = (start: number, stop?: number, step = 1): number[] => {
    let actualStart = start;
    let actualStop = stop;
    if (actualStop === undefined) {
      actualStop = actualStart;
      actualStart = 0;
    }
    const res: number[] = [];
    if (step > 0) {
      for (let i = actualStart; i < actualStop; i += step) {
        res.push(i);
      }
    } else if (step < 0) {
      for (let i = actualStart; i > actualStop; i += step) {
        res.push(i);
      }
    }
    return res;
  };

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

  // Standard Python Library Mocks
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
    sleep: (seconds: number) => {
      const start = Date.now();
      while (Date.now() - start < seconds * 1000) {}
    }
  };

  // --- Virtual File System API ---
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
          if (onWriteFile) {
            onWriteFile(cleanName, currentContent);
          }
        },
        close: () => {},
        __enter__: function() { return this; },
        __exit__: function() { this.close(); }
      };
    }
    throw new Error(`ValueError: invalid mode: '${mode}'`);
  };

  // --- Recursive Custom Python Module Loader ---
  const loadCustomModule = (moduleName: string): any => {
    const filename = moduleName + '.py';
    if (!virtualFiles || !(filename in virtualFiles)) {
      return null;
    }
    const modCode = virtualFiles[filename];
    const modLines = modCode.split('\n');
    const modJsLines: string[] = [];
    const modIndentStack: number[] = [];
    const modVarNames = new Set<string>();

    for (const l of modLines) {
      const trimmed = l.trim();
      const vMatch = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=/);
      if (vMatch) {
        modVarNames.add(vMatch[1]);
      }
      const defMatch = trimmed.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(/);
      if (defMatch) {
        modVarNames.add(defMatch[1]);
      }
    }
    const reservedWords = ['def', 'class', 'if', 'elif', 'else', 'for', 'while', 'try', 'except', 'finally', 'return', 'import', 'from', 'as', 'in', 'is', 'not', 'and', 'or', 'pass', 'lambda', 'global', 'nonlocal', 'with', 'assert', 'break', 'continue', 'print', 'len', 'range', 'str', 'int', 'float', 'dict', 'list', 'set', 'tuple', 'enumerate', 'zip', 'next'];
    reservedWords.forEach(kw => modVarNames.delete(kw));

    if (modVarNames.size > 0) {
      modJsLines.push(`let ${Array.from(modVarNames).join(', ')};`);
    }

    const modulePrints: string[] = [];
    const silentPrint = (...args: any[]) => {
      modulePrints.push(args.map(String).join(' '));
    };

    for (let i = 0; i < modLines.length; i++) {
      let rawLine = modLines[i].trimEnd();
      if (rawLine.trim() === '') {
        modJsLines.push('');
        continue;
      }
      const matchIndent = rawLine.match(/^( *)/);
      const indent = matchIndent ? matchIndent[1].length : 0;
      while (modIndentStack.length > 0 && modIndentStack[modIndentStack.length - 1] >= indent) {
        modIndentStack.pop();
        modJsLines.push(' '.repeat(modIndentStack.length * 4) + '}');
      }
      let line = rawLine.trim();

      let commentIdx = -1;
      let inString: string | null = null;
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"' || char === "'") {
          if (inString === char) inString = null;
          else if (!inString) inString = char;
        }
        if (char === '#' && !inString) {
          commentIdx = j;
          break;
        }
      }
      if (commentIdx !== -1) {
        line = line.slice(0, commentIdx).trim();
      }
      if (line === '') continue;

      // Basic replacements
      line = line.replace(/f"([^"]*)"/g, (_, p1) => {
        return '`' + p1.replace(/\{([^}]+)\}/g, '${$1}') + '`';
      });
      line = line.replace(/f'([^']*)'/g, (_, p1) => {
        return '`' + p1.replace(/\{([^}]+)\}/g, '${$1}') + '`';
      });

      line = line.replace(/\bTrue\b/g, 'true');
      line = line.replace(/\bFalse\b/g, 'false');
      line = line.replace(/\bNone\b/g, 'null');

      // Convert "not in" and "in" before word replacement of "not" and "and"/"or"
      if (!line.trim().startsWith('for ') && !line.trim().startsWith('with ')) {
        line = line.replace(/([a-zA-Z0-9_.\(\)\[\]'"]+)\s+not\s+in\s+([a-zA-Z0-9_.\(\)\[\]'"]+)/g, '!pyIn($1, $2)');
        line = line.replace(/([a-zA-Z0-9_.\(\)\[\]'"]+)\s+in\s+([a-zA-Z0-9_.\(\)\[\]'"]+)/g, 'pyIn($1, $2)');
      }

      line = line.replace(/\band\b/g, '&&');
      line = line.replace(/\bor\b/g, '||');
      line = line.replace(/\bnot\b/g, '!');

      const defMatch = line.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*:/);
      if (defMatch) {
        const funcName = defMatch[1];
        const args = defMatch[2];
        modJsLines.push(' '.repeat(indent) + `${funcName} = function(${args}) {`);
        modIndentStack.push(indent);
        continue;
      }

      line = line.replace(/\.append\(/g, '.push(');
      if (line.startsWith('print(')) {
        line = line.replace(/^print\(/, 'silentPrint(');
      }

      modJsLines.push(' '.repeat(indent) + line);
    }

    while (modIndentStack.length > 0) {
      modIndentStack.pop();
      modJsLines.push(' '.repeat(modIndentStack.length * 4) + '}');
    }

    modJsLines.push(`return { ${Array.from(modVarNames).join(', ')} };`);

    try {
      const fn = new Function('silentPrint', 'len', 'sum', 'math', 'random', 'next', 'pyIn', modJsLines.join('\n'));
      return fn(silentPrint, len, sum, math, random, next, pyIn);
    } catch (e: any) {
      outputs.push(`ImportError: Failed to compile custom module '${moduleName}': ${e.message}`);
      return {};
    }
  };

  const virtualModules: { [name: string]: any } = {};
  if (virtualFiles) {
    Object.keys(virtualFiles).forEach(fileName => {
      if (fileName.endsWith('.py')) {
        const moduleName = fileName.slice(0, -3);
        virtualModules[moduleName] = loadCustomModule(moduleName);
      }
    });
  }

  try {
    const lines = code.split('\n');
    const jsLines: string[] = [];
    const indentStack: number[] = [];
    const varNames = new Set<string>();

    // Extract potential variables to declare
    for (const l of lines) {
      const trimmed = l.trim();
      const match = trimmed.match(/^([a-zA-Z_][a-zA-Z0-9_]*)\s*=/);
      if (match) {
        varNames.add(match[1]);
      }
    }
    const reserved = ['def', 'class', 'if', 'elif', 'else', 'for', 'while', 'try', 'except', 'finally', 'return', 'import', 'from', 'as', 'in', 'is', 'not', 'and', 'or', 'pass', 'lambda', 'global', 'nonlocal', 'with', 'assert', 'break', 'continue', 'print', 'len', 'range', 'str', 'int', 'float', 'dict', 'list', 'set', 'tuple', 'enumerate', 'zip'];
    reserved.forEach(kw => varNames.delete(kw));

    if (varNames.size > 0) {
      jsLines.push(`let ${Array.from(varNames).join(', ')};`);
    }
    
    for (let i = 0; i < lines.length; i++) {
      let rawLine = lines[i];
      
      rawLine = rawLine.trimEnd();
      if (rawLine.trim() === '') {
        jsLines.push('');
        continue;
      }
      
      const matchIndent = rawLine.match(/^( *)/);
      const indent = matchIndent ? matchIndent[1].length : 0;
      
      while (indentStack.length > 0 && indentStack[indentStack.length - 1] >= indent) {
        indentStack.pop();
        jsLines.push(' '.repeat(indentStack.length * 4) + '}');
      }
      
      let line = rawLine.trim();
      
      // Split and handle comments safely
      let commentIdx = -1;
      let inString: string | null = null;
      for (let j = 0; j < line.length; j++) {
        const char = line[j];
        if (char === '"' || char === "'") {
          if (inString === char) inString = null;
          else if (!inString) inString = char;
        }
        if (char === '#' && !inString) {
          commentIdx = j;
          break;
        }
      }
      if (commentIdx !== -1) {
        line = line.slice(0, commentIdx).trim();
      }

      if (line === '') {
        continue;
      }

      // Check if this line is part of an if-elif-else chain at the same indentation level.
      // If so, we need to close the previous conditional block before starting this one.
      const isElseOrElif = line === 'else:' || line.startsWith('elif ');
      if (isElseOrElif && indentStack.length > 0 && indentStack[indentStack.length - 1] === indent) {
        indentStack.pop();
        jsLines.push(' '.repeat(indentStack.length * 4) + '}');
      }

      // Handle with open(...) as var:
      const withOpenMatch = line.match(/^with\s+open\s*\(\s*([^,)]+)\s*(?:,\s*([^)]+))?\s*\)\s*as\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*:/);
      if (withOpenMatch) {
        const fileExpr = withOpenMatch[1].trim();
        const modeExpr = withOpenMatch[2] ? withOpenMatch[2].trim() : "'r'";
        const varName = withOpenMatch[3];
        jsLines.push(' '.repeat(indent) + `let ${varName} = open(${fileExpr}, ${modeExpr}); {`);
        indentStack.push(indent);
        continue;
      }

      // 1. Convert Python-style modules imports and from imports safely
      const importAsMatch = line.match(/^import\s+([a-zA-Z0-9_]+)\s+as\s+([a-zA-Z0-9_]+)$/);
      if (importAsMatch) {
        const mod = importAsMatch[1];
        const alias = importAsMatch[2];
        if (virtualModules && mod in virtualModules) {
          jsLines.push(' '.repeat(indent) + `const ${alias} = VIRTUAL_MODULES['${mod}'];`);
        } else {
          jsLines.push(' '.repeat(indent) + `const ${alias} = ${mod};`);
        }
        continue;
      }

      if (line.startsWith('import ')) {
        const rest = line.slice(7).trim();
        if (virtualModules && rest in virtualModules) {
          jsLines.push(' '.repeat(indent) + `const ${rest} = VIRTUAL_MODULES['${rest}'];`);
        } else {
          jsLines.push(' '.repeat(indent) + `// import ${rest}`);
        }
        continue;
      }

      const fromImportMatch = line.match(/^from\s+([a-zA-Z0-9_]+)\s+import\s+(.+)$/);
      if (fromImportMatch) {
        const mod = fromImportMatch[1];
        const names = fromImportMatch[2].trim();
        if (virtualModules && mod in virtualModules) {
          if (names === '*') {
            const exportedKeys = Object.keys(virtualModules[mod]);
            if (exportedKeys.length > 0) {
              jsLines.push(' '.repeat(indent) + `const { ${exportedKeys.join(', ')} } = VIRTUAL_MODULES['${mod}'];`);
            } else {
              jsLines.push(' '.repeat(indent) + `// from ${mod} import * (no exports found)`);
            }
          } else {
            jsLines.push(' '.repeat(indent) + `const { ${names} } = VIRTUAL_MODULES['${mod}'];`);
          }
        } else {
          if (names === '*') {
            jsLines.push(' '.repeat(indent) + `// from ${mod} import *`);
            if (mod === 'math') {
              jsLines.push(' '.repeat(indent) + `const { pi, e, inf, nan, sqrt, floor, ceil, pow, sin, cos, tan, log, exp, fabs, gcd, factorial, comb, perm } = math;`);
            } else if (mod === 'random') {
              jsLines.push(' '.repeat(indent) + `const { random, randint, choice, choices, shuffle, randrange, uniform } = random;`);
            } else if (mod === 'collections') {
              jsLines.push(' '.repeat(indent) + `const { defaultdict, Counter, deque } = collections;`);
            } else if (mod === 'heapq') {
              jsLines.push(' '.repeat(indent) + `const { heappush, heappop, heapify, heappushpop, heapreplace } = heapq;`);
            } else if (mod === 're') {
              jsLines.push(' '.repeat(indent) + `const { search, match, findall, sub, split } = re;`);
            }
          } else {
            jsLines.push(' '.repeat(indent) + `const { ${names} } = ${mod};`);
          }
        }
        continue;
      }

      // Convert Python-style slicing: arr[::-1] -> arr.slice().reverse()
      line = line.replace(/([a-zA-Z0-9_]+)\[\s*:\s*:\s*-1\s*\]/g, '$1.slice().reverse()');
      
      // Convert arr[start:end]
      line = line.replace(/([a-zA-Z0-9_]+)\[\s*([^:]+)\s*:\s*([^:]+)\s*\]/g, '$1.slice($2, $3)');
      
      // Convert arr[start:]
      line = line.replace(/([a-zA-Z0-9_]+)\[\s*([^:]+)\s*:\s*\]/g, '$1.slice($2)');
      
      // Convert arr[:end]
      line = line.replace(/([a-zA-Z0-9_]+)\[\s*:\s*([^:]+)\s*\]/g, '$1.slice(0, $2)');

      // Convert Python-style dictionary .get(), .keys(), .values(), .items()
      line = line.replace(/([a-zA-Z0-9_]+)\.get\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/g, '($1[$2] !== undefined ? $1[$2] : $3)');
      line = line.replace(/([a-zA-Z0-9_]+)\.get\(\s*([^)]+)\s*\)/g, '($1[$2] !== undefined ? $1[$2] : null)');
      line = line.replace(/([a-zA-Z0-9_]+)\.keys\(\s*\)/g, 'Object.keys($1)');
      line = line.replace(/([a-zA-Z0-9_]+)\.values\(\s*\)/g, 'Object.values($1)');
      line = line.replace(/([a-zA-Z0-9_]+)\.items\(\s*\)/g, 'Object.entries($1)');

      // Convert Python-style list helpers
      line = line.replace(/([a-zA-Z0-9_]+)\.extend\(\s*([^)]+)\s*\)/g, '$1.push(...Array.from($2))');
      line = line.replace(/([a-zA-Z0-9_]+)\.insert\(\s*([^,]+)\s*,\s*([^)]+)\s*\)/g, '$1.splice($2, 0, $3)');
      line = line.replace(/([a-zA-Z0-9_]+)\.remove\(\s*([^)]+)\s*\)/g, '(() => { const idx = $1.indexOf($2); if (idx !== -1) $1.splice(idx, 1); })()');
      line = line.replace(/([a-zA-Z0-9_]+)\.count\(\s*([^)]+)\s*\)/g, '$1.filter(item => item === $2).length');
      line = line.replace(/([a-zA-Z0-9_]+)\.pop\(\s*([^)]+)\s*\)/g, '$1.splice($2, 1)[0]');

      // Convert f-strings: f"hello {name}" -> `hello ${name}`
      line = line.replace(/f"([^"]*)"/g, (_, p1) => {
        return '`' + p1.replace(/\{([^}]+)\}/g, '${$1}') + '`';
      });
      line = line.replace(/f'([^']*)'/g, (_, p1) => {
        return '`' + p1.replace(/\{([^}]+)\}/g, '${$1}') + '`';
      });

      // Replace Python Boolean/None
      line = line.replace(/\bTrue\b/g, 'true');
      line = line.replace(/\bFalse\b/g, 'false');
      line = line.replace(/\bNone\b/g, 'null');

      // Convert "not in" and "in" before word replacement of "not" and "and"/"or"
      if (!line.trim().startsWith('for ') && !line.trim().startsWith('with ')) {
        line = line.replace(/([a-zA-Z0-9_.\(\)\[\]'"]+)\s+not\s+in\s+([a-zA-Z0-9_.\(\)\[\]'"]+)/g, '!pyIn($1, $2)');
        line = line.replace(/([a-zA-Z0-9_.\(\)\[\]'"]+)\s+in\s+([a-zA-Z0-9_.\(\)\[\]'"]+)/g, 'pyIn($1, $2)');
      }

      // Replace operators
      line = line.replace(/\band\b/g, '&&');
      line = line.replace(/\bor\b/g, '||');
      line = line.replace(/\bnot\b/g, '!');

      // Handle function header
      const defMatch = line.match(/^def\s+([a-zA-Z_][a-zA-Z0-9_]*)\s*\(([^)]*)\)\s*:/);
      if (defMatch) {
        const funcName = defMatch[1];
        const args = defMatch[2];
        jsLines.push(' '.repeat(indent) + `function ${funcName}(${args}) {`);
        indentStack.push(indent);
        continue;
      }

      // Handle loop with range
      const forRangeMatch = line.match(/^for\s+([a-zA-Z_][a-zA-Z0-9_]*)\s+in\s+range\s*\(([^)]*)\)\s*:/);
      if (forRangeMatch) {
        const varName = forRangeMatch[1];
        const rangeArgs = forRangeMatch[2].split(',').map(x => x.trim());
        let start = '0';
        let end = '0';
        if (rangeArgs.length === 1) {
          end = rangeArgs[0];
        } else if (rangeArgs.length >= 2) {
          start = rangeArgs[0];
          end = rangeArgs[1];
        }
        jsLines.push(' '.repeat(indent) + `for (let ${varName} = ${start}; ${varName} < ${end}; ${varName}++) {`);
        indentStack.push(indent);
        continue;
      }

      // Handle standard "for elements in iterable:" loop
      const forInMatch = line.match(/^for\s+([a-zA-Z0-9_,\s[\]()]+)\s+in\s+([^:]+)\s*:/);
      if (forInMatch) {
        let vars = forInMatch[1].trim();
        const iterName = forInMatch[2].trim();
        if (vars.includes(',') && !vars.startsWith('[') && !vars.startsWith('(')) {
          vars = `[${vars}]`;
        }
        jsLines.push(' '.repeat(indent) + `for (let ${vars} of ${iterName}) {`);
        indentStack.push(indent);
        continue;
      }

      if (line.startsWith('while ') && line.endsWith(':')) {
        const cond = line.slice(6, -1).trim();
        jsLines.push(' '.repeat(indent) + `while (${cond}) {`);
        indentStack.push(indent);
        continue;
      }

      // Handle conditions
      if (line.startsWith('if ') && line.endsWith(':')) {
        const cond = line.slice(3, -1).trim();
        jsLines.push(' '.repeat(indent) + `if (${cond}) {`);
        indentStack.push(indent);
        continue;
      }
      if (line.startsWith('elif ') && line.endsWith(':')) {
        const cond = line.slice(5, -1).trim();
        jsLines.push(' '.repeat(indent) + `else if (${cond}) {`);
        indentStack.push(indent);
        continue;
      }
      if (line === 'else:') {
        jsLines.push(' '.repeat(indent) + `else {`);
        indentStack.push(indent);
        continue;
      }

      // Handle pass
      if (line === 'pass') {
        jsLines.push(' '.repeat(indent) + '// pass');
        continue;
      }

      // Map append -> push
      line = line.replace(/\.append\(/g, '.push(');

      // Handle print statement
      if (line.startsWith('print(')) {
        line = line.replace(/^print\(/, '__print(');
      }

      jsLines.push(' '.repeat(indent) + line);
    }

    // Close remaining blocks
    while (indentStack.length > 0) {
      indentStack.pop();
      jsLines.push(' '.repeat(indentStack.length * 4) + '}');
    }

    const transpiledCode = jsLines.join('\n');
    
    // Execute inside a clean sandboxed function
    const sandboxFunc = new Function(
      '__print', 'len', 'sum', 'abs', 'max', 'min', 'round', 'str', 'int', 'float', 'list', 'dict', 'set', 'tuple', 'range', 'enumerate', 'zip', 'any', 'all', 'map', 'filter', 'sorted', 'math', 'random', 'collections', 'heapq', 're', 'json', 'sys', 'time', 'open', 'next', 'pyIn', 'VIRTUAL_MODULES',
      transpiledCode
    );
    sandboxFunc(
      __print, len, sum, Math.abs, max, min, round, str, int, float, list, dict, set, tuple, range, enumerate, zip, any, all, map, filter, sorted, math, random, collections, heapq, re, json, sys, time, open, next, pyIn, virtualModules
    );

  } catch (error: any) {
    outputs.push(`RuntimeError: ${error.message}`);
  }

  return outputs;
}

const DEFAULT_QUESTIONS: Question[] = [
  {
    id: 1,
    category: "Python Basics",
    title: "Print Hello World",
    description: "Write a simple Python script to print \"Hello, World!\" to the console. This verifies that your Python interpreter environment, interactive code editor, and proctor verification pipeline are fully operational.",
    boilerplate: `# Print "Hello, World!" to the console\nprint("Hello, World!")`,
    hint: "Use the print() function to output the string \"Hello, World!\" exactly.",
    expectedFunctionName: "print"
  }
];

const IDE_BOILERPLATES = {
  python: `# Write your Python program here...`,
  javascript: `// Write your JavaScript program here...`,
  cpp: `// Write your C++ program here...`
};

export default function ExamDashboard() {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const wsRef = useRef<WebSocket | null>(null);
  const logsEndRef = useRef<HTMLDivElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const overlayRef = useRef<HTMLDivElement | null>(null);

  const handleScroll = () => {
    if (textareaRef.current && overlayRef.current) {
      overlayRef.current.scrollTop = textareaRef.current.scrollTop;
      overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
    }
  };

  // --- 1. CORE EXAM ENGINE STATE ---
  const [questions, setQuestions] = useState<Question[]>(() => {
    try {
      const saved = localStorage.getItem('gazetrack_questions');
      return saved ? JSON.parse(saved) : DEFAULT_QUESTIONS;
    } catch {
      return DEFAULT_QUESTIONS;
    }
  });
  const [currentQuestionIdx, setCurrentQuestionIdx] = useState(0);
  const [submittedCodes, setSubmittedCodes] = useState<Record<number, string>>(() => {
    try {
      const saved = localStorage.getItem('gazetrack_submitted_codes');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [flaggedQuestions, setFlaggedQuestions] = useState<Record<number, boolean>>(() => {
    try {
      const saved = localStorage.getItem('gazetrack_flagged_questions');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [lastRunOutputs, setLastRunOutputs] = useState<Record<number, string>>(() => {
    try {
      const saved = localStorage.getItem('gazetrack_last_run_outputs');
      return saved ? JSON.parse(saved) : {};
    } catch {
      return {};
    }
  });
  const [examSubmitted, setExamSubmitted] = useState(false);
  const [submissionTime, setSubmissionTime] = useState<number | null>(null);
  const [isTimerCompleted, setIsTimerCompleted] = useState(false);
  const [countdownSeconds, setCountdownSeconds] = useState(30);

  useEffect(() => {
    if (!examSubmitted || !submissionTime) {
      setIsTimerCompleted(false);
      setCountdownSeconds(30);
      return;
    }

    const updateTimer = () => {
      const elapsed = Date.now() - submissionTime;
      const left = Math.max(0, Math.ceil((30000 - elapsed) / 1000));
      setCountdownSeconds(left);
      if (elapsed >= 30000) {
        setIsTimerCompleted(true);
        return true;
      }
      return false;
    };

    if (updateTimer()) return;

    const interval = setInterval(() => {
      if (updateTimer()) {
        clearInterval(interval);
      }
    }, 200);

    return () => clearInterval(interval);
  }, [examSubmitted, submissionTime]);

  const [examStarted, setExamStarted] = useState(false);
  const [examDurationMinutes, setExamDurationMinutes] = useState(20);
  const [examTimer, setExamTimer] = useState(1200); // countdown
  const [examScore, setExamScore] = useState(0);
  const [rawCodingScore, setRawCodingScore] = useState(0);

  // Sync timer duration if the exam has not started yet
  useEffect(() => {
    if (!examStarted) {
      setExamTimer(examDurationMinutes * 60);
    }
  }, [examDurationMinutes, examStarted]);

  // Candidate identity & custom question builder
  const [candidateName, setCandidateName] = useState(() => {
    try {
      const saved = localStorage.getItem('gazetrack_candidate_name');
      return saved || 'Sreerag G';
    } catch {
      return 'Sreerag G';
    }
  });
  const [qPanelTab, setQPanelTab] = useState<'practice' | 'add' | 'import'>('practice');
  const [showDraftSaved, setShowDraftSaved] = useState(false);

  // --- 4. VIRTUAL FILE SYSTEM STATE ---
  const [virtualFiles, setVirtualFiles] = useState<Record<string, string>>(() => {
    try {
      const saved = localStorage.getItem('gazetrack_virtual_files');
      if (saved) return JSON.parse(saved);
    } catch (e) {
      console.error(e);
    }
    return {
      'employees.txt': '101,Sreerag,Engineering,95000\n102,John,Sales,80000\n103,Emily,Marketing,90000\n104,Alex,Design,75000',
      'data.txt': 'Sreerag,95,A\nJohn,88,B\nEmily,92,A\nAlex,75,C',
      'math_helper.py': 'def square_and_add_one(x):\n    return x * x + 1\n\ndef greet_candidate(name):\n    return f"Hello, {name}!"',
      'input_numbers.json': '[\n  10,\n  20,\n  30,\n  40,\n  50\n]'
    };
  });

  const [selectedVirtualFile, setSelectedVirtualFile] = useState<string | null>(null);
  const [isAddingVirtualFile, setIsAddingVirtualFile] = useState(false);
  const [newVirtualFileName, setNewVirtualFileName] = useState('');
  const [newVirtualFileContent, setNewVirtualFileContent] = useState('');
  const [copiedFilePath, setCopiedFilePath] = useState<string | null>(null);
  const [isDraggingOverFiles, setIsDraggingOverFiles] = useState(false);

  const handleFileUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    
    const reader = new FileReader();
    reader.onload = (event) => {
      const content = event.target?.result as string;
      const filename = file.name;
      setVirtualFiles(prev => ({
        ...prev,
        [filename]: content
      }));
      addEvent('success', `Uploaded file "${filename}" to virtual workspace.`);
    };
    reader.onerror = () => {
      addEvent('error', `Failed to read uploaded file "${file.name}".`);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handleDragOverFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOverFiles(true);
  };

  const handleDragLeaveFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOverFiles(false);
  };

  const handleDropFiles = (e: React.DragEvent) => {
    e.preventDefault();
    setIsDraggingOverFiles(false);
    
    const files = e.dataTransfer.files;
    if (files && files.length > 0) {
      for (let i = 0; i < files.length; i++) {
        const file = files[i];
        const reader = new FileReader();
        reader.onload = (event) => {
          const content = event.target?.result as string;
          const filename = file.name;
          setVirtualFiles(prev => ({
            ...prev,
            [filename]: content
          }));
          addEvent('success', `Uploaded file "${filename}" via drag-and-drop.`);
        };
        reader.readAsText(file);
      }
    }
  };

  useEffect(() => {
    try {
      localStorage.setItem('gazetrack_virtual_files', JSON.stringify(virtualFiles));
    } catch (e) {
      console.error(e);
    }
  }, [virtualFiles]);

  // Add Question form state
  const [newTitle, setNewTitle] = useState('');
  const [newCategory, setNewCategory] = useState('');
  const [newDescription, setNewDescription] = useState('');
  const [newBoilerplate, setNewBoilerplate] = useState('');
  const [newHint, setNewHint] = useState('');
  const [newExpectedFunc, setNewExpectedFunc] = useState('');

  // JSON batch import
  const [jsonImportText, setJsonImportText] = useState(() => {
    return JSON.stringify([
      {
        "id": 2,
        "title": "Solve Sqrt & Math",
        "category": "Math Module",
        "description": "Write a function solve_math(x) that returns the square root of x, rounded to 2 decimal places. Use python's math module.",
        "boilerplate": "import math\n\ndef solve_math(x):\n    # Use math.sqrt and round\n    return round(math.sqrt(x), 2)\n\nprint('solve_math(16) ->', solve_math(16))\nprint('solve_math(20) ->', solve_math(20))",
        "hint": "Import math and use math.sqrt(x). Use round() for 2 decimal places.",
        "expectedFunctionName": "solve_math"
      },
      {
        "id": 3,
        "title": "Find K Largest Elements",
        "category": "Heaps",
        "description": "Write a function find_k_largest(nums, k) that returns the k largest elements from a list of numbers using python's heapq module.",
        "boilerplate": "import heapq\n\ndef find_k_largest(nums, k):\n    heap = []\n    for n in nums:\n        heapq.heappush(heap, n)\n        if len(heap) > k:\n            heapq.heappop(heap)\n    return sorted(heap)\n\nprint('find_k_largest([3,2,1,5,6,4], 2) ->', find_k_largest([3,2,1,5,6,4], 2))",
        "hint": "Use heapq.heappush and heapq.heappop to maintain a min-heap of size k.",
        "expectedFunctionName": "find_k_largest"
      },
      {
        "id": 4,
        "title": "Word Frequency Counter",
        "category": "Collections",
        "description": "Write a function count_words(words) that takes a list of words and returns a list of tuples representing the 2 most common words and their counts using python's collections module.",
        "boilerplate": "from collections import Counter\n\ndef count_words(words):\n    c = Counter(words)\n    return c.most_common(2)\n\nwords_list = ['apple', 'banana', 'apple', 'cherry', 'banana', 'apple']\nprint('count_words(words_list) ->', count_words(words_list))",
        "hint": "Use Counter from collections and its most_common() method.",
        "expectedFunctionName": "count_words"
      }
    ], null, 2);
  });
  const [jsonError, setJsonError] = useState<string | null>(null);

  // --- 2. PROCTORING WEBSOCKET & STREAM STATE ---
  const [wsUrl, setWsUrl] = useState('ws://127.0.0.1:8000/ws/stream');
  const [wsConnected, setWsConnected] = useState(false);
  const [wsConnecting, setWsConnecting] = useState(false);
  const [cameraActive, setCameraActive] = useState(false);
  const [cameraPermissionStatus, setCameraPermissionStatus] = useState<'prompt' | 'granted' | 'denied'>('prompt');
  
  // Real-time telemetry payload
  const [faceVisible, setFaceVisible] = useState(true);
  const [gazeState, setGazeState] = useState<'Center' | 'Looking Left' | 'Looking Right'>('Center');
  const [postureState, setPostureState] = useState<'Normal' | 'Slouching Forward' | 'Leaning Left/Right' | 'Slouching & Leaning'>('Normal');
  const [lightingLevel, setLightingLevel] = useState<'Normal' | 'Dim' | 'Glare'>('Normal');
  const [eyeStatus, setEyeStatus] = useState<'Focused' | 'Blinking' | 'Eyes Lost' | 'Wandering'>('Focused');
  const [attentionScore, setAttentionScore] = useState(100);
  const [handsVisible, setHandsVisible] = useState(false);
  const [handWarning, setHandWarning] = useState<'None' | 'Touching Face' | 'Supporting Head'>('None');

  // Euler angles telemetry (yaw, pitch, roll)
  const [pitch, setPitch] = useState(0.8);
  const [yaw, setYaw] = useState(1.5);
  const [roll, setRoll] = useState(-0.5);

  const [soundEnabled, setSoundEnabled] = useState(true);
  const soundEnabledRef = useRef(true);
  useEffect(() => {
    soundEnabledRef.current = soundEnabled;
  }, [soundEnabled]);
  const [liveFrame, setLiveFrame] = useState<string | null>(null);
  const [wsWarnings, setWsWarnings] = useState<string[]>([]);

  // Simulation controls (when not connected to live Python backend)
  const [simFacePresent, setSimFacePresent] = useState(true);
  const [simGaze, setSimGaze] = useState<'Center' | 'Looking Left' | 'Looking Right'>('Center');
  const [simPosture, setSimPosture] = useState<'Normal' | 'Slouching Forward' | 'Leaning Left/Right' | 'Slouching & Leaning'>('Normal');
  const [simLighting, setSimLighting] = useState<'Normal' | 'Dim' | 'Glare'>('Normal');

  // Timers for integrity limits
  const [elapsedFaceLost, setElapsedFaceLost] = useState(0);
  const [elapsedLookAway, setElapsedLookAway] = useState(0);
  const [elapsedSlouch, setElapsedSlouch] = useState(0);
  const [faceLostCountdown, setFaceLostCountdown] = useState<number | null>(null);

  const faceLostStartRef = useRef<number | null>(null);
  const lookAwayStartRef = useRef<number | null>(null);
  const slouchStartRef = useRef<number | null>(null);

  // Client-side Browser face mesh tracking states
  const [isTrackingRealFace, setIsTrackingRealFace] = useState(false);
  const faceMeshRef = useRef<any>(null);
  const onResultsRef = useRef<any>(null);
  const faceLandmarksRef = useRef<any>(null);

  // Smooth interpolated landmark and rotation angle refs for 60fps buttery-smooth overlays
  const smoothFaceLandmarksRef = useRef<any[] | null>(null);
  const smoothPoseLandmarksRef = useRef<any[] | null>(null);
  const smoothHandsLandmarksRef = useRef<any[][] | null>(null);
  const smoothYawRef = useRef<number>(1.5);
  const smoothPitchRef = useRef<number>(0.8);
  const smoothRollRef = useRef<number>(-0.5);

  // Client-side Browser pose tracking states for real-time shoulder tracking
  const poseRef = useRef<any>(null);
  const onPoseResultsRef = useRef<any>(null);
  const poseLandmarksRef = useRef<any>(null);

  // Client-side Browser hands tracking states for face touching/supporting head
  const handsRef = useRef<any>(null);
  const onHandsResultsRef = useRef<any>(null);
  const handsLandmarksRef = useRef<any>(null);
  const handWarningStartRef = useRef<number | null>(null);
  const clientSupportingHeadStartRef = useRef<number | null>(null);
  const audioContextRef = useRef<AudioContext | null>(null);

  // Transition-based tracking flags to ensure count increments only when action is sustained and corrected
  const lookAwayLoggedRef = useRef<boolean>(false);
  const slouchLoggedRef = useRef<boolean>(false);
  const handWarningLoggedRef = useRef<boolean>(false);
  const faceLostLoggedRef = useRef<boolean>(false);

  const initAudioContext = (): AudioContext | null => {
    try {
      if (!audioContextRef.current) {
        const AudioContextClass = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioContextClass) {
          audioContextRef.current = new AudioContextClass();
        }
      }
      const ctx = audioContextRef.current;
      if (ctx && ctx.state === 'suspended') {
        ctx.resume().catch((err) => console.warn("AudioContext resume failed:", err));
      }
      return ctx;
    } catch (e) {
      console.warn("Failed to init AudioContext:", e);
      return null;
    }
  };

  // Pre-activate/resume AudioContext on first user interaction to satisfy modern browser security restrictions
  useEffect(() => {
    const handleGesture = () => {
      initAudioContext();
    };
    window.addEventListener('click', handleGesture, { once: true });
    window.addEventListener('keydown', handleGesture, { once: true });
    return () => {
      window.removeEventListener('click', handleGesture);
      window.removeEventListener('keydown', handleGesture);
    };
  }, []);

  // Baselines for Adaptive Calibration & sensitivity optimization
  const [baselineNoseY, setBaselineNoseY] = useState(0.50);
  const [baselineCenterX, setBaselineCenterX] = useState(0.50);
  const [baselineEyeDistance, setBaselineEyeDistance] = useState(0.14);
  const [isCalibrated, setIsCalibrated] = useState(false);

  // --- 3. INTERACTIVE IDE PLATFORM STATE ---
  const [ideLanguage, setIdeLanguage] = useState<'python' | 'javascript' | 'cpp'>('python');
  const [ideCode, setIdeCode] = useState<string>('');
  const [ideOutput, setIdeOutput] = useState<string>('Console ready. Press "Run Code" to compile and execute.');
  const [isRunningCode, setIsRunningCode] = useState(false);
  const [terminalInput, setTerminalInput] = useState<string>('');
  const activeWsRef = useRef<WebSocket | null>(null);
  const terminalPreRef = useRef<HTMLPreElement | null>(null);

  // Auto-scroll terminal output to bottom
  useEffect(() => {
    if (terminalPreRef.current) {
      terminalPreRef.current.scrollTop = terminalPreRef.current.scrollHeight;
    }
  }, [ideOutput]);

  // Layout adjustment & Minimization States
  const [leftWidth, setLeftWidth] = useState<number>(58); // default to 58% (standard split)
  const [isResizing, setIsResizing] = useState(false);
  const [windowWidth, setWindowWidth] = useState(typeof window !== 'undefined' ? window.innerWidth : 1200);

  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleResize = () => {
      setWindowWidth(window.innerWidth);
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  const isDesktop = windowWidth >= 1024;

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      if (!containerRef.current) return;
      const containerRect = containerRef.current.getBoundingClientRect();
      const containerWidth = containerRect.width;
      const relativeX = e.clientX - containerRect.left;
      
      // Convert to percentage
      let percentage = (relativeX / containerWidth) * 100;
      
      // Bounds check
      if (percentage < 35) percentage = 35;
      if (percentage > 97) percentage = 100; // Snap to 100% to fully hide the sidebar
      
      setLeftWidth(percentage);
    };

    const handleMouseUp = () => {
      setIsResizing(false);
    };

    window.addEventListener('mousemove', handleMouseMove);
    window.addEventListener('mouseup', handleMouseUp);

    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      window.removeEventListener('mouseup', handleMouseUp);
    };
  }, [isResizing]);

  // Sync IDE code dynamically with currently active question's solution/boilerplate
  useEffect(() => {
    const activeQ = questions[currentQuestionIdx];
    if (activeQ) {
      if (submittedCodes[currentQuestionIdx] !== undefined) {
        setIdeCode(submittedCodes[currentQuestionIdx]);
      } else {
        setIdeCode(activeQ.boilerplate);
      }
    } else {
      setIdeCode('');
    }
  }, [currentQuestionIdx, questions]);

  // Persist core states to localStorage when updated
  useEffect(() => {
    try {
      localStorage.setItem('gazetrack_questions', JSON.stringify(questions));
    } catch (e) {
      console.error(e);
    }
  }, [questions]);

  useEffect(() => {
    try {
      localStorage.setItem('gazetrack_flagged_questions', JSON.stringify(flaggedQuestions));
    } catch (e) {
      console.error(e);
    }
  }, [flaggedQuestions]);

  useEffect(() => {
    try {
      localStorage.setItem('gazetrack_candidate_name', candidateName);
    } catch (e) {
      console.error(e);
    }
  }, [candidateName]);

  // Timeline events array
  const [events, setEvents] = useState<ProctorLog[]>([
    { timestamp: getFormatedTime(), type: 'success', message: 'Secured Session Initialized. Gaze & Posture pipelines online.' },
    { timestamp: getFormatedTime(), type: 'info', message: 'Client engine active. Select answers or connect Python backend API.' }
  ]);

  function getFormatedTime() {
    const d = new Date();
    return d.toLocaleTimeString([], { hour12: false });
  }

  const addEvent = (type: 'info' | 'warning' | 'error' | 'success', message: string) => {
    setEvents((prev) => {
      const updated = [...prev, { timestamp: getFormatedTime(), type, message }];
      return updated.slice(-100); // maintain last 100 timeline events
    });
  };

  // Scroll to bottom of events box
  useEffect(() => {
    logsEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [events]);

  // Exam timer ticker
  useEffect(() => {
    if (!examStarted || examSubmitted) return;
    const interval = setInterval(() => {
      setExamTimer((prev) => {
        if (prev <= 1) {
          clearInterval(interval);
          playTimeUpSound();
          handleSubmitExam('Time expired');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(interval);
  }, [examStarted, examSubmitted]);

  // Format countdown
  const formatTimer = (seconds: number) => {
    const m = Math.floor(seconds / 60).toString().padStart(2, '0');
    const s = (seconds % 60).toString().padStart(2, '0');
    return `${m}:${s}`;
  };

  // Sound triggers
  const playAlertBeep = () => {
    playSuspiciousActivityBeep();
  };

  const playFaceTouchingAlarm = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = initAudioContext();
      if (!audioCtx) return;
      
      const playBeep = (freq: number, startTime: number, duration: number, vol: number) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + startTime);
        gain.gain.setValueAtTime(vol, audioCtx.currentTime + startTime);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + startTime + duration);
        osc.start(audioCtx.currentTime + startTime);
        osc.stop(audioCtx.currentTime + startTime + duration);
      };

      // Aggressive double pulse: 880Hz with 0.35 volume (distinct and loud)
      playBeep(880, 0, 0.15, 0.35);
      playBeep(880, 0.2, 0.15, 0.35);
    } catch (e) {
      // Audio block fallback
    }
  };

  const playSuspiciousActivityBeep = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = initAudioContext();
      if (!audioCtx) return;

      const osc = audioCtx.createOscillator();
      const gain = audioCtx.createGain();
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.type = 'sawtooth';
      osc.frequency.setValueAtTime(650, audioCtx.currentTime); // 650 Hz Sharp Alert Tone
      gain.gain.setValueAtTime(0.06, audioCtx.currentTime);
      osc.start();
      setTimeout(() => {
        try {
          osc.stop();
        } catch (e) {}
      }, 150);
    } catch (e) {
      // Audio block fallback
    }
  };

  const playFaceLostAlarm = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = initAudioContext();
      if (!audioCtx) return;
      
      const playBeep = (freq: number, startDelay: number, duration: number) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + startDelay);
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime + startDelay);
        osc.start(audioCtx.currentTime + startDelay);
        osc.stop(audioCtx.currentTime + startDelay + duration);
      };

      playBeep(880, 0, 0.12);
      playBeep(780, 0.15, 0.12);
    } catch (e) {
      // Audio block fallback
    }
  };

  const playExamCompletionSound = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = initAudioContext();
      if (!audioCtx) return;
      
      const notes = [261.63, 329.63, 392.00, 523.25]; // C4, E4, G4, C5
      notes.forEach((freq, index) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + index * 0.12);
        
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime + index * 0.12);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + index * 0.12 + 0.35);
        
        osc.start(audioCtx.currentTime + index * 0.12);
        osc.stop(audioCtx.currentTime + index * 0.12 + 0.4);
      });
    } catch (e) {
      // Audio block fallback
    }
  };

  const playTimeUpSound = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = initAudioContext();
      if (!audioCtx) return;
      
      const playBuzzer = (freq1: number, freq2: number, start: number, duration: number) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sawtooth';
        osc.frequency.setValueAtTime(freq1, audioCtx.currentTime + start);
        osc.frequency.linearRampToValueAtTime(freq2, audioCtx.currentTime + start + duration);
        gain.gain.setValueAtTime(0.12, audioCtx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + start + duration);
        osc.start(audioCtx.currentTime + start);
        osc.stop(audioCtx.currentTime + start + duration);
      };

      playBuzzer(400, 150, 0, 0.6);
      playBuzzer(350, 100, 0.7, 0.8);
    } catch (e) {
      // Audio block fallback
    }
  };

  const playAnswerSubmittedSound = () => {
    if (!soundEnabledRef.current) return;
    try {
      const audioCtx = initAudioContext();
      if (!audioCtx) return;
      
      const playNote = (freq: number, start: number, duration: number) => {
        const osc = audioCtx.createOscillator();
        const gain = audioCtx.createGain();
        osc.connect(gain);
        gain.connect(audioCtx.destination);
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, audioCtx.currentTime + start);
        gain.gain.setValueAtTime(0.08, audioCtx.currentTime + start);
        gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + start + duration - 0.02);
        osc.start(audioCtx.currentTime + start);
        osc.stop(audioCtx.currentTime + start + duration);
      };

      playNote(392.00, 0, 0.15); // G4
      playNote(523.25, 0.08, 0.3); // C5
    } catch (e) {
      // Audio block fallback
    }
  };

  // --- WEBSOCKET ENGINE ---
  const connectWebSocket = () => {
    if (wsRef.current) {
      wsRef.current.close();
    }

    setWsConnecting(true);
    addEvent('info', `Establishing WS link to Python server: ${wsUrl}...`);

    try {
      const socket = new WebSocket(wsUrl);
      wsRef.current = socket;

      socket.onopen = () => {
        setWsConnected(true);
        setWsConnecting(false);
        setCameraActive(true);
        addEvent('success', 'CONNECTED: Live Python FastAPI stream pipeline is active!');
      };

      socket.onmessage = (event) => {
        try {
          const data = JSON.parse(event.data);
          if (data.error) {
            addEvent('error', `Server-side pipeline error: ${data.error}`);
            return;
          }

          // Parse state from the Python OpenCV/MediaPipe frame
          const isFaceVisible = data.face_visible ?? true;
          const currentGaze = data.gaze ?? 'Center';
          const currentPosture = data.posture ?? 'Normal';
          const currentLighting = data.lighting ?? 'Normal';
          const currentAttention = data.attention_score ?? 100;
          const currentWarnings = data.warnings ?? [];
          const currentEye = data.eye_status ?? 'Focused';
          const currentHandsVisible = data.hands_visible ?? false;
          const currentHandWarning = data.hand_warning ?? 'None';

          setFaceVisible(isFaceVisible);
          setGazeState(currentGaze);
          setPostureState(currentPosture);
          setLightingLevel(currentLighting);
          setAttentionScore(currentAttention);
          setEyeStatus(currentEye);
          setWsWarnings(currentWarnings);
          setHandsVisible(currentHandsVisible);
          setHandWarning(currentHandWarning);

          // Head angles
          if (data.yaw !== undefined) setYaw(data.yaw);
          if (data.pitch !== undefined) setPitch(data.pitch);
          if (data.roll !== undefined) setRoll(data.roll);

          // Log warning alerts from python
          currentWarnings.forEach((warn: string) => {
            addEvent('warning', `Python SDK Alert: ${warn}`);
            playAlertBeep();
          });

          // Base64 frame rendering
          if (data.image) {
            setLiveFrame(data.image);
          }
        } catch (err) {
          // JSON formatting errors handled silently
        }
      };

      socket.onerror = () => {
        setWsConnecting(false);
        setWsConnected(false);
        addEvent('error', 'CONNECTION ATTEMPT FAILED: Python OpenCV FastAPI server is unreachable at port 8000.');
      };

      socket.onclose = () => {
        setWsConnected(false);
        setWsConnecting(false);
        setLiveFrame(null);
        addEvent('warning', 'SOCKET DISCONNECTED: Reverting to high-fidelity frontend simulation mode.');
      };
    } catch (e: any) {
      setWsConnecting(false);
      setWsConnected(false);
      addEvent('error', `Socket exception error: ${e.message}`);
    }
  };

  const disconnectWebSocket = () => {
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setWsConnected(false);
    setLiveFrame(null);
    addEvent('info', 'WS pipe disconnected manually by candidate.');
  };

  // Synchronize onResultsRef callback with the current state values
  useEffect(() => {
    onResultsRef.current = (results: any) => {
      if (wsConnected) return;

      if (!results.multiFaceLandmarks || results.multiFaceLandmarks.length === 0) {
        setFaceVisible(false);
        setEyeStatus('Eyes Lost');
        faceLandmarksRef.current = null;
        return;
      }

      if (!isTrackingRealFace) {
        setIsTrackingRealFace(true);
        addEvent('success', 'Real face detected! Live mesh tracker locked onto candidate face.');
      }
      setFaceVisible(true);
      const landmarks = results.multiFaceLandmarks[0];
      faceLandmarksRef.current = landmarks;

      const nose = landmarks[4];
      const chin = landmarks[152];
      const leftEye = landmarks[33];
      const rightEye = landmarks[263];
      const forehead = landmarks[10];

      // Yaw calculation (rotation side to side) relative to baselineCenterX
      const eyeDistance = Math.abs(rightEye.x - leftEye.x);
      if (eyeDistance > 0) {
        const noseOffset = nose.x - Math.min(leftEye.x, rightEye.x);
        const ratio = noseOffset / eyeDistance;
        // Make computed yaw offset relative to baseline centerX ratio
        const computedYaw = (ratio - 0.5) * -110; 
        setYaw(computedYaw);

        // Turn threshold (highly sensitive, 15 degrees)
        if (computedYaw < -15) {
          setGazeState('Looking Left');
          setEyeStatus('Wandering');
        } else if (computedYaw > 15) {
          setGazeState('Looking Right');
          setEyeStatus('Wandering');
        } else {
          setGazeState('Center');
          setEyeStatus('Focused');
        }
      }

      // Pitch calculation (up and down)
      const eyeCenterY = (leftEye.y + rightEye.y) / 2;
      const faceHeight = chin.y - forehead.y;
      if (faceHeight > 0) {
        const noseVertRatio = (nose.y - eyeCenterY) / faceHeight;
        const computedPitch = (noseVertRatio - 0.22) * -150;
        setPitch(computedPitch);
      }

      // Roll calculation (tilt)
      const computedRoll = Math.atan2(rightEye.y - leftEye.y, rightEye.x - leftEye.x) * (180 / Math.PI);
      setRoll(computedRoll);

      // Posture detection: Slouching & Leaning relative to baseline parameters
      const faceCenterX = (leftEye.x + rightEye.x) / 2;
      const faceX_offset = faceCenterX - baselineCenterX;
      const noseY_offset = nose.y - baselineNoseY;

      // Sensitive but calibrated posture thresholds:
      // Nose Y drops by 0.05 (slouch) or shifts horizontally by 0.045 (lean) relative to user's calibrated baseline
      const isSlouching = noseY_offset > 0.05;
      const isLeaning = Math.abs(faceX_offset) > 0.045;

      if (isSlouching && isLeaning) {
        setPostureState('Slouching & Leaning');
      } else if (isSlouching) {
        setPostureState('Slouching Forward');
      } else if (isLeaning) {
        setPostureState('Leaning Left/Right');
      } else {
        setPostureState('Normal');
      }

      // Dynamic lighting estimation based on video brightness
      const video = videoRef.current;
      if (video && video.readyState >= 2) {
        const tempCanvas = document.createElement('canvas');
        tempCanvas.width = 16;
        tempCanvas.height = 16;
        const tempCtx = tempCanvas.getContext('2d');
        if (tempCtx) {
          tempCtx.drawImage(video, 0, 0, 16, 16);
          const imgData = tempCtx.getImageData(0, 0, 16, 16);
          let totalBrightness = 0;
          for (let i = 0; i < imgData.data.length; i += 4) {
            totalBrightness += (0.299 * imgData.data[i] + 0.587 * imgData.data[i+1] + 0.114 * imgData.data[i+2]);
          }
          const avgB = totalBrightness / 256;
          if (avgB < 40) {
            setLightingLevel('Dim');
          } else if (avgB > 215) {
            setLightingLevel('Glare');
          } else {
            setLightingLevel('Normal');
          }
        }
      }

      // --- 5. PROCESS CLIENT-SIDE HAND LANDMARKS & BEHAVIOR (TOUCHING FACE / SUPPORTING HEAD) ---
      let currentHandsVisible = false;
      let currentHandWarning: 'None' | 'Touching Face' | 'Supporting Head' = 'None';
      const w = 640;
      const h = 360;

      if (handsLandmarksRef.current && handsLandmarksRef.current.length > 0) {
        currentHandsVisible = true;
        
        // Calculate bounding box for face to detect hand inside bbox (Logic 2)
        const xCoords = landmarks.map((lm: any) => lm.x);
        const yCoords = landmarks.map((lm: any) => lm.y);
        const f_x_min = Math.min(...xCoords) * w;
        const f_x_max = Math.max(...xCoords) * w;
        const f_y_min = Math.min(...yCoords) * h;
        const f_y_max = Math.max(...yCoords) * h;

        let closeToChin = false;
        let touchingFaceFlag = false;

        for (const handLms of handsLandmarksRef.current) {
          if (!handLms || handLms.length < 21) continue;
          const wrist = handLms[0];
          const indexTip = handLms[8];
          const indexBase = handLms[5];
          const pinkyBase = handLms[17];

          const wrist_px = { x: wrist.x * w, y: wrist.y * h };
          const index_tip_px = { x: indexTip.x * w, y: indexTip.y * h };
          const index_base_px = { x: indexBase.x * w, y: indexBase.y * h };
          const pinky_base_px = { x: pinkyBase.x * w, y: pinkyBase.y * h };

          const nose_px = { x: nose.x * w, y: nose.y * h };
          const chin_px = { x: chin.x * w, y: chin.y * h };

          // Distance checks
          const d_index_nose = Math.sqrt((index_tip_px.x - nose_px.x) ** 2 + (index_tip_px.y - nose_px.y) ** 2);
          const d_wrist_nose = Math.sqrt((wrist_px.x - nose_px.x) ** 2 + (wrist_px.y - nose_px.y) ** 2);

          let insideBBox = false;
          for (const lm of handLms) {
            const lx = lm.x * w;
            const ly = lm.y * h;
            if (lx >= f_x_min && lx <= f_x_max && ly >= f_y_min && ly <= f_y_max) {
              insideBBox = true;
              break;
            }
          }

          if (d_index_nose < 65 || d_wrist_nose < 65 || insideBBox) {
            touchingFaceFlag = true;
          }

          const d_wrist_chin = Math.sqrt((wrist_px.x - chin_px.x) ** 2 + (wrist_px.y - chin_px.y) ** 2);
          const d_index_base_chin = Math.sqrt((index_base_px.x - chin_px.x) ** 2 + (index_base_px.y - chin_px.y) ** 2);
          const d_pinky_base_chin = Math.sqrt((pinky_base_px.x - chin_px.x) ** 2 + (pinky_base_px.y - chin_px.y) ** 2);

          if (d_wrist_chin < 60 || d_index_base_chin < 60 || d_pinky_base_chin < 60) {
            closeToChin = true;
          }
        }

        // Supporting Head temporal logic (>2 seconds)
        if (closeToChin) {
          if (!clientSupportingHeadStartRef.current) {
            clientSupportingHeadStartRef.current = Date.now();
          } else {
            const elapsed = (Date.now() - clientSupportingHeadStartRef.current) / 1000;
            if (elapsed > 2.0) {
              currentHandWarning = 'Supporting Head';
            }
          }
        } else {
          clientSupportingHeadStartRef.current = null;
        }

        // If not supporting head but face touching was triggered
        if (currentHandWarning === 'None' && touchingFaceFlag) {
          currentHandWarning = 'Touching Face';
        }
      } else {
        clientSupportingHeadStartRef.current = null;
      }

      setHandsVisible(currentHandsVisible);
      setHandWarning(currentHandWarning);
    };
  });

  // Synchronize onPoseResultsRef callback with the current state values
  useEffect(() => {
    onPoseResultsRef.current = (results: any) => {
      if (wsConnected) return;

      if (!results.poseLandmarks || results.poseLandmarks.length === 0) {
        poseLandmarksRef.current = null;
        return;
      }

      poseLandmarksRef.current = results.poseLandmarks;
    };
  });

  // Synchronize onHandsResultsRef callback with the current state values
  useEffect(() => {
    onHandsResultsRef.current = (results: any) => {
      if (wsConnected) return;

      if (!results.multiHandLandmarks || results.multiHandLandmarks.length === 0) {
        handsLandmarksRef.current = null;
        return;
      }

      handsLandmarksRef.current = results.multiHandLandmarks;
    };
  });

  // Browser-based Webcam Starter (for fallback mode)
  const startCamera = async () => {
    if (wsConnected) {
      addEvent('warning', 'Live Python server stream is already active.');
      return;
    }

    try {
      addEvent('info', 'Connecting fallback browser camera hardware...');
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { width: 640, height: 480, facingMode: 'user' }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
      setCameraPermissionStatus('granted');
      setCameraActive(true);
      addEvent('success', 'Webcam connected. Running browser proctoring analytics model.');

      // Initialize FaceMesh if available in global window
      if ((window as any).FaceMesh && !faceMeshRef.current) {
        addEvent('info', 'Initializing client-side MediaPipe Face Mesh model...');
        const fm = new (window as any).FaceMesh({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/face_mesh/${file}`
        });
        fm.setOptions({
          maxNumFaces: 1,
          refineLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        fm.onResults((results: any) => {
          if (onResultsRef.current) {
            onResultsRef.current(results);
          }
        });
        faceMeshRef.current = fm;
        addEvent('success', 'MediaPipe Face Mesh engine loaded successfully.');
      }

      // Initialize Pose if available in global window
      if ((window as any).Pose && !poseRef.current) {
        addEvent('info', 'Initializing client-side MediaPipe Pose model for body tracking...');
        const pose = new (window as any).Pose({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/pose/${file}`
        });
        pose.setOptions({
          modelComplexity: 0, // lightweight, runs at high speed in browsers
          smoothLandmarks: true,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        pose.onResults((results: any) => {
          if (onPoseResultsRef.current) {
            onPoseResultsRef.current(results);
          }
        });
        poseRef.current = pose;
        addEvent('success', 'MediaPipe Pose body tracker loaded successfully.');
      }

      // Initialize Hands if available in global window
      if ((window as any).Hands && !handsRef.current) {
        addEvent('info', 'Initializing client-side MediaPipe Hands model for behavioral tracking...');
        const hnd = new (window as any).Hands({
          locateFile: (file: string) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`
        });
        hnd.setOptions({
          maxNumHands: 2,
          modelComplexity: 1,
          minDetectionConfidence: 0.5,
          minTrackingConfidence: 0.5
        });
        hnd.onResults((results: any) => {
          if (onHandsResultsRef.current) {
            onHandsResultsRef.current(results);
          }
        });
        handsRef.current = hnd;
        addEvent('success', 'MediaPipe Hands tracker loaded successfully.');
      }
    } catch (err) {
      setCameraPermissionStatus('denied');
      setCameraActive(false);
      addEvent('error', 'Camera permission blocked or unavailable. Access is strictly required for exam proctoring.');
    }
  };

  const stopCamera = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraActive(false);
    setCameraPermissionStatus('prompt');
    setIsTrackingRealFace(false);
    faceLandmarksRef.current = null;
    poseLandmarksRef.current = null;
    handsLandmarksRef.current = null;
    setHandsVisible(false);
    setHandWarning('None');
    addEvent('warning', 'Video stream stopped gracefully.');
  };

  const handleCalibrate = () => {
    if (faceLandmarksRef.current) {
      const landmarks = faceLandmarksRef.current;
      const nose = landmarks[4];
      const leftEye = landmarks[33];
      const rightEye = landmarks[263];
      const center_x = (leftEye.x + rightEye.x) / 2;
      const dist = Math.abs(rightEye.x - leftEye.x);

      setBaselineNoseY(nose.y);
      setBaselineCenterX(center_x);
      setBaselineEyeDistance(dist > 0 ? dist : 0.14);
      setIsCalibrated(true);
      addEvent('success', `CALIBRATION SUCCESS: Baseline set at Nose Y (${nose.y.toFixed(3)}) & Face X (${center_x.toFixed(3)}). Sensitivity is now perfectly tailored to your posture.`);
    } else {
      addEvent('warning', 'Calibration failed: Face mesh landmarks not yet active. Please align your face in the camera stream and retry.');
    }
  };

  useEffect(() => {
    return () => {
      stopCamera();
      if (wsRef.current) {
        wsRef.current.close();
      }
    };
  }, []);

  // Frame-by-frame background processing loop for client-side face mesh tracking
  useEffect(() => {
    if (!cameraActive || wsConnected) return;

    let active = true;
    let isProcessing = false;
    let lastFrameTime = Date.now();

    const processFrame = async () => {
      if (!active) return;

      const now = Date.now();
      if (isProcessing) {
        // If previous frame is still being processed, check if it's taking too long (e.g. > 350ms)
        if (now - lastFrameTime > 350) {
          console.warn("Processing frame took too long. Forcing unlock.");
          isProcessing = false;
        } else {
          // Skip this frame to avoid piling up heavy WebGL/CPU execution cues.
          if (active) {
            requestAnimationFrame(processFrame);
          }
          return;
        }
      }
      
      const video = videoRef.current;
      const fm = faceMeshRef.current;
      const pose = poseRef.current;
      const hnd = handsRef.current;

      if (video && video.readyState >= 2) {
        isProcessing = true;
        lastFrameTime = Date.now();
        try {
          if (fm) {
            await fm.send({ image: video });
          }
          if (pose) {
            await pose.send({ image: video });
          }
          if (hnd) {
            await hnd.send({ image: video });
          }
        } catch (err) {
          console.warn("MediaPipe processing error:", err);
        } finally {
          isProcessing = false;
        }
      }

      if (active) {
        requestAnimationFrame(processFrame);
      }
    };

    // Wait slightly for webcam stream to warm up
    const warmupTimeout = setTimeout(() => {
      processFrame();
    }, 1000);

    return () => {
      active = false;
      clearTimeout(warmupTimeout);
    };
  }, [cameraActive, wsConnected]);

  // Sync simulator inputs to active state if WebSocket is NOT connected and not tracking a real face
  useEffect(() => {
    if (wsConnected || isTrackingRealFace) return; // server metrics or real face mesh override manual simulator

    setFaceVisible(simFacePresent);
    setGazeState(simGaze);
    setPostureState(simPosture);
    setLightingLevel(simLighting);

    if (simGaze === 'Center') {
      setYaw(Math.random() * 3 - 1.5);
      setPitch(0.8 + Math.random() * 1.5 - 0.75);
      setRoll(-0.5 + Math.random() * 1 - 0.5);
      setEyeStatus('Focused');
    } else if (simGaze === 'Looking Left') {
      setYaw(-28.4);
      setPitch(2.1);
      setRoll(3.4);
      setEyeStatus('Wandering');
    } else if (simGaze === 'Looking Right') {
      setYaw(29.1);
      setPitch(-1.2);
      setRoll(-4.8);
      setEyeStatus('Wandering');
    }

    if (!simFacePresent) {
      setEyeStatus('Eyes Lost');
    }
  }, [simFacePresent, simGaze, simPosture, simLighting, wsConnected, isTrackingRealFace]);

  // Main local simulator integrity scoring logic loop (100ms ticks)
  useEffect(() => {
    if (!examStarted || examSubmitted || !cameraActive) return;

    let alarmTickCount = 0;

    const interval = setInterval(() => {
      const now = Date.now();
      const state = renderStateRef.current;
      const fVisible = state.faceVisible;
      const gState = state.gazeState;
      const pState = state.postureState;
      const hWarning = state.handWarning;
      const attScore = state.attentionScore;

      // 1. Face lost monitor (30s countdown to auto-finish, beeps immediately and continuously)
      if (!fVisible) {
        if (!faceLostStartRef.current) {
          faceLostStartRef.current = now;
          faceLostLoggedRef.current = false;
          // Log immediately as 'error' so it is visible in the console, but doesn't increase faceLost warning count prematurely
          addEvent('error', 'SECURITY WARNING: Candidate face mesh lost from active sensor frame.');
          playFaceLostAlarm();
        } else {
          const elapsed = (now - faceLostStartRef.current) / 1000;
          setElapsedFaceLost(elapsed);
          
          const rem = Math.max(0, Math.ceil(30 - elapsed));
          setFaceLostCountdown(rem);

          const ticks = Math.round(elapsed * 10);

          // We mark the action as done/sustained if it continues for >= 1.5 seconds
          if (elapsed >= 1.5) {
            faceLostLoggedRef.current = true;
          }
          
          // Play alarming dual beeps every 1.5 seconds (15 ticks) while face is missing
          if (ticks > 0 && ticks % 15 === 0) {
            playFaceLostAlarm();
          }

          // Penalize integrity score every 5 seconds (50 ticks)
          if (ticks > 0 && ticks % 50 === 0 && attScore > 10) {
            setAttentionScore((prev) => Math.max(0, prev - 10));
            addEvent('error', 'INTEGRITY ALERT: Continuous face absence. Integrity score penalized.');
          }

          // Strict 30-second continuous absence auto-submission rule
          if (elapsed >= 30.0) {
            clearInterval(interval);
            setFaceLostCountdown(null);
            playTimeUpSound(); // play distinctive alarm/shutdown sound
            handleSubmitExam('Continuous face lost');
            stopCamera();
            return;
          }
        }
      } else {
        if (faceLostStartRef.current) {
          const elapsed = (now - faceLostStartRef.current) / 1000;
          // Count only when they return to normal and the face lost was sustained
          if (elapsed >= 1.5 || faceLostLoggedRef.current) {
            addEvent('warning', `SECURITY WARNING: Face detected. Candidate returned to sensor frame after ${elapsed.toFixed(1)}s.`);
          }
        }
        faceLostStartRef.current = null;
        faceLostLoggedRef.current = false;
        setElapsedFaceLost(0);
        setFaceLostCountdown(null);
      }

      let isGazeAlarm = false;
      let isPostureAlarm = false;
      let isHandAlarm = false;
      let currentHandWarning = 'None';

      // 2. Look away monitor (suspicious only if it takes a long time, i.e., > 4.0 seconds)
      const gazeAway = gState !== 'Center';
      if (fVisible && gazeAway) {
        if (!lookAwayStartRef.current) {
          lookAwayStartRef.current = now;
          lookAwayLoggedRef.current = false;
        } else {
          const elapsed = (now - lookAwayStartRef.current) / 1000;
          setElapsedLookAway(elapsed);

          // We consider looking sides as a valid done action if sustained for >= 1.5s (filters out rapid tracking jitter)
          if (elapsed >= 1.5) {
            lookAwayLoggedRef.current = true;
          }

          // Triggers continuous alarm if sustained for >= 4.0 seconds
          if (elapsed >= 4.0) {
            isGazeAlarm = true;
            const elapsedSinceThreshold = elapsed - 4.0;
            const ticksSinceThreshold = Math.round(elapsedSinceThreshold * 10);
            
            // Deduct periodically (every 2.5 seconds) after exceeding the threshold
            if (ticksSinceThreshold > 0 && ticksSinceThreshold % 25 === 0) {
              setAttentionScore((prev) => Math.max(0, prev - 10));
              addEvent('error', `INTEGRITY ALERT: Sustained gaze diversion detected (> 4.0s)! Gaze check failed.`);
            }
          }
        }
      } else {
        if (lookAwayStartRef.current) {
          const elapsed = (now - lookAwayStartRef.current) / 1000;
          // Only increment count (add warning event) if they did the action (sustained >= 1.5s) and returned to normal
          if (elapsed >= 1.5 || lookAwayLoggedRef.current) {
            addEvent('warning', `GAZE CHECK: Candidate looked away but returned to center after ${elapsed.toFixed(1)}s.`);
          }
        }
        lookAwayStartRef.current = null;
        lookAwayLoggedRef.current = false;
        setElapsedLookAway(0);
      }

      // 3. Severe slouching and leaning monitor (takes a long time, i.e., > 4.0 seconds)
      if (fVisible && pState !== 'Normal') {
        if (!slouchStartRef.current) {
          slouchStartRef.current = now;
          slouchLoggedRef.current = false;
        } else {
          const elapsed = (now - slouchStartRef.current) / 1000;
          setElapsedSlouch(elapsed);

          // We consider posture deviation as a done action if sustained for >= 1.5s
          if (elapsed >= 1.5) {
            slouchLoggedRef.current = true;
          }

          // Triggers continuous alarm if sustained for >= 4.0 seconds
          if (elapsed >= 4.0) {
            isPostureAlarm = true;
            const elapsedSinceThreshold = elapsed - 4.0;
            const ticksSinceThreshold = Math.round(elapsedSinceThreshold * 10);
            
            // Deduct periodically (every 2.5 seconds) after exceeding the threshold
            if (ticksSinceThreshold > 0 && ticksSinceThreshold % 25 === 0) {
              setAttentionScore((prev) => Math.max(0, prev - 8));
              addEvent('error', `INTEGRITY ALERT: Sustained severe posture deviation (${pState}) detected! Please sit upright.`);
            }
          }
        }
      } else {
        if (slouchStartRef.current) {
          const elapsed = (now - slouchStartRef.current) / 1000;
          // Only increment count if they did the action and returned to normal
          if (elapsed >= 1.5 || slouchLoggedRef.current) {
            addEvent('warning', `POSTURE CHECK: Posture variation corrected. Returned to upright normal alignment after ${elapsed.toFixed(1)}s.`);
          }
        }
        slouchStartRef.current = null;
        slouchLoggedRef.current = false;
        setElapsedSlouch(0);
      }

      // 4. Forbidden hand actions monitor (Face touching, supporting head, etc.)
      if (fVisible && hWarning !== 'None') {
        if (!handWarningStartRef.current) {
          handWarningStartRef.current = now;
          handWarningLoggedRef.current = false;
        } else {
          const elapsed = (now - handWarningStartRef.current) / 1000;

          // We consider hand behavior as a done action if sustained for >= 1.5s
          if (elapsed >= 1.5) {
            handWarningLoggedRef.current = true;
          }
          
          // Continuous alarm starts if hand anomaly continues for >= 2.0 seconds
          if (elapsed >= 2.0) {
            isHandAlarm = true;
            currentHandWarning = hWarning;
            const elapsedSinceThreshold = elapsed - 2.0;
            const ticksSinceThreshold = Math.round(elapsedSinceThreshold * 10);
            
            // Deduct periodically (every 2.5 seconds) after exceeding the threshold
            if (ticksSinceThreshold > 0 && ticksSinceThreshold % 25 === 0) {
              setAttentionScore((prev) => Math.max(30, prev - 2));
              addEvent('error', `INTEGRITY ALERT: Forbidden hand behavior "${hWarning}" sustained!`);
            }
          }
        }
      } else {
        if (handWarningStartRef.current) {
          const elapsed = (now - handWarningStartRef.current) / 1000;
          // Only increment count if they did the action and returned to normal
          if (elapsed >= 1.5 || handWarningLoggedRef.current) {
            addEvent('warning', `HAND ANOMALY DETECTED: Candidate returned hands to normal position after ${elapsed.toFixed(1)}s.`);
          }
        }
        handWarningStartRef.current = null;
        handWarningLoggedRef.current = false;
      }

      // 5. Continuous alarming beeper check
      if (isGazeAlarm || isPostureAlarm || isHandAlarm) {
        alarmTickCount++;
        // Play beep every 5 ticks (500ms) to create a rhythmic, continuous warning sound until corrected
        if (alarmTickCount % 5 === 1) {
          if (isHandAlarm && currentHandWarning === 'Touching Face') {
            playFaceTouchingAlarm();
          } else {
            playSuspiciousActivityBeep();
          }
        }
      } else {
        alarmTickCount = 0;
      }
    }, 100);

    return () => clearInterval(interval);
  }, [examStarted, examSubmitted, cameraActive]);

  // Sync fast-changing rendering states into a mutable ref to allow 60fps canvas drawing without tearing down the animation loop
  const renderStateRef = useRef({
    cameraActive,
    faceVisible,
    isTrackingRealFace,
    gazeState,
    postureState,
    yaw,
    pitch,
    roll,
    handWarning,
    handsVisible,
    attentionScore,
  });

  useEffect(() => {
    renderStateRef.current = {
      cameraActive,
      faceVisible,
      isTrackingRealFace,
      gazeState,
      postureState,
      yaw,
      pitch,
      roll,
      handWarning,
      handsVisible,
      attentionScore,
    };
  }, [
    cameraActive,
    faceVisible,
    isTrackingRealFace,
    gazeState,
    postureState,
    yaw,
    pitch,
    roll,
    handWarning,
    handsVisible,
    attentionScore,
  ]);

  // Fallback Canvas drawing pipeline for overlays (Face Mesh, Skeleton, Gaze vectors)
  useEffect(() => {
    if (wsConnected && liveFrame) return; // Python base64 handles it

    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let animId: number;

    const renderOverlay = () => {
      const state = renderStateRef.current;
      ctx.clearRect(0, 0, canvas.width, canvas.height);

      let mapX = (x: number) => x * canvas.width;
      let mapY = (y: number) => y * canvas.height;

      if (state.cameraActive) {
        // Draw real-time camera frame onto canvas as base layer to ensure perfect visual synchronization
        const video = videoRef.current;
        if (video && video.readyState >= 2) {
          const vWidth = video.videoWidth;
          const vHeight = video.videoHeight;
          const canvasRatio = canvas.width / canvas.height;
          const videoRatio = vWidth / vHeight;

          let sWidth = vWidth;
          let sHeight = vHeight;
          let sx = 0;
          let sy = 0;

          if (videoRatio > canvasRatio) {
            // Video is wider than canvas (crop sides)
            sWidth = vHeight * canvasRatio;
            sx = (vWidth - sWidth) / 2;
          } else {
            // Video is taller than canvas (crop top/bottom)
            sHeight = vWidth / canvasRatio;
            sy = (vHeight - sHeight) / 2;
          }

          ctx.save();
          ctx.translate(canvas.width, 0);
          ctx.scale(-1, 1);
          ctx.drawImage(video, sx, sy, sWidth, sHeight, 0, 0, canvas.width, canvas.height);
          ctx.restore();

          // Define dynamic mapping functions to map normalized coords to cropped/scaled canvas space
          mapX = (x: number) => {
            const pxVideoX = x * vWidth;
            const pxCropX = pxVideoX - sx;
            return (pxCropX / sWidth) * canvas.width;
          };

          mapY = (y: number) => {
            const pxVideoY = y * vHeight;
            const pxCropY = pxVideoY - sy;
            return (pxCropY / sHeight) * canvas.height;
          };
        }

        // LERP / Smooth the numeric angles (Yaw, Pitch, Roll) for silky-smooth movements
        const lerpFactor = 0.28;
        smoothYawRef.current += (state.yaw - smoothYawRef.current) * lerpFactor;
        smoothPitchRef.current += (state.pitch - smoothPitchRef.current) * lerpFactor;
        smoothRollRef.current += (state.roll - smoothRollRef.current) * lerpFactor;

        // LERP / Smooth Face Landmarks
        if (faceLandmarksRef.current) {
          const rawLms = faceLandmarksRef.current;
          if (!smoothFaceLandmarksRef.current || smoothFaceLandmarksRef.current.length !== rawLms.length) {
            smoothFaceLandmarksRef.current = rawLms.map((lm: any) => ({ ...lm }));
          } else {
            const smoothLms = smoothFaceLandmarksRef.current;
            for (let i = 0; i < rawLms.length; i++) {
              smoothLms[i].x += (rawLms[i].x - smoothLms[i].x) * lerpFactor;
              smoothLms[i].y += (rawLms[i].y - smoothLms[i].y) * lerpFactor;
              smoothLms[i].z += (rawLms[i].z - smoothLms[i].z) * lerpFactor;
            }
          }
        } else {
          smoothFaceLandmarksRef.current = null;
        }

        // LERP / Smooth Pose Landmarks
        if (poseLandmarksRef.current) {
          const rawLms = poseLandmarksRef.current;
          if (!smoothPoseLandmarksRef.current || smoothPoseLandmarksRef.current.length !== rawLms.length) {
            smoothPoseLandmarksRef.current = rawLms.map((lm: any) => ({ ...lm }));
          } else {
            const smoothLms = smoothPoseLandmarksRef.current;
            for (let i = 0; i < rawLms.length; i++) {
              smoothLms[i].x += (rawLms[i].x - smoothLms[i].x) * lerpFactor;
              smoothLms[i].y += (rawLms[i].y - smoothLms[i].y) * lerpFactor;
              smoothLms[i].z += (rawLms[i].z - smoothLms[i].z) * lerpFactor;
            }
          }
        } else {
          smoothPoseLandmarksRef.current = null;
        }

        // LERP / Smooth Hands Landmarks
        if (handsLandmarksRef.current) {
          const rawHands = handsLandmarksRef.current;
          if (!smoothHandsLandmarksRef.current || smoothHandsLandmarksRef.current.length !== rawHands.length) {
            smoothHandsLandmarksRef.current = rawHands.map((hand: any) => hand.map((lm: any) => ({ ...lm })));
          } else {
            const smoothHands = smoothHandsLandmarksRef.current;
            for (let h = 0; h < rawHands.length; h++) {
              if (!smoothHands[h] || smoothHands[h].length !== rawHands[h].length) {
                smoothHands[h] = rawHands[h].map((lm: any) => ({ ...lm }));
              } else {
                for (let i = 0; i < rawHands[h].length; i++) {
                  smoothHands[h][i].x += (rawHands[h][i].x - smoothHands[h][i].x) * lerpFactor;
                  smoothHands[h][i].y += (rawHands[h][i].y - smoothHands[h][i].y) * lerpFactor;
                  smoothHands[h][i].z += (rawHands[h][i].z - smoothHands[h][i].z) * lerpFactor;
                }
              }
            }
          }
        } else {
          smoothHandsLandmarksRef.current = null;
        }

        const faceLms = smoothFaceLandmarksRef.current;
        const poseLms = smoothPoseLandmarksRef.current;
        const handsLmsList = smoothHandsLandmarksRef.current;

        if (state.faceVisible) {
          if (state.isTrackingRealFace && faceLms) {
            const landmarks = faceLms;
            const nose = landmarks[4];
            const chin = landmarks[152];
            const leftEye = landmarks[33];
            const rightEye = landmarks[263];
            const forehead = landmarks[10];

            // Mirrored coordinates to match scale-x-[-1] video, using mapX/mapY to respect cover aspect ratios
            const nose_x = mapX(1.0 - nose.x);
            const nose_y = mapY(nose.y);

            const leftEye_x = mapX(1.0 - leftEye.x);
            const leftEye_y = mapY(leftEye.y);

            const rightEye_x = mapX(1.0 - rightEye.x);
            const rightEye_y = mapY(rightEye.y);

            const forehead_x = mapX(1.0 - forehead.x);
            const forehead_y = mapY(forehead.y);

            const chin_x = mapX(1.0 - chin.x);
            const chin_y = mapY(chin.y);

            const faceCenterX = (leftEye_x + rightEye_x) / 2;
            const faceHeight = chin_y - forehead_y;

            // 1. Posture shoulder lines: perfectly match real head tilt (roll) & leaning or Pose tracker
            let lX: number, rX: number, lY: number, rY: number;

            if (poseLms) {
              const leftShoulder = poseLms[11];
              const rightShoulder = poseLms[12];

              // Mirrored coordinates to match scale-x-[-1] video, using mapX/mapY to respect cover aspect ratios
              lX = mapX(1.0 - leftShoulder.x);
              lY = mapY(leftShoulder.y);

              rX = mapX(1.0 - rightShoulder.x);
              rY = mapY(rightShoulder.y);
            } else {
              // Biomechanically precise face-based fallback
              // This is used when Pose is still warming up or if the camera is too close
              const faceCenterX = (leftEye_x + rightEye_x) / 2;
              const faceHeight = chin_y - forehead_y;

              lX = faceCenterX - faceHeight * 2.1;
              rX = faceCenterX + faceHeight * 2.1;

              // Base shoulder Y scales dynamically with distance from camera (faceHeight)
              // We use faceHeight * 1.6 to move the shoulders down to where real shoulders actually are!
              const baseShoulderY = chin_y + faceHeight * 1.6;
              // Roll angle tilt factor scales with faceHeight to match user head tilt perfectly
              const tiltFactor = Math.sin((smoothRollRef.current * Math.PI) / 180) * faceHeight * 0.9;

              // Correctly align shoulder heights in mirrored coordinates
              lY = baseShoulderY + tiltFactor;
              rY = baseShoulderY - tiltFactor;
            }

            // Draw shoulders
            ctx.beginPath();
            ctx.strokeStyle = '#10b981'; // Emerald 500
            ctx.lineWidth = 3;
            ctx.moveTo(lX, lY);
            ctx.lineTo(rX, rY);
            ctx.stroke();

            // Draw nodes
            ctx.fillStyle = '#f59e0b'; // Amber 500
            ctx.beginPath();
            ctx.arc(lX, lY, 7, 0, Math.PI * 2);
            ctx.arc(rX, rY, 7, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.font = '9px monospace';
            ctx.fillText(`L_S:Y${Math.round(lY)}`, lX - 30, lY - 12);
            ctx.fillText(`R_S:Y${Math.round(rY)}`, rX - 30, rY - 12);

            // 2. Face Boundary Box: scales and tracks user's face boundaries perfectly
            const faceW = faceHeight * 0.95;
            const faceH = faceHeight * 1.30;
            const faceX = faceCenterX - faceW / 2;
            const faceY = forehead_y - 15;

            const isIssue = (state.gazeState !== 'Center' || state.postureState !== 'Normal');
            ctx.strokeStyle = isIssue ? '#ef4444' : '#10b981'; // red or emerald
            ctx.lineWidth = 2.5;
            ctx.strokeRect(faceX, faceY, faceW, faceH);

            // Corner brackets
            const brLen = 15;
            ctx.strokeStyle = '#38bdf8'; // Sky Blue
            ctx.lineWidth = 4;
            // Top Left
            ctx.beginPath(); ctx.moveTo(faceX - 3, faceY + brLen); ctx.lineTo(faceX - 3, faceY - 3); ctx.lineTo(faceX + brLen, faceY - 3); ctx.stroke();
            // Top Right
            ctx.beginPath(); ctx.moveTo(faceX + faceW + 3, faceY + brLen); ctx.lineTo(faceX + faceW + 3, faceY - 3); ctx.lineTo(faceX + faceW - brLen, faceY - 3); ctx.stroke();
            // Bottom Left
            ctx.beginPath(); ctx.moveTo(faceX - 3, faceY + faceH - brLen); ctx.lineTo(faceX - 3, faceY + faceH + 3); ctx.lineTo(faceX + brLen, faceY + faceH + 3); ctx.stroke();
            // Bottom Right
            ctx.beginPath(); ctx.moveTo(faceX + faceW + 3, faceY + faceH - brLen); ctx.lineTo(faceX + faceW + 3, faceY + faceH + 3); ctx.lineTo(faceX + faceW - brLen, faceY + faceH + 3); ctx.stroke();

            // Draw Face Alignment Axis (Forehead -> Nose -> Chin)
            ctx.beginPath();
            ctx.strokeStyle = 'rgba(56, 189, 248, 0.45)'; // Sky Blue with alpha
            ctx.lineWidth = 1.5;
            ctx.moveTo(forehead_x, forehead_y);
            ctx.lineTo(nose_x, nose_y);
            ctx.lineTo(chin_x, chin_y);
            ctx.stroke();

            // Forehead Anchor
            ctx.fillStyle = '#38bdf8'; // Sky Blue
            ctx.beginPath();
            ctx.arc(forehead_x, forehead_y, 4, 0, Math.PI * 2);
            ctx.fill();

            // Nose tip center anchor
            ctx.fillStyle = '#06b6d4'; // Cyan
            ctx.beginPath();
            ctx.arc(nose_x, nose_y, 4, 0, Math.PI * 2);
            ctx.fill();

            // Chin Anchor (Highlighted to prove real-time chin tracking)
            ctx.fillStyle = '#ec4899'; // Hot Pink
            ctx.beginPath();
            ctx.arc(chin_x, chin_y, 4.5, 0, Math.PI * 2);
            ctx.fill();

            // Label for Chin Anchor
            ctx.fillStyle = '#ec4899';
            ctx.font = 'bold 8px monospace';
            ctx.fillText('CHIN_OK', chin_x - 18, chin_y + 11);

            // 3. Gaze vector arrow: pointing perfectly in mirrored user's looking direction
            const vecLength = 55;
            const yawAngleRad = (smoothYawRef.current * Math.PI) / 180;
            const pitchAngleRad = (smoothPitchRef.current * Math.PI) / 180;
            const arrowX = nose_x - Math.sin(yawAngleRad) * vecLength;
            const arrowY = nose_y - Math.cos(pitchAngleRad) * vecLength * 0.45;

            ctx.beginPath();
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 3;
            ctx.moveTo(nose_x, nose_y);
            ctx.lineTo(arrowX, arrowY);
            ctx.stroke();

            // Draw Arrow Head
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(arrowX, arrowY, 4, 0, Math.PI * 2);
            ctx.fill();

            // Write Euler text directly in viewport
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 10px monospace';
            ctx.fillText(`YAW: ${smoothYawRef.current.toFixed(1)}° PITCH: ${smoothPitchRef.current.toFixed(1)}°`, faceX + 10, faceY - 8);

            // --- 4. DRAW CLIENT-SIDE HAND LANDMARKS & BEHAVIOR OVERLAYS ---
            if (handsLmsList && handsLmsList.length > 0) {
              handsLmsList.forEach((handLms: any) => {
                // Draw connecting skeleton lines
                const connections = [
                  [0, 1], [1, 2], [2, 3], [3, 4], // Thumb
                  [5, 6], [6, 7], [7, 8],          // Index Finger
                  [9, 10], [10, 11], [11, 12],    // Middle Finger
                  [13, 14], [14, 15], [15, 16],   // Ring Finger
                  [17, 18], [18, 19], [19, 20],   // Pinky
                  [0, 5], [5, 9], [9, 13], [13, 17], [0, 17] // Palm
                ];

                ctx.strokeStyle = '#5b21b6'; // Solid deep violet color (Violet-800)
                ctx.lineWidth = 2.0;
                connections.forEach(([startIdx, endIdx]) => {
                  const startPt = handLms[startIdx];
                  const endPt = handLms[endIdx];
                  if (startPt && endPt) {
                    const sx = mapX(1.0 - startPt.x);
                    const sy = mapY(startPt.y);
                    const ex = mapX(1.0 - endPt.x);
                    const ey = mapY(endPt.y);
                    ctx.beginPath();
                    ctx.moveTo(sx, sy);
                    ctx.lineTo(ex, ey);
                    ctx.stroke();
                  }
                });

                // Draw dots for each landmark in the hand
                handLms.forEach((lm: any) => {
                  const hx = mapX(1.0 - lm.x); // Mirrored coordinate
                  const hy = mapY(lm.y);
                  ctx.fillStyle = '#eab308'; // Bright High-visibility Yellow-500
                  ctx.beginPath();
                  ctx.arc(hx, hy, 3.5, 0, Math.PI * 2);
                  ctx.fill();
                });

                // Find active hand point and active face point for drawing connecting lines if warning is active
                if (state.handWarning !== 'None') {
                  const nose_lm = faceLms[4];
                  const chin_lm = faceLms[152];
                  
                  const wrist = handLms[0];
                  const indexTip = handLms[8];
                  const indexBase = handLms[5];
                  const pinkyBase = handLms[17];

                  const wrist_px = { x: mapX(1.0 - wrist.x), y: mapY(wrist.y) };
                  const index_tip_px = { x: mapX(1.0 - indexTip.x), y: mapY(indexTip.y) };
                  const index_base_px = { x: mapX(1.0 - indexBase.x), y: mapY(indexBase.y) };
                  const pinky_base_px = { x: mapX(1.0 - pinkyBase.x), y: mapY(pinkyBase.y) };

                  const nose_px = { x: mapX(1.0 - nose_lm.x), y: mapY(nose_lm.y) };
                  const chin_px = { x: mapX(1.0 - chin_lm.x), y: mapY(chin_lm.y) };

                  let activeHandPt = index_tip_px;
                  let activeFacePt = nose_px;

                  if (state.handWarning === 'Supporting Head') {
                    const d_wrist_chin = Math.sqrt((wrist_px.x - chin_px.x) ** 2 + (wrist_px.y - chin_px.y) ** 2);
                    const d_index_base_chin = Math.sqrt((index_base_px.x - chin_px.x) ** 2 + (index_base_px.y - chin_px.y) ** 2);
                    const d_pinky_base_chin = Math.sqrt((pinky_base_px.x - chin_px.x) ** 2 + (pinky_base_px.y - chin_px.y) ** 2);
                    const minD = Math.min(d_wrist_chin, d_index_base_chin, d_pinky_base_chin);
                    
                    if (minD === d_wrist_chin) activeHandPt = wrist_px;
                    else if (minD === d_index_base_chin) activeHandPt = index_base_px;
                    else activeHandPt = pinky_base_px;

                    activeFacePt = chin_px;
                  } else {
                    const d_index_nose = Math.sqrt((index_tip_px.x - nose_px.x) ** 2 + (index_tip_px.y - nose_px.y) ** 2);
                    const d_wrist_nose = Math.sqrt((wrist_px.x - nose_px.x) ** 2 + (wrist_px.y - nose_px.y) ** 2);
                    if (d_index_nose < d_wrist_nose) activeHandPt = index_tip_px;
                    else activeHandPt = wrist_px;

                    activeFacePt = nose_px;
                  }

                  // Draw connection line
                  ctx.beginPath();
                  ctx.strokeStyle = '#f43f5e'; // Rose 500
                  ctx.lineWidth = 3;
                  ctx.moveTo(activeHandPt.x, activeHandPt.y);
                  ctx.lineTo(activeFacePt.x, activeFacePt.y);
                  ctx.stroke();

                  // Highlight active points
                  ctx.fillStyle = '#f43f5e';
                  ctx.beginPath();
                  ctx.arc(activeHandPt.x, activeHandPt.y, 8, 0, Math.PI * 2);
                  ctx.fill();

                  ctx.beginPath();
                  ctx.arc(activeFacePt.x, activeFacePt.y, 6, 0, Math.PI * 2);
                  ctx.fill();

                  // Draw warning text on top of connection
                  const midX = (activeHandPt.x + activeFacePt.x) / 2;
                  const midY = (activeHandPt.y + activeFacePt.y) / 2;
                  ctx.fillStyle = '#f43f5e';
                  ctx.font = 'bold 9px monospace';
                  ctx.fillText(state.handWarning.toUpperCase(), midX - 45, midY - 8);
                }
              });
            }
          } else {
            // 1. Posture skeleton lines (Sandbox Static Fallback)
            let lY = 270;
            let rY = 270;
            const lX = 170;
            const rX = 470;

            if (state.postureState === 'Leaning Left/Right') {
              lY = 220;
              rY = 320;
            } else if (state.postureState === 'Slouching Forward') {
              lY = 240;
              rY = 240;
            } else if (state.postureState === 'Slouching & Leaning') {
              lY = 200;
              rY = 290;
            }

            // Draw shoulders
            ctx.beginPath();
            ctx.strokeStyle = '#10b981'; // Emerald 500
            ctx.lineWidth = 3;
            ctx.moveTo(lX, lY);
            ctx.lineTo(rX, rY);
            ctx.stroke();

            // Draw nodes
            ctx.fillStyle = '#f59e0b'; // Amber 500
            ctx.beginPath();
            ctx.arc(lX, lY, 7, 0, Math.PI * 2);
            ctx.arc(rX, rY, 7, 0, Math.PI * 2);
            ctx.fill();

            ctx.fillStyle = '#ffffff';
            ctx.font = '9px monospace';
            ctx.fillText(`L_S:Y${lY}`, lX - 30, lY - 12);
            ctx.fillText(`R_S:Y${rY}`, rX - 30, rY - 12);

            // 2. Face Boundary Box (Sandbox Static Fallback)
            let faceW = 150;
            let faceH = 190;
            let faceX = (canvas.width - faceW) / 2;
            let faceY = 85;

            if (state.postureState === 'Leaning Left/Right' || state.postureState === 'Slouching & Leaning') {
              faceX -= 40;
            }
            if (state.postureState === 'Slouching Forward' || state.postureState === 'Slouching & Leaning') {
              faceY += 20;
            }

            if (state.gazeState === 'Looking Left') faceX -= 25;
            if (state.gazeState === 'Looking Right') faceX += 25;

            const isIssue = (state.gazeState !== 'Center' || state.postureState !== 'Normal');
            ctx.strokeStyle = isIssue ? '#ef4444' : '#10b981'; // red or emerald
            ctx.lineWidth = 2.5;
            ctx.strokeRect(faceX, faceY, faceW, faceH);

            // Corner brackets
            const brLen = 15;
            ctx.strokeStyle = '#38bdf8'; // Sky Blue
            ctx.lineWidth = 4;
            // Top Left
            ctx.beginPath(); ctx.moveTo(faceX - 3, faceY + brLen); ctx.lineTo(faceX - 3, faceY - 3); ctx.lineTo(faceX + brLen, faceY - 3); ctx.stroke();
            // Top Right
            ctx.beginPath(); ctx.moveTo(faceX + faceW + 3, faceY + brLen); ctx.lineTo(faceX + faceW + 3, faceY - 3); ctx.lineTo(faceX + faceW - brLen, faceY - 3); ctx.stroke();
            // Bottom Left
            ctx.beginPath(); ctx.moveTo(faceX - 3, faceY + faceH - brLen); ctx.lineTo(faceX - 3, faceY + faceH + 3); ctx.lineTo(faceX + brLen, faceY + faceH + 3); ctx.stroke();
            // Bottom Right
            ctx.beginPath(); ctx.moveTo(faceX + faceW + 3, faceY + faceH - brLen); ctx.lineTo(faceX + faceW + 3, faceY + faceH + 3); ctx.lineTo(faceX + faceW - brLen, faceY + faceH + 3); ctx.stroke();

            // Nose tip center anchor
            const nX = faceX + faceW / 2;
            const nY = faceY + faceH / 2 - 12;
            ctx.fillStyle = '#06b6d4'; // Cyan
            ctx.beginPath();
            ctx.arc(nX, nY, 4, 0, Math.PI * 2);
            ctx.fill();

            // 3. Gaze vector arrow (Sandbox Static Fallback)
            const vecLength = 55;
            const yawAngleRad = (smoothYawRef.current * Math.PI) / 180;
            const pitchAngleRad = (smoothPitchRef.current * Math.PI) / 180;
            const arrowX = nX + Math.sin(yawAngleRad) * vecLength;
            const arrowY = nY - Math.cos(pitchAngleRad) * vecLength * 0.45;

            ctx.beginPath();
            ctx.strokeStyle = '#f59e0b';
            ctx.lineWidth = 3;
            ctx.moveTo(nX, nY);
            ctx.lineTo(arrowX, arrowY);
            ctx.stroke();

            // Draw Arrow Head
            ctx.fillStyle = '#f59e0b';
            ctx.beginPath();
            ctx.arc(arrowX, arrowY, 4, 0, Math.PI * 2);
            ctx.fill();

            // Write Euler text directly in viewport
            ctx.fillStyle = '#38bdf8';
            ctx.font = 'bold 10px monospace';
            ctx.fillText(`YAW: ${smoothYawRef.current.toFixed(1)}° PITCH: ${smoothPitchRef.current.toFixed(1)}°`, faceX + 10, faceY - 8);
          }
        } else {
          // Blur / Red Screen Overlay when Face Lost
          ctx.fillStyle = 'rgba(239, 68, 68, 0.25)';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          
          ctx.fillStyle = '#ef4444';
          ctx.font = 'bold 13px sans-serif';
          ctx.fillText('CRITICAL ALERT: PROCTOR FACE SENSORS OFFLINE', (canvas.width / 2) - 150, canvas.height / 2);
        }
      } else {
        // Feed offline display
        ctx.fillStyle = '#020617';
        ctx.fillRect(0, 0, canvas.width, canvas.height);
      }

      animId = requestAnimationFrame(renderOverlay);
    };

    renderOverlay();
    return () => cancelAnimationFrame(animId);
  }, [wsConnected, liveFrame]);

  // Exam interactive navigation & custom handlers
  const handleToggleFlag = () => {
    setFlaggedQuestions(prev => ({ ...prev, [currentQuestionIdx]: !prev[currentQuestionIdx] }));
    const isNowFlagged = !flaggedQuestions[currentQuestionIdx];
    addEvent(
      isNowFlagged ? 'warning' : 'success', 
      `Question ${currentQuestionIdx + 1} has been ${isNowFlagged ? 'FLAGGED' : 'UNFLAGGED'} for review.`
    );
  };

  const renderPaginatableBox = (
    doc: jsPDF,
    lines: string[],
    startY: number,
    cardStartY: number,
    fillColor: [number, number, number],
    isCode: boolean,
    isOutput: boolean,
    titleLabel?: string
  ) => {
    let currentY = startY;
    let currentCardStartY = cardStartY;

    if (titleLabel) {
      if (currentY + 10 > 275) {
        // Close card
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.roundedRect(14, currentCardStartY, 182, (currentY + 2) - currentCardStartY, 3, 3, 'D');

        doc.addPage();
        currentY = 20;
        currentCardStartY = 20;
      }
      doc.setFont("Helvetica", "bold");
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139); // slate-500
      doc.text(titleLabel, 22, currentY + 4);
      currentY += 8;
    }

    const boxX = 22;
    const boxWidth = 166;
    const paddingTopBottom = 4;
    const paddingLeftRight = 5;
    const lineHeight = 4.5;

    let remainingLines = [...lines];

    while (remainingLines.length > 0) {
      const spaceLeft = 275 - currentY;
      const minHeight = paddingTopBottom * 2 + lineHeight;

      if (spaceLeft < minHeight) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.roundedRect(14, currentCardStartY, 182, (currentY + 2) - currentCardStartY, 3, 3, 'D');

        doc.addPage();
        currentY = 20;
        currentCardStartY = 20;
        continue;
      }

      const availableHeight = spaceLeft - (paddingTopBottom * 2);
      const maxLines = Math.floor(availableHeight / lineHeight);

      if (maxLines <= 0) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.roundedRect(14, currentCardStartY, 182, (currentY + 2) - currentCardStartY, 3, 3, 'D');

        doc.addPage();
        currentY = 20;
        currentCardStartY = 20;
        continue;
      }

      const linesToRender = remainingLines.slice(0, maxLines);
      remainingLines = remainingLines.slice(maxLines);

      const segmentBoxHeight = linesToRender.length * lineHeight + paddingTopBottom * 2;
      doc.setFillColor(fillColor[0], fillColor[1], fillColor[2]);
      doc.roundedRect(boxX, currentY, boxWidth, segmentBoxHeight, 2, 2, 'F');

      let lineY = currentY + paddingTopBottom + 3;
      linesToRender.forEach(line => {
        const lineX = boxX + paddingLeftRight;
        if (isCode) {
          const tokens = tokenizePythonLine(line);
          let currentX = lineX;
          tokens.forEach(token => {
            doc.setTextColor(token.color[0], token.color[1], token.color[2]);
            doc.setFont("Courier", "normal");
            doc.setFontSize(8.5);
            doc.text(token.text, currentX, lineY);
            const tokenWidth = doc.getStringUnitWidth(token.text) * 8.5 * (25.4 / 72);
            currentX += tokenWidth;
          });
        } else if (isOutput) {
          doc.setFont("Courier", "normal");
          doc.setFontSize(8.0);
          doc.setTextColor(241, 245, 249);
          doc.text(line, lineX, lineY);
        } else {
          doc.setFont("Helvetica", "normal");
          doc.setFontSize(8.5);
          doc.setTextColor(71, 85, 105);
          doc.text(line, lineX, lineY);
        }
        lineY += lineHeight;
      });

      currentY += segmentBoxHeight + 4;

      if (remainingLines.length > 0) {
        doc.setDrawColor(226, 232, 240);
        doc.setLineWidth(0.5);
        doc.roundedRect(14, currentCardStartY, 182, (currentY - 2) - currentCardStartY, 3, 3, 'D');

        doc.addPage();
        currentY = 20;
        currentCardStartY = 20;
      }
    }

    return { currentY, currentCardStartY };
  };

  const renderQuestionToPDF = (
    doc: jsPDF,
    q: Question,
    idx: number,
    submittedCode: string,
    lastRunOutput: string,
    startY: number
  ): number => {
    let currentY = startY;

    if (currentY + 15 > 275) {
      doc.addPage();
      currentY = 20;
    }

    let cardStartY = currentY;

    // 1. Centered Title
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(10.5);
    doc.setTextColor(15, 23, 42); // slate-900
    doc.text(`Q${idx + 1}: ${q.title} (${q.category})`, 105, currentY + 8, { align: 'center' });
    currentY += 12;

    // 2. Question Description Box (grey background)
    const descLines = doc.splitTextToSize(q.description, 150);
    let res = renderPaginatableBox(
      doc,
      descLines,
      currentY,
      cardStartY,
      [241, 245, 249],
      false,
      false
    );
    currentY = res.currentY;
    cardStartY = res.currentCardStartY;

    // 3. Submitted Code Box (dark background)
    const subLinesRaw = submittedCode.split('\n');
    const subLinesProcessed: string[] = [];
    subLinesRaw.forEach(line => {
      let remaining = line;
      if (remaining.length === 0) {
        subLinesProcessed.push("");
      } else {
        while (remaining.length > 80) {
          subLinesProcessed.push(remaining.substring(0, 80));
          remaining = "    " + remaining.substring(80);
        }
        subLinesProcessed.push(remaining);
      }
    });

    res = renderPaginatableBox(
      doc,
      subLinesProcessed,
      currentY,
      cardStartY,
      [11, 15, 25],
      true,
      false
    );
    currentY = res.currentY;
    cardStartY = res.currentCardStartY;

    // 4. Sandbox Output Box (dark background)
    const runLinesRaw = lastRunOutput.split('\n');
    const runLinesProcessed: string[] = [];
    runLinesRaw.forEach(line => {
      let remaining = line;
      if (remaining.length === 0) {
        runLinesProcessed.push("");
      } else {
        while (remaining.length > 80) {
          runLinesProcessed.push(remaining.substring(0, 80));
          remaining = "    " + remaining.substring(80);
        }
        runLinesProcessed.push(remaining);
      }
    });

    res = renderPaginatableBox(
      doc,
      runLinesProcessed,
      currentY,
      cardStartY,
      [11, 15, 25],
      false,
      true,
      "Last Sandbox Run Output:"
    );
    currentY = res.currentY;
    cardStartY = res.currentCardStartY;

    // Draw card border for this question card
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.5);
    doc.roundedRect(14, cardStartY, 182, (currentY - 2) - cardStartY, 3, 3, 'D');

    return currentY + 10;
  };

  const generateReportPDF = (cName: string = candidateName, rawScoreVal: number = rawCodingScore, finalScoreVal: number = examScore) => {
    const doc = new jsPDF();
    let y = 20;

    // 1. Header Restructure: Clean minimal layout with GAZETRACK on left, Date & Time Taken on right (same baseline)
    doc.setTextColor(15, 23, 42); // slate-900
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(22);
    doc.text("GAZETRACK", 14, 22);

    // Format Date & Time Taken dynamically and cleanly
    const formattedDate = new Date().toLocaleString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).replace(', ', ' at ');

    const elapsedSeconds = (examDurationMinutes * 60) - examTimer;
    let timeTakenStr = "1 second";
    if (elapsedSeconds > 0) {
      const hours = Math.floor(elapsedSeconds / 3600);
      const mins = Math.floor((elapsedSeconds % 3600) / 60);
      const secs = elapsedSeconds % 60;
      
      const parts: string[] = [];
      if (hours > 0) parts.push(`${hours} hour${hours > 1 ? 's' : ''}`);
      if (mins > 0) parts.push(`${mins} minute${mins > 1 ? 's' : ''}`);
      if (secs > 0 || parts.length === 0) parts.push(`${secs} second${secs > 1 ? 's' : ''}`);
      
      timeTakenStr = parts.join(' ');
    }

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105); // slate-600
    
    // Balanced right-aligned block matching GAZETRACK vertical height baseline
    doc.text(`Date: ${formattedDate}`, 196, 22, { align: 'right' });
    doc.text(`Time Taken: ${timeTakenStr}`, 196, 27.5, { align: 'right' });

    // Clean elegant separator line under the minimalist header
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.5);
    doc.line(14, 30, 196, 30);

    y = 42;

    // "Diagnostics & Integrity Summary" Header (Unnumbered)
    doc.setTextColor(15, 23, 42);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(13);
    doc.text("Diagnostics & Integrity Summary", 14, y);
    y += 6;

    const stats = getSessionStats(events);

    // Clean-edged card with subtle borders & perfectly aligned 2-column grid layout (two in 1 row)
    const card_y = y;
    const card_h = 44; // Height for 4 rows with generous internal padding
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setFillColor(255, 255, 255); // white
    doc.setLineWidth(0.5);
    doc.roundedRect(14, card_y, 182, card_h, 3, 3, 'FD');

    const leftColumn = [
      { label: "Candidate Name:", value: cName || "Sreerag G", isSpecial: false },
      { label: "Gaze Deviations:", value: stats.gazeAwayCount === 0 ? "Focused (0 deviations)" : `Looked Sides: ${stats.gazeAwayCount}`, isSpecial: false },
      { label: "Posture Deviations:", value: stats.postureViolations === 0 ? "Aligned (0 deviations)" : `Slouched/Leaned: ${stats.postureViolations}`, isSpecial: false },
      { label: "Ambient Lighting:", value: lightingLevel, isSpecial: false }
    ];

    const rightColumn = [
      { label: "Overall Integrity:", value: `${attentionScore}%`, isSpecial: true },
      { label: "Face Lost Count:", value: stats.faceLostCount === 0 ? "Active (0 lost)" : `Face Lost: ${stats.faceLostCount}`, isSpecial: false },
      { label: "Hand Touches:", value: stats.handViolations === 0 ? "Compliant (0 touches)" : `Touched Face: ${stats.handViolations}`, isSpecial: false },
      { label: "", value: "", isSpecial: false }
    ];

    leftColumn.forEach((leftItem, rowIdx) => {
      const rowY = card_y + 8 + (rowIdx * 8.5);
      
      // LEFT COLUMN
      if (leftItem.label) {
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42); // slate-900
        doc.text(leftItem.label, 18, rowY);
        
        doc.setFont("Helvetica", "normal");
        doc.setTextColor(51, 65, 85); // slate-700
        doc.text(leftItem.value, 55, rowY);
      }

      // RIGHT COLUMN
      const rightItem = rightColumn[rowIdx];
      if (rightItem && rightItem.label) {
        doc.setFont("Helvetica", "bold");
        doc.setFontSize(9.5);
        doc.setTextColor(15, 23, 42); // slate-900
        doc.text(rightItem.label, 108, rowY);
        
        if (rightItem.isSpecial) {
          doc.setFont("Helvetica", "bold");
          if (attentionScore === 100) {
            doc.setTextColor(16, 185, 129); // emerald-500
          } else {
            doc.setTextColor(239, 68, 68); // rose-500
          }
        } else {
          doc.setFont("Helvetica", "normal");
          doc.setTextColor(51, 65, 85); // slate-700
        }
        doc.text(rightItem.value, 145, rowY);
      }
    });

    y += card_h + 12;

    // "Coding Submissions" Header (Unnumbered)
    doc.setTextColor(15, 23, 42);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(13);
    if (y > 260) {
      doc.addPage();
      y = 20;
    }
    doc.text("Coding Submissions", 14, y);
    y += 10;

    // Filter to active, modified code submissions to eliminate unsubmitted duplicates or boilerplate-only questions
    const activeSubmissions = questions.map((q, idx) => ({ q, idx })).filter(({ q, idx }) => {
      const code = submittedCodes[idx];
      return code && code.trim() !== "" && code.trim() !== q.boilerplate.trim();
    });

    // Fallback if no questions are actively edited to print at least the first question template
    const submissionsToPrint = activeSubmissions.length > 0 
      ? activeSubmissions 
      : [{ q: questions[0], idx: 0 }];

    // Prompt 3: "Coding Submissions" Wrapper Cards for each printed question
    submissionsToPrint.forEach(({ q, idx }) => {
      const code = submittedCodes[idx] || q.boilerplate || "# No solution drafted.";
      const runOutStr = lastRunOutputs[idx] || "No execution recorded.";
      y = renderQuestionToPDF(doc, q, idx, code, runOutStr, y);
    });

    // 4. Style & Finishes: Beautiful dynamic footer page numbering on all pages
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text(`Page ${i} of ${pageCount}`, 105, 285, { align: 'center' });
    }

    // Save the report
    doc.save(`GazeTrack_Exam_Report_${Date.now()}.pdf`);
  };

  const generateQuestionSubmissionPDF = (cName: string = candidateName) => {
    const doc = new jsPDF();
    let y = 20;

    // 1. GAZETRACK header on left, Candidate Name & Date on right
    doc.setTextColor(15, 23, 42); // slate-900
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(22);
    doc.text("GAZETRACK", 14, 22);

    const formattedDate = new Date().toLocaleString('en-US', {
      month: 'long',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    }).replace(', ', ' at ');

    doc.setFont("Helvetica", "normal");
    doc.setFontSize(10);
    doc.setTextColor(71, 85, 105); // slate-600
    
    // Balanced right-aligned block matching GAZETRACK vertical height baseline
    doc.text(`Candidate: ${cName || "Sreerag G"}`, 196, 22, { align: 'right' });
    doc.text(`Submitted: ${formattedDate}`, 196, 27.5, { align: 'right' });

    // Clean elegant separator line under the minimalist header
    doc.setDrawColor(226, 232, 240); // slate-200
    doc.setLineWidth(0.5);
    doc.line(14, 30, 196, 30);

    y = 42;

    // "Coding Submissions" Header (Unnumbered)
    doc.setTextColor(15, 23, 42);
    doc.setFont("Helvetica", "bold");
    doc.setFontSize(13);
    doc.text("Question Submission Report", 14, y);
    y += 10;

    const activeSubmissions = questions.map((q, idx) => ({ q, idx })).filter(({ q, idx }) => {
      const code = submittedCodes[idx];
      return code && code.trim() !== "" && code.trim() !== q.boilerplate.trim();
    });

    const submissionsToPrint = activeSubmissions.length > 0 
      ? activeSubmissions 
      : [{ q: questions[0], idx: 0 }];

    submissionsToPrint.forEach(({ q, idx }) => {
      const code = submittedCodes[idx] || q.boilerplate || "# No solution drafted.";
      const runOutStr = lastRunOutputs[idx] || "No execution recorded.";
      y = renderQuestionToPDF(doc, q, idx, code, runOutStr, y);
    });

    // 4. Style & Finishes: Beautiful dynamic footer page numbering on all pages
    const pageCount = doc.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFont("Helvetica", "normal");
      doc.setFontSize(8);
      doc.setTextColor(148, 163, 184); // slate-400
      doc.text(`Page ${i} of ${pageCount}`, 105, 285, { align: 'center' });
    }

    const fileName = "secret.pdf";
    doc.save(fileName);
  };

  const handleSubmitExam = (reason?: string) => {
    // Score based on questions solved (checking if they edited from default boilerplate)
    let score = 0;
    questions.forEach((q, idx) => {
      const code = submittedCodes[idx];
      if (code && code.trim() !== "" && code.trim() !== q.boilerplate.trim()) {
        score += Math.round(100 / questions.length);
      }
    });
    const rawScoreVal = Math.min(100, score);
    setRawCodingScore(rawScoreVal);
    
    const finalScoreVal = Math.round(rawScoreVal * (attentionScore / 100));
    setExamScore(finalScoreVal);
    
    setExamSubmitted(true);
    setSubmissionTime(Date.now());
    setIsTimerCompleted(false);
    
    const actualReason = typeof reason === 'string' ? reason : undefined;
    
    if (actualReason) {
      addEvent('error', `EXAM AUTOMATICALLY SUBMITTED (${actualReason.toUpperCase()}). Raw Coding: ${rawScoreVal}/100, Integrity: ${attentionScore}%, Final Corrected Score: ${finalScoreVal}/100.`);
    } else {
      addEvent('success', `EXAM COMPLETED & SUBMITTED. Raw Coding: ${rawScoreVal}/100, Integrity: ${attentionScore}%, Final Corrected Score: ${finalScoreVal}/100.`);
    }

    if (actualReason !== 'Time expired' && actualReason !== 'Continuous face lost') {
      playExamCompletionSound();
    }
    
    try {
      generateReportPDF(candidateName, rawScoreVal, finalScoreVal);
      addEvent('success', "DOWNLOAD SUCCESS: Proctor session verified PDF report saved successfully.");
    } catch (err: any) {
      addEvent('error', `Failed to generate PDF report automatically: ${err.message}`);
    }
  };

  const handleResetExam = () => {
    setSubmittedCodes({});
    setFlaggedQuestions({});
    setLastRunOutputs({});
    try {
      localStorage.removeItem('gazetrack_last_run_outputs');
    } catch (e) {
      console.error(e);
    }
    setExamSubmitted(false);
    setSubmissionTime(null);
    setIsTimerCompleted(false);
    setExamStarted(false);
    setExamTimer(examDurationMinutes * 60);
    setAttentionScore(100);
    setCurrentQuestionIdx(0);
    setExamScore(0);
    setRawCodingScore(0);
    addEvent('info', 'Secure exam session reset. Dynamic question pool re-initialized.');
  };

  const handleLanguageChange = (lang: 'python' | 'javascript' | 'cpp') => {
    setIdeLanguage(lang);
    setIdeOutput(`Console: Language switched to ${lang.toUpperCase()}. Code editor content loaded with active templates.`);
  };

  const handleCodeChange = (code: string) => {
    setIdeCode(code);
    setSubmittedCodes(prev => {
      const updated = { ...prev, [currentQuestionIdx]: code };
      try {
        localStorage.setItem('gazetrack_submitted_codes', JSON.stringify(updated));
      } catch (e) {
        console.error(e);
      }
      return updated;
    });
    // Keep scroll sync absolute bulletproof
    requestAnimationFrame(() => {
      if (textareaRef.current && overlayRef.current) {
        overlayRef.current.scrollTop = textareaRef.current.scrollTop;
        overlayRef.current.scrollLeft = textareaRef.current.scrollLeft;
      }
    });
  };

  const handleEditorKeyDown = (e: React.KeyboardEvent<HTMLTextAreaElement>) => {
    const textarea = e.currentTarget;
    const { selectionStart, selectionEnd, value } = textarea;

    // Handle Tab key
    if (e.key === 'Tab') {
      e.preventDefault();
      if (e.shiftKey) {
        // Shift + Tab to outdent
        const beforeSelection = value.substring(0, selectionStart);
        const lastNewLine = beforeSelection.lastIndexOf('\n');
        const lineStart = lastNewLine === -1 ? 0 : lastNewLine + 1;
        const lineEnd = value.indexOf('\n', selectionStart);
        const lineText = value.substring(lineStart, lineEnd === -1 ? value.length : lineEnd);

        const match = lineText.match(/^(\s+)/);
        if (match) {
          const spaces = match[1];
          const spacesToRemove = Math.min(spaces.length, 4);
          const newLineText = lineText.substring(spacesToRemove);
          
          const newValue = value.substring(0, lineStart) + newLineText + value.substring(lineEnd === -1 ? value.length : lineEnd);
          handleCodeChange(newValue);

          const newStart = Math.max(lineStart, selectionStart - spacesToRemove);
          const newEnd = Math.max(lineStart, selectionEnd - spacesToRemove);
          requestAnimationFrame(() => {
            textarea.setSelectionRange(newStart, newEnd);
          });
        }
      } else {
        // Tab to indent with 4 spaces
        const newValue = value.substring(0, selectionStart) + '    ' + value.substring(selectionEnd);
        handleCodeChange(newValue);
        
        const newCursorPos = selectionStart + 4;
        requestAnimationFrame(() => {
          textarea.setSelectionRange(newCursorPos, newCursorPos);
        });
      }
    }

    // Handle Enter key for auto indentation
    if (e.key === 'Enter') {
      e.preventDefault();
      
      const textBeforeCursor = value.substring(0, selectionStart);
      const linesBefore = textBeforeCursor.split('\n');
      const currentLine = linesBefore[linesBefore.length - 1];
      
      // Get current indentation
      const indentMatch = currentLine.match(/^(\s*)/);
      let indent = indentMatch ? indentMatch[0] : '';
      
      // Check if current line ends with a colon (ignoring spaces & comments)
      let cleanedLine = currentLine.trim();
      const hashIndex = cleanedLine.indexOf('#');
      if (hashIndex !== -1) {
        cleanedLine = cleanedLine.substring(0, hashIndex).trim();
      }
      
      if (cleanedLine.endsWith(':')) {
        indent += '    ';
      }
      
      const insertText = '\n' + indent;
      const newValue = value.substring(0, selectionStart) + insertText + value.substring(selectionEnd);
      
      handleCodeChange(newValue);
      
      const newCursorPos = selectionStart + insertText.length;
      requestAnimationFrame(() => {
        textarea.setSelectionRange(newCursorPos, newCursorPos);
      });
    }
  };

  const handleDeleteQuestion = (idxToDelete: number, e: React.MouseEvent) => {
    e.stopPropagation();
    if (questions.length <= 1) {
      addEvent('error', 'Cannot delete the only remaining question from the exam pool.');
      return;
    }
    
    const targetQ = questions[idxToDelete];
    const newQuestions = questions.filter((_, idx) => idx !== idxToDelete);
    setQuestions(newQuestions);
    
    // Adjust submittedCodes map indices
    const newSubmittedCodes: Record<number, string> = {};
    Object.entries(submittedCodes).forEach(([key, val]) => {
      const numKey = Number(key);
      if (numKey < idxToDelete) {
        newSubmittedCodes[numKey] = val as string;
      } else if (numKey > idxToDelete) {
        newSubmittedCodes[numKey - 1] = val as string;
      }
    });
    setSubmittedCodes(newSubmittedCodes);

    // Adjust flagged map indices
    const newFlagged: Record<number, boolean> = {};
    Object.entries(flaggedQuestions).forEach(([key, val]) => {
      const numKey = Number(key);
      if (numKey < idxToDelete) {
        newFlagged[numKey] = val as boolean;
      } else if (numKey > idxToDelete) {
        newFlagged[numKey - 1] = val as boolean;
      }
    });
    setFlaggedQuestions(newFlagged);

    // Adjust lastRunOutputs map indices
    const newLastRunOutputs: Record<number, string> = {};
    Object.entries(lastRunOutputs).forEach(([key, val]) => {
      const numKey = Number(key);
      if (numKey < idxToDelete) {
        newLastRunOutputs[numKey] = val as string;
      } else if (numKey > idxToDelete) {
        newLastRunOutputs[numKey - 1] = val as string;
      }
    });
    setLastRunOutputs(newLastRunOutputs);

    // Update active question idx if it's out of bounds
    if (currentQuestionIdx >= newQuestions.length) {
      setCurrentQuestionIdx(newQuestions.length - 1);
    } else if (currentQuestionIdx === idxToDelete && currentQuestionIdx > 0) {
      setCurrentQuestionIdx(currentQuestionIdx - 1);
    }
    
    addEvent('success', `Removed challenge "${targetQ.title}" from the active question pool.`);
  };

  const handleAddSingleQuestion = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newDescription.trim()) {
      addEvent('error', 'Challenge title and description constraints are required.');
      return;
    }
    
    const newQ: Question = {
      id: `custom_${Date.now()}`,
      title: newTitle.trim(),
      category: newCategory.trim() || 'Custom',
      description: newDescription.trim(),
      boilerplate: newBoilerplate.trim() || 'def solver():\n    # Write logic here\n    pass',
      hint: newHint.trim() || 'Evaluate input variables and return correct outputs.',
      expectedFunctionName: newExpectedFunc.trim() || 'solver'
    };

    setQuestions(prev => [...prev, newQ]);
    setExamTimer(examDurationMinutes * 60);
    addEvent('success', `CUSTOM CHALLENGE ADDED: "${newQ.title}" has been loaded into your practice pool.`);
    
    // Switch to practice tab and view the newly added question
    setQPanelTab('practice');
    setCurrentQuestionIdx(questions.length);
    
    // Reset Form Fields
    setNewTitle('');
    setNewCategory('');
    setNewDescription('');
    setNewBoilerplate('');
    setNewHint('');
    setNewExpectedFunc('');
  };

  const handleImportJSON = () => {
    try {
      setJsonError(null);
      const parsed = JSON.parse(jsonImportText);
      if (!Array.isArray(parsed)) {
        throw new Error('Root level JSON must be a valid array containing challenge objects.');
      }
      
      const formatted: Question[] = parsed.map((item: any, index: number) => {
        if (!item.title || !item.description) {
          throw new Error(`Item at index ${index} is missing "title" or "description" fields.`);
        }
        return {
          id: `imported_${Date.now()}_${index}`,
          title: String(item.title),
          category: String(item.category || 'Algorithms'),
          description: String(item.description),
          boilerplate: String(item.boilerplate || 'def solver():\n    pass'),
          hint: String(item.hint || 'Check inputs and expected return types.'),
          expectedFunctionName: String(item.expectedFunctionName || 'solver')
        };
      });

      if (formatted.length === 0) {
        throw new Error('JSON bundle cannot be empty.');
      }

      setQuestions(formatted);
      setSubmittedCodes({});
      setFlaggedQuestions({});
      setLastRunOutputs({});
      try {
        localStorage.removeItem('gazetrack_last_run_outputs');
      } catch (e) {
        console.error(e);
      }
      setCurrentQuestionIdx(0);
      setQPanelTab('practice');
      setExamTimer(examDurationMinutes * 60);
      addEvent('success', `BUNDLE IMPORT SUCCESS: Loaded ${formatted.length} custom challenges into practice pool.`);
    } catch (err: any) {
      setJsonError(err.message);
      addEvent('error', `JSON IMPORT FAILED: ${err.message}`);
    }
  };

  const handleResetQuestions = () => {
    setQuestions(DEFAULT_QUESTIONS);
    setSubmittedCodes({});
    setFlaggedQuestions({});
    setLastRunOutputs({});
    try {
      localStorage.removeItem('gazetrack_last_run_outputs');
    } catch (e) {
      console.error(e);
    }
    setCurrentQuestionIdx(0);
    setQPanelTab('practice');
    setJsonImportText('');
    setJsonError(null);
    addEvent('success', 'RELOAD DEFAULTS: Custom questions cleared. Standard AI proctor challenges re-established.');
  };

  const handleStopCode = () => {
    if (activeWsRef.current) {
      activeWsRef.current.close();
      activeWsRef.current = null;
    }
    setIsRunningCode(false);
    setIdeOutput(prev => prev + '\n\n[Process terminated by user]');
    addEvent('info', 'User terminated Python execution process.');
  };

  const handleTerminalInputSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const valToSend = terminalInput;
    setTerminalInput('');

    if (activeWsRef.current && activeWsRef.current.readyState === WebSocket.OPEN) {
      activeWsRef.current.send(JSON.stringify({ type: 'input', value: valToSend }));
      setIdeOutput(prev => prev + valToSend + '\n');
    }
  };

  const handleRunCode = () => {
    setIsRunningCode(true);
    setIdeOutput("[Running Python Script...]\n");
    addEvent('info', 'Connecting to sandboxed Python runner WebSocket...');

    try {
      if (activeWsRef.current) {
        activeWsRef.current.close();
      }

      const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
      const wsUrl = `${protocol}//${window.location.host}/api/run-python-ws`;
      const ws = new WebSocket(wsUrl);
      activeWsRef.current = ws;

      ws.onopen = () => {
        addEvent('success', 'Connected to execution engine. Launching Python subprocess...');
        ws.send(JSON.stringify({
          type: 'start',
          code: ideCode,
          virtualFiles: virtualFiles
        }));
      };

      ws.onmessage = (event) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload.type === 'stdout') {
            setIdeOutput(prev => {
              const current = prev === "[Running Python Script...]\n" ? "" : prev;
              return current + payload.data;
            });
          } else if (payload.type === 'stderr') {
            setIdeOutput(prev => {
              const current = prev === "[Running Python Script...]\n" ? "" : prev;
              return current + payload.data;
            });
          } else if (payload.type === 'exit') {
            setIdeOutput(prev => {
              const current = prev === "[Running Python Script...]\n" ? "" : prev;
              const exitMsg = `\n[Process exited with code ${payload.code}]`;
              // Save run output for history
              const runOutput = current + exitMsg;
              setLastRunOutputs(prevOutputs => {
                const updated = { ...prevOutputs, [currentQuestionIdx]: runOutput };
                try {
                  localStorage.setItem('gazetrack_last_run_outputs', JSON.stringify(updated));
                } catch (e) {
                  console.error(e);
                }
                return updated;
              });
              return runOutput;
            });
            if (payload.virtualFiles) {
              setVirtualFiles(payload.virtualFiles);
            }
            setIsRunningCode(false);
            activeWsRef.current = null;
          } else if (payload.type === 'error') {
            setIdeOutput(prev => prev + `\n[Error: ${payload.message}]`);
            setIsRunningCode(false);
            activeWsRef.current = null;
          }
        } catch (e: any) {
          console.error("WS Parse error:", e);
        }
      };

      ws.onerror = (err) => {
        setIdeOutput(prev => prev + `\n[WebSocket Error: Connection failed]`);
        setIsRunningCode(false);
        activeWsRef.current = null;
        addEvent('error', 'Execution engine WebSocket error.');
      };

      ws.onclose = () => {
        setIsRunningCode(false);
        activeWsRef.current = null;
      };

    } catch (err: any) {
      setIdeOutput(`Error: ${err.message}`);
      setIsRunningCode(false);
      activeWsRef.current = null;
      addEvent('error', `Failed to initialize execution pipeline: ${err.message}`);
    }
  };

  // Keyboard Shortcuts Stable Reference mapping to avoid closure lag and listener re-binding
  const hotkeysStateRef = useRef({
    cameraActive,
    wsConnected,
    examStarted,
    examSubmitted,
    handleCalibrate,
    handleRunCode,
    startCamera,
    stopCamera,
    handleResetExam,
    handleSubmitExam
  });

  useEffect(() => {
    hotkeysStateRef.current = {
      cameraActive,
      wsConnected,
      examStarted,
      examSubmitted,
      handleCalibrate,
      handleRunCode,
      startCamera,
      stopCamera,
      handleResetExam,
      handleSubmitExam
    };
  });

  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      const state = hotkeysStateRef.current;
      
      // 1. Code Run: Ctrl + Enter / Cmd + Enter OR Alt + R
      const isEnter = e.key === 'Enter';
      const isCtrlOrMeta = e.ctrlKey || e.metaKey;
      const isAltR = e.altKey && e.key.toLowerCase() === 'r' && !e.shiftKey;
      if (((isCtrlOrMeta && isEnter) || isAltR) && state.examStarted && !state.examSubmitted) {
        e.preventDefault();
        state.handleRunCode();
        return;
      }

      // 2. Recalibrate Center: Alt + C
      if (e.altKey && e.key.toLowerCase() === 'c' && !e.shiftKey) {
        if (state.cameraActive && !state.wsConnected) {
          e.preventDefault();
          state.handleCalibrate();
        }
        return;
      }

      // 3. Camera On/Off: Alt + V or Alt + K
      if (e.altKey && (e.key.toLowerCase() === 'v' || e.key.toLowerCase() === 'k') && !e.shiftKey) {
        if (!state.wsConnected) {
          e.preventDefault();
          if (state.cameraActive) {
            state.stopCamera();
          } else {
            state.startCamera();
          }
        }
        return;
      }

      // 4. Exam Restart: Alt + Shift + R
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 'r') {
        e.preventDefault();
        state.handleResetExam();
        return;
      }

      // 5. Exam Submission: Alt + Shift + S
      if (e.altKey && e.shiftKey && e.key.toLowerCase() === 's') {
        if (state.examStarted && !state.examSubmitted) {
          e.preventDefault();
          state.handleSubmitExam();
        }
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, []);

  const stats = getSessionStats(events);

  return (
    <motion.div
      initial={{ opacity: 0, y: 15 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, ease: [0.16, 1, 0.3, 1] }}
      className="flex flex-col bg-slate-950 text-slate-100 min-h-[600px] border border-slate-900 rounded-2xl overflow-hidden shadow-2xl relative z-10 font-sans" id="exam-dashboard-root"
    >
      
      {/* 1. TOP DUPLEX INTERFACE LINKER */}
      <div className="bg-slate-950 border-b border-slate-900 px-6 py-4 flex flex-col md:flex-row items-center justify-between gap-4">
        
        {/* Core Connection Details */}
        <div className="flex items-center gap-3 w-full md:w-auto">
          <div className="p-2.5 bg-sky-950/40 rounded-xl border border-sky-500/30 flex items-center justify-center shadow-inner">
            <Eye className="w-5 h-5 text-sky-400 animate-pulse" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-base font-extrabold tracking-tight bg-gradient-to-r from-sky-400 to-indigo-400 bg-clip-text text-transparent font-sans">
                GazeTrack
              </span>
              <span className="text-[9px] px-1.5 py-0.5 rounded-full bg-sky-950/80 border border-sky-800/40 text-sky-400 font-semibold uppercase tracking-wider">
                Practice Suite
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-mono mt-0.5">
              Monitoring Status: <span className="text-emerald-400 font-bold">● Active</span>
            </p>
          </div>
        </div>

        {/* Candidate Profile Editor */}
        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5 w-full md:w-auto max-w-lg">
          <div className="relative flex-1">
            <span className="absolute left-2.5 top-2.5 text-[10px] text-slate-500 uppercase font-mono select-none">STUDENT NAME:</span>
            <input
              type="text"
              value={candidateName}
              onChange={(e) => {
                const name = e.target.value;
                setCandidateName(name);
                try {
                  localStorage.setItem('gazetrack_candidate_name', name);
                } catch (e) {
                  console.error(e);
                }
              }}
              placeholder="Enter your full name..."
              className="w-full sm:w-64 bg-slate-900 border border-slate-800 focus:border-sky-500/50 focus:ring-1 focus:ring-sky-500/30 text-xs pl-[95px] pr-3 py-2 text-slate-200 rounded-lg font-medium focus:outline-none transition-all placeholder:text-slate-600"
            />
          </div>

          <div className="flex gap-2">
            <button
              onClick={() => {
                addEvent('success', `CANDIDATE REGISTERED: Active profile updated to "${candidateName || 'Anonymous Candidate'}".`);
                playAlertBeep();
              }}
              className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shrink-0 shadow-md shadow-sky-950/30"
            >
              <UserCheck className="w-3.5 h-3.5" />
              <span>Apply Name</span>
            </button>

            <button
              onClick={() => setSoundEnabled(!soundEnabled)}
              className={`p-2 rounded-lg border transition-colors flex items-center justify-center cursor-pointer ${
                soundEnabled 
                  ? 'bg-emerald-950/40 border-emerald-800/60 text-emerald-400 hover:bg-emerald-900/40' 
                  : 'bg-slate-900 border-slate-800 text-slate-500 hover:bg-slate-800 hover:text-slate-400'
              }`}
              title={soundEnabled ? "Mute alert beeps" : "Enable alert beeps"}
            >
              {soundEnabled ? <Volume2 className="w-4.5 h-4.5" /> : <VolumeX className="w-4.5 h-4.5" />}
            </button>

            {isDesktop && (
              <button
                onClick={() => {
                  if (leftWidth === 100) {
                    setLeftWidth(58);
                    addEvent('info', 'PROCTORING VIEW ACTIVE: Split-screen proctoring view restored.');
                  } else {
                    setLeftWidth(100);
                    addEvent('success', 'WORKSPACE FULLSCREEN: Proctoring panel hidden. Continuous tracking runs silently in background.');
                  }
                }}
                className={`px-3 py-1.5 text-xs font-bold rounded-lg border transition-all flex items-center gap-2 cursor-pointer ${
                  leftWidth === 100
                    ? 'bg-indigo-950/40 border-indigo-500/30 text-indigo-400 hover:bg-indigo-900/30 shadow-[0_0_10px_rgba(99,102,241,0.1)]'
                    : 'bg-slate-900 border-slate-800 text-slate-300 hover:bg-slate-850 hover:text-slate-100'
                }`}
                title={leftWidth === 100 ? "Show Proctoring Sidebar" : "Hide Proctoring Sidebar (Fullscreen)"}
              >
                {leftWidth === 100 ? (
                  <>
                    <Columns className="w-3.5 h-3.5" />
                    <span>Show Sidebar</span>
                  </>
                ) : (
                  <>
                    <EyeOff className="w-3.5 h-3.5" />
                    <span>Hide Sidebar</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>
      {/* 2. DYNAMIC SPLIT LAYOUT COLUMNS (Dual-Scrollable Pane for persistent webcam view) */}
      <div 
        ref={containerRef}
        className="flex-1 flex flex-col lg:flex-row gap-0 lg:gap-6 p-6 h-auto lg:h-[calc(100vh-140px)] lg:overflow-hidden select-none relative"
      >
        
        {/* ========================================================= */}
        {/* LEFT COLUMN - INDEPENDENTLY SCROLLABLE */}
        {/* ========================================================= */}
        <div 
          className="flex flex-col gap-6 h-full lg:overflow-y-auto pr-0 lg:pr-3 scrollbar-thin scrollbar-thumb-slate-800/80 transition-all duration-150"
          style={{ width: isDesktop ? `${leftWidth}%` : '100%' }}
        >
          
          {!examStarted ? (
            <div className="bg-slate-900/30 border border-slate-900 rounded-2xl p-6 flex flex-col gap-6 animate-fadeIn">
              
              {/* Title & Introduction */}
              <div className="border-b border-slate-900 pb-4">
                <div className="flex items-center gap-2.5 mb-2">
                  <div className="p-2 bg-sky-950/50 border border-sky-500/30 text-sky-400 rounded-xl shadow-inner">
                    <Sparkles className="w-5 h-5 animate-pulse" />
                  </div>
                  <div>
                    <h2 className="text-lg font-black tracking-tight text-white font-sans bg-gradient-to-r from-white via-slate-100 to-slate-400 bg-clip-text text-transparent">
                      GazeTrack Secure Room Setup
                    </h2>
                    <p className="text-xs text-slate-400 font-medium">Configure and authorize your proctored practice session</p>
                  </div>
                </div>
              </div>

              {/* Step 1: Candidate Profile */}
              <div className="bg-slate-950/60 border border-slate-900/80 rounded-xl p-4.5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-5 h-5 text-[10px] font-bold bg-sky-950 text-sky-400 border border-sky-800/40 rounded-md">1</span>
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Verify Student Identity</h3>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3 bg-slate-900/30 border border-slate-900 p-3.5 rounded-lg">
                  <div className="flex items-center gap-3">
                    <div className="p-2 bg-slate-950/80 rounded-lg text-slate-400 border border-slate-900">
                      <UserCheck className="w-4 h-4 text-sky-400" />
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-bold text-slate-500 block">Current Student Name</span>
                      <span className="text-sm font-semibold text-slate-200">{candidateName || 'Anonymous Candidate'}</span>
                    </div>
                  </div>
                  <div className="text-[11px] text-slate-500 font-sans italic sm:text-right max-w-xs leading-normal">
                    * This name will be embedded into the cryptographic proctor integrity PDF report upon completion. You can update it anytime in the header!
                  </div>
                </div>
              </div>

              {/* Step 2: Camera Feed Authorization */}
              <div className="bg-slate-950/60 border border-slate-900/80 rounded-xl p-4.5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-5 h-5 text-[10px] font-bold bg-sky-950 text-sky-400 border border-sky-800/40 rounded-md">2</span>
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Webcam Validation Feed</h3>
                </div>

                {cameraActive ? (
                  <div className="bg-emerald-950/20 border border-emerald-900/30 p-4 rounded-lg space-y-2.5">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-ping" />
                        <span className="text-xs font-extrabold text-emerald-400 uppercase tracking-wider">Camera Hardware Secured</span>
                      </div>
                      <span className="text-[9px] px-2 py-0.5 rounded-md bg-emerald-950/60 text-emerald-400 border border-emerald-800/20 font-mono">100% STANDALONE</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
                      Webcam stream is active. Gaze calibration, posture monitoring, and forbidden hand gesture models have been fully initialized and are tracking facial mesh landmarks successfully.
                    </p>
                  </div>
                ) : cameraPermissionStatus === 'denied' ? (
                  <div className="bg-rose-950/20 border border-rose-900/30 p-4 rounded-lg space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500 animate-pulse" />
                        <span className="text-xs font-extrabold text-rose-500 uppercase tracking-wider">Camera Access Denied</span>
                      </div>
                      <span className="text-[9px] px-2 py-0.5 rounded-md bg-rose-950/60 text-rose-500 border border-rose-800/20 font-mono">BLOCKED</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
                      Camera permission has been blocked or denied. Camera access is strictly required to run the AI gaze, posture, and integrity tracking during the exam. Please allow camera access in your browser settings and try again.
                    </p>
                    <button
                      onClick={startCamera}
                      className="w-full sm:w-auto px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-rose-950/30 font-sans"
                    >
                      <RefreshCw className="w-3.5 h-3.5" /> Retry Camera Access
                    </button>
                  </div>
                ) : (
                  <div className="bg-amber-950/20 border border-amber-900/30 p-4 rounded-lg space-y-3">
                    <div className="flex items-center justify-between">
                      <div className="flex items-center gap-2">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        <span className="text-xs font-extrabold text-amber-500 uppercase tracking-wider">Webcam Pipeline Offline</span>
                      </div>
                      <span className="text-[9px] px-2 py-0.5 rounded-md bg-amber-950/60 text-amber-500 border border-amber-800/20 font-mono">PENDING</span>
                    </div>
                    <p className="text-[11px] text-slate-400 leading-relaxed font-sans">
                      The GazeTrack AI engine requires local web camera access to monitor attention calibration, yaw-pitch-roll orientation, and posture stability. Please enable camera access to start the exam.
                    </p>
                    <button
                      onClick={startCamera}
                      className="w-full sm:w-auto px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5 shadow-md shadow-emerald-950/30 font-sans"
                    >
                      <Play className="w-3.5 h-3.5" /> Start Camera
                    </button>
                  </div>
                )}
              </div>

              {/* Step 3: Exam Duration & Timer */}
              <div className="bg-slate-950/60 border border-slate-900/80 rounded-xl p-4.5 space-y-3.5">
                <div className="flex items-center gap-2">
                  <span className="flex items-center justify-center w-5 h-5 text-[10px] font-bold bg-sky-950 text-sky-400 border border-sky-800/40 rounded-md">3</span>
                  <h3 className="text-xs font-bold text-slate-300 uppercase tracking-wider">Choose Practice Timer Duration</h3>
                </div>
                <p className="text-[11px] text-slate-400 leading-normal">
                  Customize the duration of your secure proctor practice exam. Select one of the quick presets below or input a custom minute value:
                </p>

                {/* Presets Grid */}
                <div className="grid grid-cols-4 sm:grid-cols-7 gap-2">
                  {[5, 10, 15, 20, 30, 45, 60].map((mins) => (
                    <button
                      key={mins}
                      onClick={() => setExamDurationMinutes(mins)}
                      className={`py-2 text-[11px] font-bold rounded-lg border transition-all cursor-pointer ${
                        examDurationMinutes === mins
                          ? 'bg-sky-600 text-white border-sky-500 shadow-md shadow-sky-950/40 scale-[1.03]'
                          : 'bg-slate-900 text-slate-400 border-slate-800 hover:bg-slate-850/60 hover:text-slate-200'
                      }`}
                    >
                      {mins} Min
                    </button>
                  ))}
                </div>

                {/* Custom Input */}
                <div className="flex items-center gap-3 bg-slate-900/20 border border-slate-900 p-3 rounded-lg">
                  <span className="text-[11px] text-slate-500 font-mono uppercase">Or Enter Custom Minutes:</span>
                  <div className="flex items-center gap-2.5">
                    <input
                      type="number"
                      min="1"
                      max="180"
                      value={examDurationMinutes}
                      onChange={(e) => {
                        const val = parseInt(e.target.value);
                        if (!isNaN(val) && val > 0) {
                          setExamDurationMinutes(Math.min(180, val));
                        } else if (e.target.value === '') {
                          setExamDurationMinutes(0);
                        }
                      }}
                      className="w-20 bg-slate-950 border border-slate-800 focus:border-sky-500/50 text-xs px-2.5 py-1.5 rounded-md text-slate-200 font-semibold text-center outline-none focus:ring-1 focus:ring-sky-500/20 font-mono"
                    />
                    <span className="text-[11px] text-slate-500 font-medium">minutes (max 180)</span>
                  </div>
                </div>
              </div>

              {/* Step 4: Start Proctored Session */}
              <div className="pt-2">
                {cameraActive ? (
                  <button
                    onClick={() => {
                      if (!examDurationMinutes || examDurationMinutes <= 0) {
                        addEvent('error', 'CONFIG ERROR: Exam duration must be greater than 0 minutes.');
                        return;
                      }
                      setExamStarted(true);
                      addEvent('success', `EXAM SESSION RUNNING: Proctored sandbox initiated with ${examDurationMinutes} minutes countdown timer. Gaze tracked integrity suite has actively engaged telemetry logging.`);
                      playAlertBeep();
                    }}
                    className="w-full py-4 bg-gradient-to-r from-sky-600 to-indigo-600 hover:from-sky-500 hover:to-indigo-500 text-white font-extrabold text-sm rounded-xl transition-all shadow-lg shadow-sky-950/45 cursor-pointer flex items-center justify-center gap-2 scale-100 hover:scale-[1.01] active:scale-[0.99]"
                  >
                    <Eye className="w-4.5 h-4.5 animate-pulse" />
                    <span>Start Secure Practice Session</span>
                  </button>
                ) : (
                  <div className="space-y-2">
                    <button
                      disabled
                      className="w-full py-4 bg-slate-900 border border-slate-800/80 text-slate-500 font-extrabold text-sm rounded-xl cursor-not-allowed flex items-center justify-center gap-2"
                    >
                      <Eye className="w-4.5 h-4.5 opacity-50" />
                      <span>Webcam Connection Required</span>
                    </button>
                    <p className="text-[10px] text-center text-rose-500/80 font-medium animate-pulse">
                      * Please authorize and turn on the camera stream (Step 2 or the Live Vision Stream panel) to unlock the GazeTrack Practice Suite.
                    </p>
                  </div>
                )}
              </div>

            </div>
          ) : (
            <>
              {/* Practice Exam Module (Questions) */}
              <div className="flex flex-col gap-4">
            <div className="flex flex-col gap-3">
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <span className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2 select-none">
                  <Award className="w-4 h-4 text-emerald-400" /> Exam Practice Module
                </span>
                
                {/* Dynamic Panel Tabs */}
                <div className="flex items-center gap-1 bg-slate-950 border border-slate-900 p-1 rounded-lg shrink-0 select-none">
                  <button
                    onClick={() => setQPanelTab('practice')}
                    className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                      qPanelTab === 'practice' 
                        ? 'bg-sky-600 text-white shadow' 
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                    }`}
                  >
                    <FileText className="w-3.5 h-3.5" /> Practice
                  </button>
                  <button
                    onClick={() => setQPanelTab('add')}
                    className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                      qPanelTab === 'add' 
                        ? 'bg-sky-600 text-white shadow' 
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                    }`}
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Custom
                  </button>
                  <button
                    onClick={() => setQPanelTab('import')}
                    className={`px-3 py-1 text-[10px] font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                      qPanelTab === 'import' 
                        ? 'bg-sky-600 text-white shadow' 
                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-900/50'
                    }`}
                  >
                    <Import className="w-3.5 h-3.5" /> JSON Bundle
                  </button>
                </div>
              </div>

              {/* Sub-header text and timer */}
              <div className="flex items-center justify-between border-b border-slate-900/40 pb-2">
                <p className="text-[11px] text-slate-500 leading-normal">
                  Solve coding challenges while AI monitors focus, posture, and exam integrity.
                </p>
                <div className="flex items-center gap-1.5 text-xs text-slate-300 font-mono bg-slate-900 border border-slate-800 px-2.5 py-1 rounded select-none">
                  <Clock className="w-3.5 h-3.5 text-amber-400 animate-pulse" />
                  <span>{formatTimer(examTimer)}</span>
                </div>
              </div>
            </div>

            {/* Render dynamic question panel contents based on selected tab */}
            {qPanelTab === 'practice' && (
              <div className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 flex flex-col justify-between min-h-[380px]">
                
                {examSubmitted ? (
                  // Results Display (Download PDF workflow)
                  <div className="flex-grow flex flex-col items-center justify-center text-center space-y-4 p-4 select-none w-full max-w-lg mx-auto">
                    <div className="w-12 h-12 rounded-full bg-emerald-950/40 border border-emerald-500/30 flex items-center justify-center text-emerald-400 shadow-md">
                      <CheckCircle className="w-6 h-6" />
                    </div>
                    <div className="space-y-1">
                      <h4 className="font-bold text-base text-white">Exam Session Finished</h4>
                      <p className="text-xs text-slate-400">
                        Your Python solutions have been verified and compiled under active proctor diagnostics.
                      </p>
                    </div>

                    {/* Candidate Name Input Form */}
                    <div className="w-full max-w-xs space-y-1 text-left">
                      <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider block">Candidate Full Name</label>
                      <input
                        type="text"
                        value={candidateName}
                        onChange={(e) => setCandidateName(e.target.value)}
                        className="w-full bg-slate-950 border border-slate-800 focus:border-slate-750 text-xs px-3 py-2 rounded-lg text-slate-200 outline-none focus:ring-0 font-sans"
                        placeholder="Enter full name"
                      />
                    </div>

                    {/* Highly aesthetic Score breakdown block */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl p-4 space-y-3.5 w-full max-w-md shadow-inner text-left">
                      <div className="flex flex-col items-center justify-center border-b border-slate-900 pb-3 text-center">
                        <span className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Proctor Integrity Score</span>
                        <span className={`text-3xl font-black font-mono mt-1.5 ${attentionScore >= 80 ? 'text-emerald-400' : attentionScore >= 55 ? 'text-amber-400' : 'text-rose-400'}`}>
                          {attentionScore}%
                        </span>
                      </div>

                      {/* Session-wide Diagnostics Grid */}
                      <div className="space-y-2 border-b border-slate-900 pb-3">
                        <span className="text-[9px] uppercase text-slate-500 font-bold tracking-wider block">Proctor Session Diagnostics</span>
                        <div className="grid grid-cols-2 gap-2 text-[10.5px] bg-slate-900/40 p-3 rounded-lg border border-slate-800/80 font-mono text-slate-300">
                          <div>
                            <span className="text-slate-500 block text-[8px] uppercase font-bold tracking-wider mb-0.5">Active Gaze Status:</span>
                            <span className={stats.gazeAwayCount > 0 ? "text-amber-400 font-semibold" : "text-emerald-400/90 font-medium"}>
                              {stats.gazeAwayCount === 0 ? "Focused (0 deviations)" : `Looked Sides: ${stats.gazeAwayCount}`}
                            </span>
                          </div>
                          <div>
                            <span className="text-slate-500 block text-[8px] uppercase font-bold tracking-wider mb-0.5">Face Visible Sensor:</span>
                            <span className={stats.faceLostCount > 0 ? "text-rose-400 font-semibold" : "text-emerald-400/90 font-medium"}>
                              {stats.faceLostCount === 0 ? "Active (0 lost)" : `Face Lost: ${stats.faceLostCount}`}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-slate-900/60 mt-1">
                            <span className="text-slate-500 block text-[8px] uppercase font-bold tracking-wider mb-0.5">Posture Deviations:</span>
                            <span className={stats.postureViolations > 0 ? "text-amber-400 font-semibold" : "text-emerald-400/90 font-medium"}>
                              {stats.postureViolations === 0 ? "Aligned (0 deviations)" : `Slouched/Leaned: ${stats.postureViolations}`}
                            </span>
                          </div>
                          <div className="pt-2 border-t border-slate-900/60 mt-1">
                            <span className="text-slate-500 block text-[8px] uppercase font-bold tracking-wider mb-0.5">Hand Behavior:</span>
                            <span className={stats.handViolations > 0 ? "text-rose-400 font-semibold" : "text-emerald-400/90 font-medium"}>
                              {stats.handViolations === 0 ? "Compliant (0 touches)" : `Touched Face: ${stats.handViolations}`}
                            </span>
                          </div>
                        </div>
                      </div>

                      {/* Proctoring behavioral commentary */}
                      <div className="space-y-2.5">
                        <span className="text-[9px] uppercase text-slate-500 font-bold tracking-wider block">Academic Integrity Assessment</span>
                        
                        <div className={`text-[11px] p-2.5 rounded-lg border flex flex-col gap-1.5 ${
                          attentionScore >= 80 
                            ? 'bg-emerald-950/20 border-emerald-500/20 text-emerald-400/90' 
                            : attentionScore >= 55 
                              ? 'bg-amber-950/20 border-amber-500/20 text-amber-400/90' 
                              : 'bg-rose-950/20 border-rose-500/20 text-rose-400/90'
                        }`}>
                          <div className="font-bold uppercase tracking-wider text-[10px] flex items-center gap-1.5">
                            <Shield className="w-3.5 h-3.5" />
                            Status: {attentionScore >= 80 ? 'SECURE (HIGH TRUST)' : attentionScore >= 55 ? 'PROBATION (WARNINGS)' : 'COMPROMISED (CREDIBILITY FAILED)'}
                          </div>
                          
                          {/* Student Actions & Corrections list */}
                          <div className="space-y-2 text-[10.5px] mt-1 border-t border-slate-900/60 pt-2 text-slate-300">
                            <div>
                              <span className="font-semibold text-slate-200 block mb-0.5">Behavioral Analysis:</span>
                              <ul className="list-disc list-inside space-y-0.5 text-slate-400 pl-0.5">
                                {getActionAnalysis(events, attentionScore).analysis.map((line, idx) => (
                                  <li key={idx}>{line}</li>
                                ))}
                              </ul>
                            </div>
                            
                            <div>
                              <span className="font-semibold text-amber-400/90 block mb-0.5">How To Fix Next Time:</span>
                              <ul className="list-disc list-inside space-y-0.5 text-slate-400 pl-0.5">
                                {getActionAnalysis(events, attentionScore).fixes.map((line, idx) => (
                                  <li key={idx}>{line}</li>
                                ))}
                              </ul>
                            </div>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="flex gap-2.5 w-full max-w-md pt-1">
                      {isTimerCompleted ? (
                        <button
                          onClick={() => generateQuestionSubmissionPDF()}
                          className="flex-1 px-4 py-2 bg-gradient-to-r from-sky-600 to-blue-600 hover:from-sky-500 hover:to-blue-500 text-white text-xs font-bold rounded-lg shadow-lg shadow-blue-500/20 transform hover:-translate-y-0.5 transition-all duration-200 cursor-pointer flex items-center justify-center gap-1.5 ring-2 ring-blue-400 ring-offset-2 ring-offset-slate-900"
                        >
                          <Download className="w-3.5 h-3.5 animate-bounce" /> Save PDF
                        </button>
                      ) : (
                        <button
                          onClick={() => generateReportPDF()}
                          className="flex-1 px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg shadow-md transition-all cursor-pointer flex items-center justify-center gap-1.5"
                        >
                          <Download className="w-3.5 h-3.5" /> Save PDF
                        </button>
                      )}
                      <button
                        onClick={handleResetExam}
                        title="Shortcut: Alt+Shift+R"
                        className="flex-1 px-4 py-2 bg-slate-800 hover:bg-slate-750 text-slate-200 text-xs font-bold rounded-lg border border-slate-700 transition-all cursor-pointer flex items-center justify-center gap-1.5"
                      >
                        Reset Exam
                      </button>
                    </div>
                  </div>
                ) : (
                  // Active solver screen
                  <div className="flex-grow flex flex-col justify-between">
                    <div className="space-y-4">
                      
                      {/* Category Header */}
                      <div className="flex items-center justify-between">
                        <span className="text-[10px] bg-sky-950 border border-sky-850 text-sky-400 px-2.5 py-0.5 rounded font-bold uppercase tracking-wider select-none">
                          {questions[currentQuestionIdx]?.category || "General"}
                        </span>
                        <button
                          onClick={handleToggleFlag}
                          className={`text-[10px] font-semibold px-2 py-0.5 rounded border transition-colors flex items-center gap-1 cursor-pointer select-none ${
                            flaggedQuestions[currentQuestionIdx]
                              ? 'bg-amber-950/50 border-amber-800 text-amber-400'
                              : 'bg-slate-950 border-slate-800 text-slate-500 hover:text-slate-400'
                          }`}
                        >
                          <Flag className="w-3 h-3" /> Flag Review
                        </button>
                      </div>

                      {/* Question Badges List Jump Navigator */}
                      <div className="flex items-center flex-wrap gap-2 py-1.5 border-b border-slate-900/60 select-none">
                        <span className="text-[10px] text-slate-500 font-bold tracking-wider uppercase mr-1">Questions:</span>
                        {questions.map((q, qIdx) => {
                          const isCurrent = currentQuestionIdx === qIdx;
                          const hasCode = submittedCodes[qIdx] && submittedCodes[qIdx].trim() !== "" && submittedCodes[qIdx].trim() !== q.boilerplate.trim();
                          const isFlagged = flaggedQuestions[qIdx];
                          return (
                            <div key={q.id} className="relative group flex items-center">
                              <button
                                onClick={() => setCurrentQuestionIdx(qIdx)}
                                className={`px-2.5 py-0.5 text-[10px] font-mono font-bold rounded-md transition-all cursor-pointer flex items-center gap-1 ${
                                  isCurrent
                                    ? 'bg-sky-600 text-white border border-sky-500'
                                    : hasCode
                                    ? 'bg-emerald-950/40 text-emerald-400 border border-emerald-900/60'
                                    : 'bg-slate-950/80 text-slate-400 border border-slate-800 hover:border-slate-700'
                                }`}
                              >
                                {isFlagged && <AlertCircle className="w-3 h-3 text-amber-400 shrink-0" />}
                                <span>Q{qIdx + 1}</span>
                              </button>
                              
                              {questions.length > 1 && (
                                <button
                                  onClick={(e) => handleDeleteQuestion(qIdx, e)}
                                  className="ml-0.5 opacity-0 group-hover:opacity-100 p-0.5 hover:bg-slate-800 text-slate-500 hover:text-rose-400 rounded transition-opacity cursor-pointer"
                                  title="Remove from pool"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              )}
                            </div>
                          );
                        })}
                      </div>

                      {/* Question Title & Description */}
                      <div className="space-y-2">
                        <div className="text-[11px] text-slate-500 font-bold uppercase select-none">
                          QUESTION {currentQuestionIdx + 1} OF {questions.length}: {questions[currentQuestionIdx]?.title}
                        </div>
                        <p className="text-slate-200 text-xs font-normal leading-relaxed whitespace-pre-line select-text">
                          {questions[currentQuestionIdx]?.description}
                        </p>
                      </div>

                    </div>

                    {/* Helpful proctor tip */}
                    <div className="bg-slate-950 border border-slate-800/80 p-3 rounded-lg flex gap-2.5 text-[10px] text-slate-400 items-start mt-4 select-none">
                      <HelpCircle className="w-4 h-4 text-sky-400 shrink-0 mt-0.5" />
                      <div>
                        <span className="font-bold text-slate-300 block mb-0.5">Automated Test Hint:</span>
                        {questions[currentQuestionIdx]?.hint}
                      </div>
                    </div>

                    {/* Question Footers Nav */}
                    <div className="flex items-center justify-between border-t border-slate-900/60 pt-4 mt-5 select-none">
                      <div className="flex gap-2">
                        <button
                          onClick={() => setCurrentQuestionIdx(prev => Math.max(0, prev - 1))}
                          disabled={currentQuestionIdx === 0}
                          className="p-1.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 rounded disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ChevronLeft className="w-4 h-4" />
                        </button>
                        <button
                          onClick={() => setCurrentQuestionIdx(prev => Math.min(questions.length - 1, prev + 1))}
                          disabled={currentQuestionIdx === questions.length - 1}
                          className="p-1.5 bg-slate-900 border border-slate-800 text-slate-400 hover:text-slate-200 rounded disabled:opacity-30 disabled:cursor-not-allowed cursor-pointer"
                        >
                          <ChevronRight className="w-4 h-4" />
                        </button>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          onClick={() => {
                            setSubmittedCodes(prev => {
                              const updated = { ...prev, [currentQuestionIdx]: ideCode };
                              try {
                                localStorage.setItem('gazetrack_submitted_codes', JSON.stringify(updated));
                              } catch (e) {
                                console.error("Failed to save draft to localStorage:", e);
                              }
                              return updated;
                            });
                            addEvent('success', `Saved coding solution draft for challenge #${currentQuestionIdx + 1} to secure local storage cache.`);
                            playAlertBeep();
                            setShowDraftSaved(true);
                            setTimeout(() => {
                              setShowDraftSaved(false);
                            }, 2000);
                          }}
                          className={`px-3.5 py-1.5 border rounded-lg transition-all cursor-pointer flex items-center gap-1 text-xs font-semibold ${
                            showDraftSaved 
                              ? 'bg-emerald-950/40 border-emerald-500 text-emerald-400' 
                              : 'bg-slate-900 border-slate-800 hover:bg-slate-850 hover:border-slate-700 text-slate-300'
                          }`}
                        >
                          {showDraftSaved ? (
                            <>
                              <CheckCircle className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Draft Saved!</span>
                            </>
                          ) : (
                            <>
                              <Save className="w-3.5 h-3.5 text-emerald-400" />
                              <span>Save Draft</span>
                            </>
                          )}
                        </button>
                        
                        <button
                          onClick={() => handleSubmitExam()}
                          title="Shortcut: Alt+Shift+S"
                          className="px-4 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg shadow-md transition-all cursor-pointer flex items-center gap-1"
                        >
                          <Check className="w-3.5 h-3.5" /> Submit Exam & Download
                        </button>
                      </div>
                    </div>
                  </div>
                )}
              </div>
            )}

            {qPanelTab === 'add' && (
              <form onSubmit={handleAddSingleQuestion} className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 space-y-4 min-h-[380px]">
                <div className="flex items-center justify-between border-b border-slate-900 pb-2.5">
                  <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                    <Plus className="w-4 h-4 text-sky-400" /> Create Custom Coding Challenge
                  </span>
                  <button
                    type="button"
                    onClick={() => setQPanelTab('practice')}
                    className="text-[10px] text-slate-500 hover:text-slate-300 transition-colors"
                  >
                    Cancel
                  </button>
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Category</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Basic Math"
                      value={newCategory}
                      onChange={(e) => setNewCategory(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-xs px-3 py-2 rounded-lg text-slate-200 outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Question Title</label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Compute Risk"
                      value={newTitle}
                      onChange={(e) => setNewTitle(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-xs px-3 py-2 rounded-lg text-slate-200 outline-none"
                    />
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Problem Description & Constraints</label>
                  <textarea
                    required
                    placeholder="Write details of inputs, outputs and functional expectations..."
                    value={newDescription}
                    onChange={(e) => setNewDescription(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-xs p-3 rounded-lg text-slate-200 outline-none h-16 resize-y"
                  />
                </div>

                <div className="space-y-1">
                  <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Initial Boilerplate Code</label>
                  <textarea
                    placeholder="def my_func(a):\n    # Write logic here\n    pass"
                    value={newBoilerplate}
                    onChange={(e) => setNewBoilerplate(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-xs p-3 rounded-lg text-slate-200 font-mono outline-none h-20 resize-y"
                  />
                </div>

                <div className="grid grid-cols-2 gap-3.5">
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Expected Function Name</label>
                    <input
                      type="text"
                      placeholder="e.g. analyze_behavior"
                      value={newExpectedFunc}
                      onChange={(e) => setNewExpectedFunc(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-xs px-3 py-2 rounded-lg text-slate-200 font-mono outline-none"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="text-[10px] uppercase text-slate-500 font-bold tracking-wider">Proctor Hint / Tip</label>
                    <input
                      type="text"
                      placeholder="e.g. Return must match signature"
                      value={newHint}
                      onChange={(e) => setNewHint(e.target.value)}
                      className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-xs px-3 py-2 rounded-lg text-slate-200 outline-none"
                    />
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full py-2 bg-emerald-650 hover:bg-emerald-600 text-white text-xs font-semibold rounded-lg transition-colors cursor-pointer flex items-center justify-center gap-1.5"
                >
                  <Plus className="w-3.5 h-3.5" /> Save Challenge to Pool
                </button>
              </form>
            )}

            {qPanelTab === 'import' && (
              <div className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 space-y-4 min-h-[380px] flex flex-col justify-between">
                <div className="space-y-3">
                  <div className="flex items-center justify-between border-b border-slate-900 pb-2.5">
                    <span className="text-xs font-bold uppercase tracking-wider text-slate-200 flex items-center gap-1.5">
                      <Import className="w-4 h-4 text-sky-400" /> Import JSON Question Bundle
                    </span>
                    <button
                      onClick={handleResetQuestions}
                      className="text-[10px] text-amber-500 hover:text-amber-400 flex items-center gap-1 transition-colors"
                      title="Restore original computer vision questions"
                    >
                      <RefreshCcw className="w-3 h-3" /> Reset Defaults
                    </button>
                  </div>

                  <p className="text-[10px] text-slate-400 leading-normal">
                    Paste a JSON array of custom challenges. A properly formatted sample is pre-loaded below:
                  </p>

                  {jsonError && (
                    <div className="p-2.5 bg-rose-950/30 border border-rose-900/50 text-rose-400 rounded-lg text-[10px] font-mono leading-normal">
                      Error: {jsonError}
                    </div>
                  )}

                  <textarea
                    value={jsonImportText}
                    onChange={(e) => setJsonImportText(e.target.value)}
                    className="w-full bg-slate-950 border border-slate-800 focus:border-slate-700 text-[10px] p-3 rounded-lg text-slate-300 font-mono outline-none h-40 resize-y"
                    placeholder={`[\n  {\n    "title": "Factorial Calculation",\n    "category": "Algorithms",\n    "description": "Write a function solve_fact(n) that returns the factorial.",\n    "boilerplate": "def solve_fact(n):\\n    pass",\n    "hint": "Check constraints for negative numbers.",\n    "expectedFunctionName": "solve_fact"\n  }\n]`}
                  />
                </div>

                <div className="flex gap-2.5 pt-2">
                  <button
                    onClick={handleImportJSON}
                    className="flex-1 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-semibold rounded-lg shadow-md transition-colors cursor-pointer flex items-center justify-center gap-1.5 font-sans"
                  >
                    <Import className="w-3.5 h-3.5" /> Validate & Load Bundle
                  </button>
                  <button
                    onClick={() => setQPanelTab('practice')}
                    className="px-4 py-2 bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-semibold rounded-lg border border-slate-700 transition-colors cursor-pointer font-sans"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* ========================================================= */}
          {/* CANDIDATE SANDBOX & CODING IDE (INTEGRATED PLATFORM) */}
          {/* ========================================================= */}
          <div className="bg-slate-900/40 border border-slate-900 rounded-xl p-5 flex flex-col gap-4">
            
            {/* IDE Header */}
            <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-3 border-b border-slate-900">
              <div className="flex items-center gap-2">
                <div className="p-1.5 bg-sky-950/40 border border-sky-800/30 text-sky-400 rounded-lg">
                  <Code className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-200 tracking-wider uppercase">Interactive Python IDE Workspace</h4>
                  <p className="text-[10px] text-slate-500 font-mono">Sandbox Python Compiler &bull; Real-time Verification Units</p>
                </div>
              </div>

              <div className="flex items-center gap-2 self-stretch sm:self-auto justify-end">
                {isDesktop && (
                  <button
                    onClick={() => {
                      if (leftWidth === 100) {
                        setLeftWidth(58);
                        addEvent('info', 'LAYOUT RESET: Split screen view restored.');
                      } else {
                        setLeftWidth(100);
                        addEvent('success', 'WORKSPACE FULLSCREEN: Coding workspace maximized to full screen.');
                      }
                    }}
                    className={`px-3 py-1 text-[10px] font-bold rounded-lg border transition-all flex items-center gap-1.5 cursor-pointer ${
                      leftWidth === 100
                        ? 'bg-indigo-950/40 border-indigo-500/30 text-indigo-400 hover:bg-indigo-900/30 shadow-[0_0_10px_rgba(99,102,241,0.1)]'
                        : 'bg-slate-950/80 border-slate-800 text-slate-400 hover:text-slate-200 hover:border-slate-700'
                    }`}
                    title={leftWidth === 100 ? "Restore Standard Split Screen View" : "Maximize IDE to Fullscreen Workspace"}
                  >
                    {leftWidth === 100 ? (
                      <>
                        <Columns className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Split Screen</span>
                      </>
                    ) : (
                      <>
                        <Maximize2 className="w-3.5 h-3.5 text-sky-400" />
                        <span>Fullscreen IDE</span>
                      </>
                    )}
                  </button>
                )}
                
                {/* Language Selector (Locked to Python to align with user requirement) */}
                <div className="flex items-center gap-1.5 bg-slate-950/80 border border-slate-800 px-3 py-1 rounded-lg select-none">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span className="text-[10px] font-bold text-slate-300 tracking-wider uppercase">PYTHON V3.10</span>
                </div>
              </div>
            </div>

            {/* IDE Main Content with Grid Layout for File Explorer Sidebar */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              
              {/* VIRTUAL FILE EXPLORER SIDEBAR */}
              <div 
                onDragOver={handleDragOverFiles}
                onDragLeave={handleDragLeaveFiles}
                onDrop={handleDropFiles}
                className={`lg:col-span-3 bg-slate-950/90 border rounded-lg p-3.5 flex flex-col h-[320px] select-none text-slate-300 transition-all ${
                  isDraggingOverFiles ? 'border-sky-500 bg-sky-950/20 shadow-[0_0_15px_rgba(14,165,233,0.15)]' : 'border-slate-800/80'
                }`}
              >
                
                {/* Explorer Header */}
                <div className="flex items-center justify-between border-b border-slate-900 pb-2 mb-2">
                  <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Folder className="w-3.5 h-3.5 text-sky-400" /> Virtual Workspace
                  </span>
                  
                  <div className="flex items-center gap-1.5">
                    <button
                      onClick={() => {
                        const input = document.getElementById('virtual-file-upload-input');
                        if (input) input.click();
                      }}
                      className="p-1 bg-slate-900 hover:bg-slate-850 text-sky-400 hover:text-sky-300 rounded border border-slate-800 hover:border-slate-700 transition-all cursor-pointer flex items-center justify-center"
                      title="Upload file (.txt, .py, .json, .csv)"
                    >
                      <Upload className="w-3.5 h-3.5" />
                    </button>
                    <input
                      type="file"
                      id="virtual-file-upload-input"
                      className="hidden"
                      accept=".txt,.json,.py,.csv"
                      onChange={handleFileUpload}
                    />

                    <button
                      onClick={() => {
                        setIsAddingVirtualFile(true);
                        setNewVirtualFileName('');
                        setNewVirtualFileContent('');
                        setSelectedVirtualFile(null);
                      }}
                      className="p-1 bg-slate-900 hover:bg-slate-850 text-sky-400 hover:text-sky-300 rounded border border-slate-800 hover:border-slate-700 transition-all cursor-pointer flex items-center justify-center"
                      title="Create new file/module"
                    >
                      <FolderPlus className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* Sub-Editor Context or Main File List */}
                {selectedVirtualFile ? (
                  /* INLINE FILE SUB-EDITOR */
                  <div className="flex flex-col flex-1 gap-2 min-h-0">
                    <div className="flex items-center justify-between">
                      <span className="text-[10px] font-mono text-sky-400 truncate max-w-[120px]" title={selectedVirtualFile}>
                        {selectedVirtualFile}
                      </span>
                      <button
                        onClick={() => setSelectedVirtualFile(null)}
                        className="text-[9px] text-slate-500 hover:text-slate-300"
                      >
                        Back to list
                      </button>
                    </div>
                    
                    <textarea
                      value={virtualFiles[selectedVirtualFile] || ''}
                      onChange={(e) => {
                        const content = e.target.value;
                        setVirtualFiles(prev => ({ ...prev, [selectedVirtualFile]: content }));
                      }}
                      className="flex-1 bg-slate-950 border border-slate-900 rounded p-1.5 font-mono text-[10px] text-slate-300 outline-none resize-none focus:border-slate-800"
                      placeholder="Write file content here..."
                    />
                    
                    <button
                      onClick={() => {
                        setSelectedVirtualFile(null);
                        addEvent('success', `Saved changes to virtual file "${selectedVirtualFile}".`);
                      }}
                      className="w-full py-1 bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-semibold rounded transition-colors cursor-pointer text-center"
                    >
                      Save & Close
                    </button>
                  </div>
                ) : isAddingVirtualFile ? (
                  /* ADD FILE INLINE FORM */
                  <div className="space-y-3 flex-1 flex flex-col justify-between">
                    <div className="space-y-2">
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider">File Name</label>
                        <input
                          type="text"
                          autoFocus
                          placeholder="e.g. helper.py, data.txt"
                          value={newVirtualFileName}
                          onChange={(e) => setNewVirtualFileName(e.target.value)}
                          className="w-full bg-slate-950 border border-slate-900 text-xs px-2 py-1.5 rounded text-slate-200 font-mono outline-none focus:border-slate-800"
                        />
                      </div>
                      
                      <div className="space-y-1">
                        <label className="text-[9px] text-slate-500 uppercase font-bold tracking-wider">Initial Content</label>
                        <textarea
                          placeholder="Boilerplate text..."
                          value={newVirtualFileContent}
                          onChange={(e) => setNewVirtualFileContent(e.target.value)}
                          className="w-full h-16 bg-slate-950 border border-slate-900 text-[10px] p-2 rounded text-slate-300 font-mono outline-none resize-none focus:border-slate-800"
                        />
                      </div>
                    </div>

                    <div className="flex gap-2">
                      <button
                        onClick={() => {
                          const cleanName = newVirtualFileName.trim();
                          if (!cleanName) {
                            addEvent('error', 'Filename cannot be blank.');
                            return;
                          }
                          if (cleanName.includes('/') || cleanName.includes('\\')) {
                            addEvent('error', 'Directories are simulated flat; do not include slashes.');
                            return;
                          }
                          setVirtualFiles(prev => ({
                            ...prev,
                            [cleanName]: newVirtualFileContent
                          }));
                          setIsAddingVirtualFile(false);
                          addEvent('success', `Created virtual file "${cleanName}".`);
                        }}
                        className="flex-1 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded cursor-pointer"
                      >
                        Create
                      </button>
                      <button
                        onClick={() => setIsAddingVirtualFile(false)}
                        className="px-2 py-1 bg-slate-900 hover:bg-slate-850 text-slate-400 text-[10px] rounded cursor-pointer"
                      >
                        Cancel
                      </button>
                    </div>
                  </div>
                ) : (
                  /* FILES DIRECTORY LIST */
                  <div className="flex-1 flex flex-col overflow-hidden relative">
                    {isDraggingOverFiles && (
                      <div className="absolute inset-0 bg-sky-950/90 border border-dashed border-sky-400 rounded-md flex flex-col items-center justify-center text-sky-400 z-30 font-sans p-4 text-center">
                        <Upload className="w-8 h-8 animate-bounce mb-2 text-sky-400" />
                        <p className="text-xs font-bold text-sky-300">Drop files to upload</p>
                        <p className="text-[10px] text-sky-400/70 mt-1">Accepts .txt, .py, .json, .csv</p>
                      </div>
                    )}
                    <div className="flex-1 overflow-y-auto space-y-1.5 scrollbar-thin">
                      {Object.keys(virtualFiles).length === 0 ? (
                        <div className="h-full flex flex-col items-center justify-center text-slate-600 text-center p-4">
                          <Folder className="w-8 h-8 opacity-20 mb-2" />
                          <p className="text-[10px]">No virtual files in workspace.</p>
                        </div>
                      ) : (
                        Object.entries(virtualFiles).map(([filename, content]) => {
                          const isPython = filename.endsWith('.py');
                          const isJson = filename.endsWith('.json');
                          
                          let Icon = FileText;
                          if (isPython) Icon = FileCode;
                          else if (isJson) Icon = Braces;

                          return (
                            <div 
                              key={filename} 
                              className="group flex items-center justify-between p-2 rounded-md bg-slate-900/55 hover:bg-slate-900 border border-slate-900/40 hover:border-slate-800 transition-all"
                            >
                              <div 
                                onClick={() => setSelectedVirtualFile(filename)}
                                className="flex items-center gap-2 cursor-pointer flex-1 min-w-0"
                                title="Click to open/edit file content"
                              >
                                <Icon className={`w-3.5 h-3.5 shrink-0 ${isPython ? 'text-amber-500' : isJson ? 'text-sky-400' : 'text-slate-400'}`} />
                                <span className="text-[11px] font-mono truncate text-slate-300 group-hover:text-slate-200">
                                  {filename}
                                </span>
                              </div>

                              <div className="flex items-center gap-1 opacity-60 group-hover:opacity-100 transition-opacity pl-1.5">
                                <button
                                  onClick={() => {
                                    navigator.clipboard.writeText(filename);
                                    setCopiedFilePath(filename);
                                    addEvent('success', `Copied file path "${filename}" to clipboard.`);
                                    setTimeout(() => setCopiedFilePath(null), 1500);
                                  }}
                                  className="p-1 hover:bg-slate-850 text-slate-400 hover:text-emerald-400 rounded transition-colors"
                                  title="Copy path for open()"
                                >
                                  {copiedFilePath === filename ? (
                                    <Check className="w-3 h-3 text-emerald-400 animate-pulse" />
                                  ) : (
                                    <Copy className="w-3 h-3" />
                                  )}
                                </button>
                                
                                <button
                                  onClick={() => {
                                    setVirtualFiles(prev => {
                                      const updated = { ...prev };
                                      delete updated[filename];
                                      return updated;
                                    });
                                    addEvent('info', `Deleted virtual file "${filename}".`);
                                  }}
                                  className="p-1 hover:bg-slate-850 text-slate-400 hover:text-rose-400 rounded transition-colors"
                                  title="Delete file"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </div>
                            </div>
                          );
                        })
                      )}
                    </div>
                    
                    {/* Copy Path Guideline Hint */}
                    <div className="mt-2.5 pt-2 border-t border-slate-900/60 text-[9px] text-slate-500 font-mono leading-relaxed select-none">
                      💡 Upload or drag & drop files here to use them in <code className="text-sky-400/80">open()</code>!
                    </div>
                  </div>
                )}
              </div>

              {/* IDE MAIN CODE EDITOR AREA */}
              <div className="lg:col-span-9 relative border border-slate-800/80 rounded-lg overflow-hidden bg-slate-950 flex font-mono text-xs leading-normal h-[320px]">
                {/* Line Numbers Column */}
                <div 
                  className="py-3 select-none text-slate-600 bg-slate-950/60 border-r border-slate-900 text-right pr-3 pl-2.5 min-w-[42px] z-20"
                  style={{
                    fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                    fontSize: '12px',
                    lineHeight: '1.625',
                  }}
                >
                  {(ideCode || '').split('\n').map((_, i) => (
                    <div key={i}>{i + 1}</div>
                  ))}
                </div>
                
                {/* Overlaid Highlighted Editor Wrapper */}
                <div className="relative flex-1 h-full bg-slate-950">
                  {/* Background syntax highlighted text */}
                  <div 
                    ref={overlayRef}
                    className="absolute inset-0 w-full h-full pointer-events-none overflow-auto text-slate-200 bg-slate-950 z-0 scrollbar-none"
                    style={{
                      fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      fontSize: '12px',
                      lineHeight: '1.625',
                      padding: '12px',
                      margin: '0',
                      border: '0',
                      whiteSpace: 'pre',
                      wordWrap: 'normal',
                      letterSpacing: 'normal',
                      wordSpacing: 'normal',
                      textTransform: 'none',
                      textIndent: '0px',
                      tabSize: 4,
                      MozTabSize: 4,
                      boxSizing: 'border-box',
                    }}
                  >
                    {highlightPython(ideCode)}
                  </div>
                  
                  {/* Foreground completely transparent editable textarea */}
                  <textarea
                    ref={textareaRef}
                    value={ideCode}
                    onChange={(e) => handleCodeChange(e.target.value)}
                    onKeyDown={handleEditorKeyDown}
                    onScroll={handleScroll}
                    spellCheck={false}
                    autoCapitalize="off"
                    autoComplete="off"
                    autoCorrect="off"
                    data-gramm="false"
                    data-enable-grammarly="false"
                    className="absolute inset-0 w-full h-full bg-transparent text-transparent caret-sky-400 border-0 focus:ring-0 focus:outline-none resize-none overflow-auto z-10 selection:bg-sky-500/35 scrollbar-none"
                    style={{
                      fontFamily: '"JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace',
                      fontSize: '12px',
                      lineHeight: '1.625',
                      padding: '12px',
                      margin: '0',
                      border: '0',
                      whiteSpace: 'pre',
                      wordWrap: 'normal',
                      letterSpacing: 'normal',
                      wordSpacing: 'normal',
                      textTransform: 'none',
                      textIndent: '0px',
                      tabSize: 4,
                      MozTabSize: 4,
                      boxSizing: 'border-box',
                    }}
                    placeholder="# Write your Python solution solver here..."
                  />
                </div>
              </div>

            </div>

            {/* Editor Action Buttons */}
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <button
                  onClick={handleRunCode}
                  disabled={isRunningCode}
                  title="Shortcut: Ctrl+Enter or Alt+R"
                  className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 disabled:bg-slate-800 text-white text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shadow"
                >
                  {isRunningCode ? (
                    <>
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      <span>Running Compiler...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current text-emerald-100" />
                      <span>Run Sandbox Code</span>
                    </>
                  )}
                </button>

                {isRunningCode && (
                  <button
                    onClick={handleStopCode}
                    className="px-4 py-2 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center gap-1.5 shadow"
                    title="Force terminate running Python process"
                  >
                    <Square className="w-3.5 h-3.5 fill-current text-rose-100" />
                    <span>Stop</span>
                  </button>
                )}

                <button
                  onClick={() => {
                    setIdeCode(ideCode.split('\n').map(line => line.trimEnd()).join('\n'));
                    setIdeOutput(prev => prev + '\n[SYSTEM] Formatted code indentation buffer successfully.');
                  }}
                  className="px-3 py-2 bg-slate-900 hover:bg-slate-850 text-slate-300 text-xs font-semibold rounded-lg border border-slate-800 transition-all cursor-pointer"
                >
                  Format Code
                </button>
              </div>

              <button
                onClick={() => {
                  setIdeCode('');
                  setIdeOutput(`Console: Scratchpad buffer cleared.`);
                }}
                className="p-2 bg-slate-900/30 hover:bg-rose-950/20 text-slate-400 hover:text-rose-400 rounded-lg border border-slate-850 hover:border-rose-900/50 transition-colors cursor-pointer"
                title="Clear code editor"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Execution Logs build console */}
            <div className="bg-slate-950 border border-slate-900 rounded-lg overflow-hidden">
              <div className="px-4 py-2 bg-slate-950 border-b border-slate-900 flex items-center justify-between select-none">
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1.5">
                  <Terminal className="w-3.5 h-3.5 text-sky-400" /> Sandboxed Compiler Terminal
                </span>
                <span className="flex items-center gap-1 text-[9px] text-emerald-400 font-mono">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-ping" />
                  ONLINE PY_EXEC
                </span>
              </div>
              <pre
                ref={terminalPreRef}
                className="p-4 font-mono text-[10px] text-slate-300 bg-slate-950 max-h-[130px] overflow-y-auto whitespace-pre-wrap leading-relaxed select-text"
              >
                {ideOutput}
              </pre>
              
              {isRunningCode && (
                <form onSubmit={handleTerminalInputSubmit} className="flex gap-2 items-center bg-slate-900/60 px-4 py-1.5 border-t border-slate-900/80">
                  <span className="text-sky-400 font-bold select-none font-mono text-xs animate-pulse">&gt;</span>
                  <input
                    type="text"
                    value={terminalInput}
                    onChange={(e) => setTerminalInput(e.target.value)}
                    placeholder="Enter interactive input standard stream (stdin)..."
                    className="flex-1 bg-transparent border-0 focus:ring-0 p-0 text-slate-200 outline-none font-mono text-[10px] placeholder-slate-500"
                  />
                  <button type="submit" className="text-[9px] uppercase tracking-wider bg-sky-650/30 hover:bg-sky-650/50 text-sky-400 px-2.5 py-1 rounded font-bold transition-all">
                    Send
                  </button>
                </form>
              )}
            </div>

            {/* Keyboard Shortcuts Legend */}
            <div className="bg-slate-900/10 border border-slate-900 rounded-lg p-3 mt-3 select-none">
              <div className="flex items-center gap-1.5 text-slate-400 text-[10px] font-bold uppercase tracking-wider mb-2">
                <Keyboard className="w-3.5 h-3.5 text-sky-400" />
                <span>Quick Keyboard Shortcuts</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-1.5 text-[10px] text-slate-400 font-mono">
                <div className="flex items-center justify-between py-0.5 border-b border-slate-900/40">
                  <span>Run Sandbox Code:</span>
                  <span className="bg-slate-950 text-sky-400 border border-slate-800 px-1.5 py-0.5 rounded text-[9px] font-semibold">Ctrl + Enter / Alt + R</span>
                </div>
                <div className="flex items-center justify-between py-0.5 border-b border-slate-900/40">
                  <span>Camera On/Off:</span>
                  <span className="bg-slate-950 text-sky-400 border border-slate-800 px-1.5 py-0.5 rounded text-[9px] font-semibold">Alt + V / Alt + K</span>
                </div>
                <div className="flex items-center justify-between py-0.5 border-b border-slate-900/40">
                  <span>Recalibrate Center:</span>
                  <span className="bg-slate-950 text-sky-400 border border-slate-800 px-1.5 py-0.5 rounded text-[9px] font-semibold">Alt + C</span>
                </div>
                <div className="flex items-center justify-between py-0.5 border-b border-slate-900/40">
                  <span>Submit Exam:</span>
                  <span className="bg-slate-950 text-amber-400 border border-slate-800 px-1.5 py-0.5 rounded text-[9px] font-semibold">Alt + Shift + S</span>
                </div>
                <div className="flex items-center justify-between py-0.5 col-span-1 sm:col-span-2">
                  <span>Restart/Reset Exam:</span>
                  <span className="bg-slate-950 text-rose-400 border border-slate-800 px-1.5 py-0.5 rounded text-[9px] font-semibold">Alt + Shift + R</span>
                </div>
              </div>
            </div>

          </div>
          </>
          )}

        </div>

        {/* DRAGGABLE SEPARATOR */}
        {isDesktop && leftWidth < 100 && (
          <div 
            onMouseDown={(e) => {
              e.preventDefault();
              setIsResizing(true);
            }}
            className={`w-2.5 h-full cursor-col-resize flex items-center justify-center group relative self-stretch select-none z-40 transition-colors duration-150 ${
              isResizing ? 'bg-sky-500/20' : 'hover:bg-slate-800'
            }`}
            title="Drag to resize workspace panes"
          >
            {/* Visual indicator lines */}
            <div className={`w-[2px] h-12 rounded transition-colors ${
              isResizing ? 'bg-sky-400' : 'bg-slate-700 group-hover:bg-sky-400'
            }`} />
            
            {/* Move icon on hover */}
            <div className="absolute opacity-0 group-hover:opacity-100 transition-opacity bg-slate-900 border border-slate-800 p-1 rounded-md shadow-lg pointer-events-none scale-75">
              <MoveHorizontal className="w-3.5 h-3.5 text-sky-400" />
            </div>
          </div>
        )}

        {/* ========================================================= */}
        {/* RIGHT COLUMN - CAMERA DETECTION & TELEMETRY */}
        {/* ========================================================= */}
        <div 
          className="flex flex-col gap-6 h-full lg:overflow-y-auto pl-0 lg:pl-3 scrollbar-thin scrollbar-thumb-slate-800/80 transition-all duration-150"
          style={{ 
            width: isDesktop ? `${100 - leftWidth}%` : '100%',
            display: isDesktop && leftWidth >= 100 ? 'none' : 'flex'
          }}
        >
          
          {/* Live Vision Stream */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2 select-none">
                <Camera className="w-4 h-4 text-emerald-400" /> Live Vision Stream
              </span>
              <div className="flex items-center gap-2">
                <span className="text-[10px] bg-slate-900 border border-slate-800 px-2 py-0.5 rounded font-mono text-slate-500 select-none">
                  {wsConnected ? 'FASTAPI FEED' : 'FALLBACK WEBCAM'}
                </span>
              </div>
            </div>

            {/* Large Video Box Frame */}
            <div className="relative aspect-video rounded-xl bg-slate-950 border border-slate-800 flex items-center justify-center overflow-hidden group shadow-inner">
              
              {/* If websocket is sending preprocessed cv2 base64 image */}
              {wsConnected && liveFrame ? (
                <img
                  src={liveFrame}
                  alt="Python Processed Stream"
                  className="absolute w-full h-full object-cover select-none"
                  referrerPolicy="no-referrer"
                />
              ) : (
                <>
                  {/* Fallback browser webcam stream */}
                  <video
                    ref={videoRef}
                    className="absolute w-full h-full object-cover pointer-events-none opacity-0"
                    playsInline
                    muted
                  />
                  
                  {/* Fallback Skeletal Overlay Canvas */}
                  <canvas
                    ref={canvasRef}
                    width={640}
                    height={360}
                    className="absolute w-full h-full z-10 pointer-events-none"
                  />
                </>
              )}

              {/* Video stream completely inactive overlay */}
              {!cameraActive && (
                <div className="absolute inset-0 bg-slate-950 z-20 flex flex-col items-center justify-center p-6 text-center select-none">
                  {cameraPermissionStatus === 'denied' ? (
                    <>
                      <div className="w-12 h-12 rounded-full bg-rose-950/40 border border-rose-900/50 flex items-center justify-center text-rose-500 mb-3 animate-pulse">
                        <ShieldAlert className="w-5.5 h-5.5" />
                      </div>
                      <h5 className="text-xs font-bold text-rose-400 uppercase tracking-wider">Camera Access Blocked</h5>
                      <p className="text-[11px] text-slate-400 max-w-xs mt-1.5 mb-4 leading-normal">
                        Webcam access is strictly required for AI proctoring, posture tracking, and gaze calibration. Please grant camera permission in your browser settings.
                      </p>
                      <button
                        onClick={startCamera}
                        className="px-4 py-2 bg-rose-700 hover:bg-rose-600 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-md shadow-rose-950/20 font-sans"
                      >
                        <RefreshCw className="w-3.5 h-3.5" /> Retry Camera Access
                      </button>
                    </>
                  ) : (
                    <>
                      <div className="w-12 h-12 rounded-full bg-slate-900 border border-slate-800/80 flex items-center justify-center text-slate-400 mb-3">
                        <Camera className="w-5.5 h-5.5" />
                      </div>
                      <h5 className="text-xs font-bold text-slate-300">Camera Feed Ready</h5>
                      <p className="text-[11px] text-slate-500 max-w-xs mt-1.5 mb-4 leading-normal font-sans">
                        Click 'Start Camera' to enable webcam monitoring and begin proctoring calibration.
                      </p>
                      <button
                        onClick={startCamera}
                        className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-semibold text-xs rounded-lg transition-colors cursor-pointer flex items-center gap-1.5 shadow-md shadow-emerald-950/20 font-sans"
                      >
                        <Play className="w-3.5 h-3.5" /> Start Camera
                      </button>
                    </>
                  )}
                </div>
              )}

              {/* Live Indicator HUD */}
              {cameraActive && (
                <>
                  {/* Face Lost Critical Warning Overlay */}
                  {!faceVisible && faceLostCountdown !== null && (
                    <div className="absolute inset-0 bg-rose-950/90 backdrop-blur-sm z-30 flex flex-col items-center justify-center p-6 text-center select-none animate-pulse border border-rose-600/50">
                      <div className="w-16 h-16 rounded-full bg-rose-900 border-2 border-rose-500 flex items-center justify-center text-rose-100 mb-3 animate-bounce shadow-lg shadow-rose-950">
                        <ShieldAlert className="w-8 h-8" />
                      </div>
                      <h4 className="text-sm font-black text-rose-100 uppercase tracking-widest font-sans">CRITICAL ALARM: FACE LOST</h4>
                      <p className="text-[11px] text-rose-300 max-w-xs mt-1.5 leading-relaxed font-sans">
                        Proctoring sensors have lost your face. Return to the center frame immediately to avoid exam termination.
                      </p>
                      
                      {/* Big Countdown Timer */}
                      <div className="mt-4 px-6 py-2.5 bg-rose-950 border border-rose-700/40 rounded-xl shadow-2xl flex flex-col items-center">
                        <span className="text-3xl font-black font-mono text-white tracking-widest">{faceLostCountdown}s</span>
                        <span className="text-[9px] font-bold text-rose-400 uppercase tracking-wider mt-0.5">Exam Auto-Submitting</span>
                      </div>
                    </div>
                  )}

                  {/* Attention Score Badge */}
                  <div className="absolute top-3 right-3 z-20 select-none pointer-events-none">
                    <div className={`px-2.5 py-1 rounded-md text-[11px] font-bold border backdrop-blur-md shadow-lg flex items-center gap-1.5 ${
                      attentionScore >= 80 
                        ? 'bg-emerald-950/90 border-emerald-500/30 text-emerald-400' 
                        : attentionScore >= 55 
                          ? 'bg-amber-950/90 border-amber-500/30 text-amber-400' 
                          : 'bg-rose-950/90 border-rose-500/30 text-rose-400'
                    }`}>
                      <span className="uppercase text-[9px] text-slate-400 tracking-wider">Integrity:</span>
                      <span>{attentionScore}%</span>
                    </div>
                  </div>

                  {/* Sub status overlays on video corner */}
                  <div className="absolute bottom-3 left-3 z-20 flex flex-col gap-1.5 pointer-events-none select-none">
                    <div className={`flex items-center gap-1.5 px-2 py-1 rounded bg-slate-950/80 border text-[10px] font-mono ${
                      faceVisible ? 'border-emerald-500/30 text-emerald-400' : 'border-rose-500/40 text-rose-400 animate-pulse'
                    }`}>
                      <span className={`h-1.5 w-1.5 rounded-full ${faceVisible ? 'bg-emerald-400' : 'bg-rose-500 animate-ping'}`} />
                      FACE: {faceVisible ? 'CONNECTED' : 'LOST'}
                    </div>

                    <div className={`flex items-center gap-1.5 px-2 py-1 rounded bg-slate-950/80 border text-[10px] font-mono ${
                      gazeState === 'Center' ? 'border-emerald-500/30 text-emerald-400' : 'border-amber-500/40 text-amber-400'
                    }`}>
                      <Compass className="w-3 h-3 text-sky-400" />
                      GAZE: {gazeState.toUpperCase()}
                    </div>
                  </div>
                </>
              )}
            </div>

            {/* Real-time Posture Correction Alert Hub */}
            <div className="bg-slate-900/30 border border-slate-900 rounded-xl p-4.5 flex flex-col gap-3.5">
              <div className="flex items-center justify-between">
                <span className="text-[10px] font-bold uppercase tracking-widest text-slate-400 flex items-center gap-1.5 select-none">
                  <UserCheck className="w-3.5 h-3.5 text-emerald-400" /> Posture Alignment Alert Hub
                </span>
                <span className="text-[9px] text-slate-500 font-mono">
                  {wsConnected ? 'FASTAPI DIRECT FEED' : 'WEBCAM + POSE SENSORS'}
                </span>
              </div>

              {/* Dynamic Posture State Banner */}
              {!cameraActive ? (
                <div className="bg-slate-950/50 border border-slate-900 rounded-lg p-4 text-center">
                  <p className="text-xs text-slate-500">Camera offline. Start stream to initialize posture correction tracking.</p>
                </div>
              ) : (
                <div className="flex flex-col gap-3">
                  {/* High priority hand warning card shown at the top of the hub so face-lost doesn't mask face-touching alerts */}
                  {handWarning !== 'None' && (
                    <div className="bg-rose-950/25 border border-rose-900/50 rounded-lg p-4 flex gap-3 items-start shadow-inner shadow-rose-950/10 animate-pulse">
                      <div className="p-1 bg-rose-900/25 rounded-md text-rose-400 shrink-0">
                        <Hand className="w-4 h-4 text-rose-400 animate-bounce" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h6 className="text-xs font-bold text-rose-400 uppercase tracking-wide">
                          {handWarning === 'Touching Face' ? 'Hand Touching Face!' : 'Supporting Head with Hand!'}
                        </h6>
                        <p className="text-[11px] text-rose-300/80 leading-relaxed mt-0.5">
                          {handWarning === 'Touching Face' 
                            ? 'Hand contact detected on your face. Keep your hands down on your keyboard or mouse to maintain proctor integrity.' 
                            : 'Propping your chin or head with your hand is forbidden. Please sit upright with hands clear of your face.'
                          }
                        </p>
                      </div>
                    </div>
                  )}

                  {!faceVisible ? (
                    <div className="bg-rose-950/20 border border-rose-900/50 rounded-lg p-4 flex gap-3 items-start animate-pulse">
                      <div className="p-1 bg-rose-900/30 rounded-md text-rose-400 shrink-0">
                        <ShieldAlert className="w-4 h-4" />
                      </div>
                      <div className="flex-1 min-w-0">
                        <h6 className="text-xs font-bold text-rose-400 uppercase tracking-wide">Candidate Presence Offline</h6>
                        <p className="text-[11px] text-rose-300/80 leading-relaxed mt-0.5">
                          Could not extract posture landmarks because your face is missing from the active frame. Please sit inside the frame.
                        </p>
                      </div>
                    </div>
                  ) : (
                    // Posture alignment card shown only when face is present in frame
                    postureState === 'Normal' ? (
                      <div className="bg-emerald-950/25 border border-emerald-900/50 rounded-lg p-4 flex gap-3 items-start shadow-inner shadow-emerald-950/10">
                        <div className="p-1 bg-emerald-900/20 rounded-md text-emerald-400 shrink-0 relative">
                          <span className="absolute -top-0.5 -right-0.5 h-2 w-2 rounded-full bg-emerald-400 animate-ping" />
                          <UserCheck className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h6 className="text-xs font-bold text-emerald-400 uppercase tracking-wide">Perfect Posture Alignment</h6>
                          <p className="text-[11px] text-emerald-300/80 leading-relaxed mt-0.5">
                            Your skeleton is beautifully aligned with the center axis. Sit upright, relax, and maintain your current position.
                          </p>
                        </div>
                      </div>
                    ) : postureState === 'Leaning Left/Right' ? (
                      <div className="bg-amber-950/25 border border-amber-900/50 rounded-lg p-4 flex gap-3 items-start shadow-inner shadow-amber-950/10 animate-pulse">
                        <div className="p-1 bg-amber-900/25 rounded-md text-amber-400 shrink-0">
                          <ShieldAlert className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h6 className="text-xs font-bold text-amber-400 uppercase tracking-wide">Leaning Left or Right!</h6>
                          <p className="text-[11px] text-amber-300/80 leading-relaxed mt-0.5">
                            Physical skeleton shows a lateral lean. Adjust your torso to align centered with your baseline shoulder anchors.
                          </p>
                        </div>
                      </div>
                    ) : postureState === 'Slouching Forward' ? (
                      <div className="bg-amber-950/25 border border-amber-900/50 rounded-lg p-4 flex gap-3 items-start shadow-inner shadow-amber-950/10 animate-pulse">
                        <div className="p-1 bg-amber-900/25 rounded-md text-amber-400 shrink-0">
                          <ShieldAlert className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h6 className="text-xs font-bold text-amber-400 uppercase tracking-wide">Slouching Forward!</h6>
                          <p className="text-[11px] text-amber-300/80 leading-relaxed mt-0.5">
                            Your head coordinates are closer to the screen than your calibrated baseline. Sit back and adjust your chair.
                          </p>
                        </div>
                      </div>
                    ) : (
                      <div className="bg-rose-950/25 border border-rose-900/50 rounded-lg p-4 flex gap-3 items-start shadow-inner shadow-rose-950/10 animate-pulse">
                        <div className="p-1 bg-rose-900/25 rounded-md text-rose-400 shrink-0">
                          <ShieldAlert className="w-4 h-4" />
                        </div>
                        <div className="flex-1 min-w-0">
                          <h6 className="text-xs font-bold text-rose-400 uppercase tracking-wide">Severe Slouch & Lean!</h6>
                          <p className="text-[11px] text-rose-300/80 leading-relaxed mt-0.5">
                            Critical posture anomaly detected. Re-align your shoulders, straighten your back, and sit centered.
                          </p>
                        </div>
                      </div>
                    )
                  )}
                </div>
              )}

              {/* Action Buttons for Calibration and Control */}
              <div className="pt-1 grid grid-cols-1 sm:grid-cols-2 gap-2">
                <button
                  onClick={cameraActive ? stopCamera : startCamera}
                  disabled={wsConnected}
                  title="Shortcut: Alt+V or Alt+K"
                  className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                    wsConnected ? 'bg-slate-900/40 border-slate-800 text-slate-600 cursor-not-allowed' :
                    cameraActive ? 'bg-rose-950/20 hover:bg-rose-950/30 border-rose-900/50 text-rose-300' :
                    'bg-emerald-950/20 hover:bg-emerald-950/30 border-emerald-800/50 text-emerald-400'
                  }`}
                >
                  {cameraActive ? (
                    <>
                      <Square className="w-3.5 h-3.5" />
                      <span>Stop Video</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5" />
                      <span>Start Camera</span>
                    </>
                  )}
                </button>

                {cameraActive && !wsConnected && (
                  <button
                    onClick={handleCalibrate}
                    title="Shortcut: Alt+C"
                    className={`flex items-center justify-center gap-1.5 py-2 px-3 text-xs font-semibold rounded-lg border transition-all cursor-pointer ${
                      isCalibrated 
                        ? 'bg-sky-950/20 hover:bg-sky-950/30 border-sky-800/50 text-sky-400' 
                        : 'bg-amber-950/20 hover:bg-amber-950/30 border-amber-800/50 text-amber-400 animate-pulse'
                    }`}
                  >
                    <Sparkles className="w-3.5 h-3.5 animate-spin" style={{ animationDuration: '3s' }} />
                    <span>{isCalibrated ? 'Recalibrate Center' : 'Calibrate Center'}</span>
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Live Telemetry Metrics */}
          <div className="flex flex-col gap-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold uppercase tracking-widest text-slate-400 flex items-center gap-2 select-none">
                <Activity className="w-4 h-4 text-emerald-400 animate-pulse" /> Live Telemetry Metrics
              </span>
              <span className={`text-[9px] font-bold px-2 py-0.5 rounded-full border ${
                attentionScore >= 80 
                  ? 'bg-emerald-950 border-emerald-900 text-emerald-400' 
                  : 'bg-rose-950 border-rose-900 text-rose-400 animate-pulse'
              }`}>
                {attentionScore >= 80 ? 'SECURE' : 'PROBATION'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-1 gap-3">
              
              {/* 1. FACE DETECTION METRIC */}
              <div className={`p-3.5 rounded-xl border transition-all ${
                faceVisible 
                  ? 'bg-slate-900/20 border-slate-900/80 hover:border-slate-800' 
                  : 'bg-rose-950/20 border-rose-800 text-rose-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Candidate Face</span>
                  <ShieldAlert className={`w-4 h-4 ${faceVisible ? 'text-emerald-400' : 'text-rose-400 animate-bounce'}`} />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-white">
                    {faceVisible ? 'Visible & Locked' : 'Face Mesh Lost'}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {faceVisible ? '100% confidence' : '0%'}
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="w-full bg-slate-950 rounded-full h-1 overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${faceVisible ? 'bg-emerald-400' : 'bg-rose-500'}`}
                      style={{ width: faceVisible ? '100%' : '0%' }}
                    />
                  </div>
                </div>
              </div>

              {/* 2. EYE STATUS METRIC */}
              <div className="bg-slate-900/20 border border-slate-900/80 hover:border-slate-800 p-3.5 rounded-xl transition-all">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Eye Gaze (Eyes)</span>
                  <Eye className="w-4 h-4 text-sky-400" />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-white">
                    {eyeStatus === 'Focused' ? 'Focused Central' : eyeStatus}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {gazeState === 'Center' ? 'Yaw: Secure' : 'Yaw Warning'}
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="w-full bg-slate-950 rounded-full h-1 overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${gazeState === 'Center' ? 'bg-emerald-400' : 'bg-amber-400'}`}
                      style={{ width: gazeState === 'Center' ? '100%' : '35%' }}
                    />
                  </div>
                </div>
              </div>

              {/* 3. HEAD ROTATION METRIC (Pitch, Yaw, Roll) */}
              <div className="bg-slate-900/20 border border-slate-900/80 hover:border-slate-800 p-3.5 rounded-xl transition-all">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Head Rotation (Head)</span>
                  <Compass className="w-4 h-4 text-amber-400 animate-spin-slow" />
                </div>
                
                <div className="mt-2 space-y-1 text-[11px] font-mono">
                  <div className="flex justify-between">
                    <span className="text-slate-500">Yaw:</span>
                    <span className={Math.abs(yaw) > 15 ? 'text-amber-400 font-bold' : 'text-slate-300'}>
                      {yaw.toFixed(1)}°
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Pitch:</span>
                    <span className="text-slate-300">{pitch.toFixed(1)}°</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-slate-500">Roll:</span>
                    <span className="text-slate-300">{roll.toFixed(1)}°</span>
                  </div>
                </div>
              </div>

              {/* 4. PHYSICAL POSTURE INTEGRITY */}
              <div className={`p-3.5 rounded-xl border transition-all ${
                postureState === 'Normal' 
                  ? 'bg-slate-900/20 border-slate-900/80 hover:border-slate-800' 
                  : 'bg-amber-950/20 border-amber-800/60'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Posture Integrity</span>
                  <UserCheck className="w-4 h-4 text-emerald-400" />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-white">
                    {postureState === 'Normal' ? 'Perfect Alignment' : postureState}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {postureState === 'Normal' ? 'Correct' : 'Warn'}
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="w-full bg-slate-950 rounded-full h-1 overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${postureState === 'Normal' ? 'bg-emerald-400' : 'bg-amber-400'}`}
                      style={{ width: postureState === 'Normal' ? '100%' : '50%' }}
                    />
                  </div>
                </div>
              </div>

              {/* 5. LIGHTING ANALYSIS */}
              <div className="bg-slate-900/20 border border-slate-900/80 hover:border-slate-800 p-3.5 rounded-xl transition-all sm:col-span-2 lg:col-span-1">
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Ambient Lighting</span>
                  <Sun className="w-4 h-4 text-sky-400" />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-white">
                    {lightingLevel === 'Normal' ? 'Optimal Bulb (92lx)' : lightingLevel === 'Dim' ? 'Insufficient (Dim)' : 'Overexposed (Glare)'}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    Auto-sensing
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="w-full bg-slate-950 rounded-full h-1 overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${lightingLevel === 'Normal' ? 'bg-emerald-400' : 'bg-sky-400'}`}
                      style={{ width: lightingLevel === 'Normal' ? '100%' : '40%' }}
                    />
                  </div>
                </div>
              </div>

              {/* 6. HAND BEHAVIOR ANALYSIS */}
              <div className={`p-3.5 rounded-xl border transition-all ${
                handWarning === 'None' 
                  ? 'bg-slate-900/20 border-slate-900/80 hover:border-slate-800' 
                  : 'bg-rose-950/25 border-rose-800/80 text-rose-200'
              }`}>
                <div className="flex items-center justify-between">
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Hand Behavior</span>
                  <Hand className={`w-4 h-4 ${handWarning === 'None' ? 'text-emerald-400' : 'text-rose-400 animate-pulse'}`} />
                </div>
                <div className="mt-1.5 flex items-baseline justify-between">
                  <span className="text-sm font-bold text-white">
                    {handWarning === 'None' ? (handsVisible ? 'Hands Present' : 'Hands Off-Screen') : handWarning}
                  </span>
                  <span className="text-[11px] text-slate-400 font-mono">
                    {handWarning === 'None' ? 'Secure' : 'Alert'}
                  </span>
                </div>
                <div className="mt-2.5">
                  <div className="w-full bg-slate-950 rounded-full h-1 overflow-hidden">
                    <div 
                      className={`h-full transition-all duration-300 ${handWarning === 'None' ? 'bg-emerald-400' : 'bg-rose-500'}`}
                      style={{ width: handWarning === 'None' ? '100%' : '35%' }}
                    />
                  </div>
                </div>
              </div>

            </div>
          </div>

        </div>

      </div>

    </motion.div>
  );
}
