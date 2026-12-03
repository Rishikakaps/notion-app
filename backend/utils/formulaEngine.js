// A bounded expression interpreter. User input is parsed as data, never JavaScript.
const PRECEDENCE = {
  "||": 1,
  or: 1,
  "&&": 2,
  and: 2,
  "==": 3,
  "!=": 3,
  "=": 3,
  ">": 4,
  "<": 4,
  ">=": 4,
  "<=": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "%": 6,
  "^": 7,
};
class FormulaError extends Error {
  constructor(message) {
    super(message);
    this.name = "FormulaError";
  }
}
function parseFormula(expression) {
  if (typeof expression !== "string" || !expression.trim())
    return { kind: "literal", value: null };
  if (expression.length > 4096)
    throw new FormulaError("Expression is too long");
  const tokens = [];
  let offset = 0;
  while (offset < expression.length) {
    const tail = expression.slice(offset);
    const white = /^\s+/.exec(tail);
    if (white) {
      offset += white[0].length;
      continue;
    }
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?/i.exec(tail);
    if (number) {
      tokens.push({ kind: "literal", value: Number(number[0]) });
      offset += number[0].length;
      continue;
    }
    if (tail[0] === '"' || tail[0] === "'") {
      const quote = tail[0];
      let value = "";
      let i = 1;
      for (; i < tail.length && tail[i] !== quote; i++) {
        if (tail[i] === "\\") {
          i++;
          if (i >= tail.length) break;
          value += { n: "\n", t: "\t", r: "\r" }[tail[i]] ?? tail[i];
        } else value += tail[i];
      }
      if (tail[i] !== quote) throw new FormulaError("Unterminated string");
      tokens.push({ kind: "literal", value });
      offset += i + 1;
      continue;
    }
    const name = /^[A-Za-z_][A-Za-z_0-9]*/.exec(tail);
    if (name) {
      tokens.push({ kind: "name", value: name[0] });
      offset += name[0].length;
      continue;
    }
    const operator = /^(?:==|!=|>=|<=|&&|\|\||[+*/%^<>=!(),?:-])/.exec(tail);
    if (!operator)
      throw new FormulaError(`Unexpected character at ${offset + 1}`);
    tokens.push({ kind: "operator", value: operator[0] });
    offset += operator[0].length;
    if (tokens.length > 1000)
      throw new FormulaError("Expression is too complex");
  }
  let cursor = 0;
  let depth = 0;
  const peek = () => tokens[cursor]?.value;
  const take = (expected) => {
    const t = tokens[cursor++];
    if (!t || (expected && t.value !== expected))
      throw new FormulaError(`Expected ${expected || "expression"}`);
    return t;
  };
  function expressionAt(min = 0) {
    if (++depth > 40) throw new FormulaError("Expression nesting is too deep");
    let left;
    const token = take();
    if (token.kind === "literal")
      left = { kind: "literal", value: token.value };
    else if (token.value === "(") {
      left = expressionAt();
      take(")");
    } else if (["!", "-", "+", "not"].includes(token.value))
      left = { kind: "unary", op: token.value, arg: expressionAt(8) };
    else if (token.kind === "name") {
      if (["true", "false", "null"].includes(token.value))
        left = {
          kind: "literal",
          value: { true: true, false: false, null: null }[token.value],
        };
      else {
        if (peek() !== "(")
          throw new FormulaError(`Unknown name: ${token.value}`);
        take("(");
        const args = [];
        if (peek() !== ")") {
          do {
            args.push(expressionAt());
            if (peek() !== ",") break;
            take(",");
          } while (true);
        }
        take(")");
        left = { kind: "call", name: token.value, args };
      }
    } else throw new FormulaError("Expected expression");
    while (PRECEDENCE[peek()] !== undefined && PRECEDENCE[peek()] >= min) {
      const op = take().value;
      const right = expressionAt(PRECEDENCE[op] + (op === "^" ? 0 : 1));
      left = { kind: "binary", op, left, right };
    }
    if (min === 0 && peek() === "?") {
      take("?");
      const yes = expressionAt();
      take(":");
      left = { kind: "conditional", test: left, yes, no: expressionAt() };
    }
    depth--;
    return left;
  }
  const ast = expressionAt();
  if (cursor !== tokens.length)
    throw new FormulaError("Unexpected input after expression");
  return ast;
}
const empty = (value) =>
  value === null ||
  value === undefined ||
  value === "" ||
  (Array.isArray(value) && !value.length);
const list = (value) => (Array.isArray(value) ? value : [value]);
function evaluateFormula(
  formula,
  rowCells = {},
  properties = [],
  options = {},
) {
  const ast = typeof formula === "object" ? formula : parseFormula(formula);
  let steps = 0;
  const num = (v) => {
    const n = Number(v);
    if (!Number.isFinite(n)) throw new FormulaError("Expected a finite number");
    return n;
  };
  const functions = {
    prop: (name) => {
      const p = properties.find((p) => p.id === name || p.name === name);
      if (!p) throw new FormulaError(`Unknown property: ${name}`);
      return options.resolve ? options.resolve(p.id) : (rowCells[p.id] ?? null);
    },
    empty,
    not: (v) => !v,
    and: (...a) => a.every(Boolean),
    or: (...a) => a.some(Boolean),
    abs: (v) => Math.abs(num(v)),
    ceil: (v) => Math.ceil(num(v)),
    floor: (v) => Math.floor(num(v)),
    round: (v, digits = 0) => {
      const d = Math.max(-10, Math.min(10, num(digits)));
      return Math.round(num(v) * 10 ** d) / 10 ** d;
    },
    min: (...a) => Math.min(...a.flat().map(num)),
    max: (...a) => Math.max(...a.flat().map(num)),
    sum: (...a) => a.flat().reduce((s, n) => s + num(n), 0),
    average: (...a) => {
      const x = a.flat();
      return x.length ? x.reduce((s, n) => s + num(n), 0) / x.length : null;
    },
    toNumber: num,
    format: (v) => (v === null ? "" : String(v)),
    length: (v) => (v ?? "").length ?? 0,
    upper: (v) => String(v ?? "").toUpperCase(),
    lower: (v) => String(v ?? "").toLowerCase(),
    trim: (v) => String(v ?? "").trim(),
    concat: (...a) =>
      a.every(Array.isArray) ? a.flat() : a.map((v) => v ?? "").join(""),
    contains: (v, x) =>
      Array.isArray(v) ? v.includes(x) : String(v ?? "").includes(String(x)),
    replace: (v, from, to) => String(v ?? "").replace(String(from), String(to)),
    replaceAll: (v, from, to) =>
      String(v ?? "")
        .split(String(from))
        .join(String(to)),
    substring: (v, start, end) =>
      String(v ?? "").slice(
        num(start),
        end === undefined ? undefined : num(end),
      ),
    split: (v, separator) => String(v ?? "").split(String(separator)),
    join: (v, separator = ", ") => list(v).join(String(separator)),
    first: (v) => list(v)[0] ?? null,
    last: (v) => list(v).at(-1) ?? null,
    unique: (v) => [...new Set(list(v))],
    sort: (v) => [...list(v)].sort(),
    reverse: (v) => [...list(v)].reverse(),
    now: () => options.now || new Date().toISOString(),
    today: () => (options.now || new Date().toISOString()).slice(0, 10),
    dateAdd: (v, amount, unit) => dateShift(v, amount, unit),
    dateSubtract: (v, amount, unit) => dateShift(v, -num(amount), unit),
    dateBetween: (a, b, unit = "days") => {
      const divisor = {
        minutes: 60000,
        hours: 3600000,
        days: 86400000,
        weeks: 604800000,
      }[unit];
      if (!divisor) throw new FormulaError("Unsupported date unit");
      const result = (Date.parse(a) - Date.parse(b)) / divisor;
      if (!Number.isFinite(result)) throw new FormulaError("Invalid date");
      return Math.trunc(result);
    },
    formatDate: (v) => {
      const date = new Date(v);
      if (!Number.isFinite(date.getTime()))
        throw new FormulaError("Invalid date");
      return date.toISOString().slice(0, 10);
    },
    timestamp: (v) => {
      const time = Date.parse(v);
      if (!Number.isFinite(time)) throw new FormulaError("Invalid date");
      return time;
    },
    fromTimestamp: (v) => new Date(num(v)).toISOString(),
  };
  function dateShift(value, amount, unit) {
    const d = new Date(value);
    const units = {
      minutes: "Minutes",
      hours: "Hours",
      days: "Date",
      weeks: "Date",
      months: "Month",
      years: "FullYear",
    };
    if (!units[unit] || !Number.isFinite(d.getTime()))
      throw new FormulaError("Invalid date or unit");
    const key = units[unit];
    d[`setUTC${key}`](
      d[`getUTC${key}`]() + num(amount) * (unit === "weeks" ? 7 : 1),
    );
    return d.toISOString();
  }
  function evaluate(n) {
    if (++steps > 1000) throw new FormulaError("Evaluation limit exceeded");
    if (n.kind === "literal") return n.value;
    if (n.kind === "unary") {
      const v = evaluate(n.arg);
      return n.op === "!" || n.op === "not"
        ? !v
        : n.op === "-"
          ? -num(v)
          : num(v);
    }
    if (n.kind === "conditional")
      return evaluate(n.test) ? evaluate(n.yes) : evaluate(n.no);
    if (n.kind === "call") {
      if (n.name === "if") {
        if (n.args.length !== 3)
          throw new FormulaError("if expects three arguments");
        return evaluate(n.args[0]) ? evaluate(n.args[1]) : evaluate(n.args[2]);
      }
      if (n.name === "ifs") {
        for (let i = 0; i < n.args.length - 1; i += 2)
          if (evaluate(n.args[i])) return evaluate(n.args[i + 1]);
        return n.args.length % 2 ? evaluate(n.args.at(-1)) : null;
      }
      if (!Object.hasOwn(functions, n.name))
        throw new FormulaError(`Unsupported function: ${n.name}`);
      return functions[n.name](...n.args.map(evaluate));
    }
    const a = evaluate(n.left);
    if (n.op === "&&" || n.op === "and") return Boolean(a && evaluate(n.right));
    if (n.op === "||" || n.op === "or") return Boolean(a || evaluate(n.right));
    const b = evaluate(n.right);
    switch (n.op) {
      case "+":
        return typeof a === "string" || typeof b === "string"
          ? String(a ?? "") + String(b ?? "")
          : num(a) + num(b);
      case "-":
        return num(a) - num(b);
      case "*":
        return num(a) * num(b);
      case "/":
        if (!num(b)) throw new FormulaError("Division by zero");
        return num(a) / num(b);
      case "%":
        if (!num(b)) throw new FormulaError("Division by zero");
        return num(a) % num(b);
      case "^":
        return num(a) ** num(b);
      case "=":
      case "==":
        return a === b;
      case "!=":
        return a !== b;
      case ">":
        return a > b;
      case "<":
        return a < b;
      case ">=":
        return a >= b;
      case "<=":
        return a <= b;
      default:
        throw new FormulaError("Unsupported operator");
    }
  }
  const result = evaluate(ast);
  if (typeof result === "number" && !Number.isFinite(result))
    throw new FormulaError("Result is not finite");
  if (JSON.stringify(result)?.length > 65536)
    throw new FormulaError("Result is too large");
  return result;
}
module.exports = { evaluateFormula, parseFormula, FormulaError };
