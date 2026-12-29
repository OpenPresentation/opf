// opf#509: equations. `math` holds LaTeX; this reads the part of LaTeX that OPF covers into a small tree that every engine draws from, and
// names the exact place of anything else. The drawing (MathML for the drawing engine), PowerPoint's own equations and the words of an
// equation are all written from this one tree, so they cannot disagree about what the equation says.

export type MathVariant = "normal" | "bold" | "italic" | "bold-italic" | "double-struck" | "script" | "fraktur" | "sans-serif" | "monospace";
/** How an operator stands between its neighbors. */
export type MathClass = "ord" | "op" | "bin" | "rel" | "open" | "close" | "punct";
export type MathNode =
  | { k: "row"; c: MathNode[] }
  /** A name: a variable (italic) or a function such as sin (`fn`). */
  | { k: "id"; t: string; v?: MathVariant; fn?: true }
  | { k: "num"; t: string; v?: MathVariant }
  /** An operator, relation or bracket. `big`: a sum, product or integral. `size` 1 to 4: \big to \Bigg. */
  | { k: "op"; t: string; cls: MathClass; big?: true; size?: number }
  | { k: "text"; t: string; v?: MathVariant }
  | { k: "space"; em: number }
  | { k: "frac"; a: MathNode; b: MathNode; bar: boolean; display?: boolean }
  | { k: "root"; c: MathNode; n?: MathNode }
  /** `limits`: true above and below, false beside, absent as the kind of equation asks (above and below when it stands alone). */
  | { k: "script"; base: MathNode; sub?: MathNode; sup?: MathNode; limits?: boolean; auto?: true }
  | { k: "accent"; base: MathNode; t: string; under?: true; wide?: true }
  | { k: "fence"; open: string; close: string; c: MathNode[] }
  | { k: "table"; rows: MathNode[][]; align: ("left" | "center" | "right")[]; kind: "matrix" | "aligned" | "cases" | "gathered" | "small" }
  | { k: "style"; display: boolean; c: MathNode };

export interface MathIssue {
  /** Where in the LaTeX, from 0. */
  at: number;
  length: number;
  message: string;
}
export interface ParsedMath {
  node: MathNode;
  /** The first thing OPF cannot read. The tree then holds what came before it. */
  issue?: MathIssue;
}

/** The longest equation OPF reads, in characters. */
export const MATH_MAX_LENGTH = 4000;
const MAX_DEPTH = 48;

const table = (text: string): Map<string, string> => new Map(text.trim().split(/\s+/).map((entry) => { const at = entry.lastIndexOf(":"); return [entry.slice(0, at), entry.slice(at + 1)] as [string, string]; }));
/** Letters. Capital Greek stands upright in LaTeX, small Greek slants. */
const GREEK = table(`alpha:α beta:β gamma:γ delta:δ epsilon:ϵ varepsilon:ε zeta:ζ eta:η theta:θ vartheta:ϑ iota:ι kappa:κ varkappa:ϰ lambda:λ mu:μ nu:ν xi:ξ omicron:ο
  pi:π varpi:ϖ rho:ρ varrho:ϱ sigma:σ varsigma:ς tau:τ upsilon:υ phi:ϕ varphi:φ chi:χ psi:ψ omega:ω
  Gamma:Γ Delta:Δ Theta:Θ Lambda:Λ Xi:Ξ Pi:Π Sigma:Σ Upsilon:Υ Phi:Φ Psi:Ψ Omega:Ω`);
const LETTERS = table("ell:ℓ hbar:ℏ imath:ı jmath:ȷ Re:ℜ Im:ℑ wp:℘ aleph:ℵ beth:ℶ partial:∂ nabla:∇ infty:∞ emptyset:∅ varnothing:∅ angle:∠ triangle:△ top:⊤ bot:⊥ degree:° prime:′ square:□ checkmark:✓ P:¶ S:§ dag:† ddag:‡ pounds:£ euro:€ yen:¥ cent:¢ copyright:© %:% $:$ #:# &:& _:_");
const ORDINARY = table("forall:∀ exists:∃ nexists:∄ neg:¬ lnot:¬ backslash:\\ ldots:… dots:… dotsc:… cdots:⋯ dotsb:⋯ dotsm:⋯ vdots:⋮ ddots:⋱ colon::");
const RELATIONS = table(`le:≤ leq:≤ ge:≥ geq:≥ lt:< gt:> ne:≠ neq:≠ leqslant:⩽ geqslant:⩾ ll:≪ gg:≫ approx:≈ approxeq:≊ equiv:≡ sim:∼ simeq:≃ cong:≅ propto:∝ varpropto:∝ asymp:≍ doteq:≐ triangleq:≜ coloneqq:≔ prec:≺ succ:≻ preceq:⪯ succeq:⪰
  in:∈ notin:∉ ni:∋ owns:∋ subset:⊂ supset:⊃ subseteq:⊆ supseteq:⊇ subsetneq:⊊ supsetneq:⊋ mid:∣ nmid:∤ parallel:∥ perp:⟂ vdash:⊢ dashv:⊣ models:⊨ vDash:⊨ therefore:∴ because:∵
  to:→ rightarrow:→ leftarrow:← gets:← leftrightarrow:↔ Rightarrow:⇒ Leftarrow:⇐ Leftrightarrow:⇔ implies:⟹ impliedby:⟸ iff:⟺ longrightarrow:⟶ longleftarrow:⟵ longleftrightarrow:⟷ Longrightarrow:⟹ Longleftarrow:⟸ Longleftrightarrow:⟺ mapsto:↦ longmapsto:⟼ hookrightarrow:↪ hookleftarrow:↩
  uparrow:↑ downarrow:↓ updownarrow:↕ Uparrow:⇑ Downarrow:⇓ nearrow:↗ searrow:↘ swarrow:↙ nwarrow:↖ rightleftharpoons:⇌ leftrightharpoons:⇋ rightharpoonup:⇀ leftharpoonup:↼ rightleftarrows:⇄ leadsto:⇝`);
const BINARIES = table("pm:± mp:∓ times:× div:÷ cdot:⋅ ast:∗ star:⋆ circ:∘ bullet:∙ oplus:⊕ ominus:⊖ otimes:⊗ oslash:⊘ odot:⊙ cap:∩ cup:∪ setminus:∖ smallsetminus:∖ wedge:∧ land:∧ vee:∨ lor:∨ sqcap:⊓ sqcup:⊔ uplus:⊎ dagger:† ddagger:‡ amalg:⨿ diamond:⋄ wr:≀ bowtie:⋈");
/** Signs that take limits. Those of the integral family set them beside the sign. */
const BIG = table("sum:∑ prod:∏ coprod:∐ bigcup:⋃ bigcap:⋂ bigvee:⋁ bigwedge:⋀ bigoplus:⨁ bigotimes:⨂ bigodot:⨀ biguplus:⨄ bigsqcup:⨆ int:∫ iint:∬ iiint:∭ oint:∮ oiint:∯");
const INTEGRALS = "∫∬∭∮∯";
const FUNCTIONS = new Set("arccos arcsin arctan arg cos cosh cot coth csc deg dim exp hom ker lg ln log sec sin sinh tan tanh".split(" "));
const LIMIT_FUNCTIONS = new Map([..."det gcd inf lim max min Pr sup argmax argmin".split(" ").map((name) => [name, name] as [string, string]), ["liminf", "lim inf"], ["limsup", "lim sup"]]);
const ACCENTS = table("hat:^ widehat:^ check:ˇ tilde:~ widetilde:~ acute:´ grave:` dot:˙ ddot:¨ breve:˘ bar:¯ vec:→ mathring:˚ overline:‾ underline:_ overrightarrow:→ overleftarrow:← overleftrightarrow:↔ overbrace:⏞ underbrace:⏟");
const WIDE = new Set("widehat widetilde overline underline overrightarrow overleftarrow overleftrightarrow overbrace underbrace".split(" "));
const DELIMITERS = table("{:{ }:} lbrace:{ rbrace:} lbrack:[ rbrack:] |:‖ Vert:‖ vert:| lvert:| rvert:| lVert:‖ rVert:‖ langle:⟨ rangle:⟩ lfloor:⌊ rfloor:⌋ lceil:⌈ rceil:⌉ lgroup:⟮ rgroup:⟯ backslash:\\ uparrow:↑ downarrow:↓ updownarrow:↕ Uparrow:⇑ Downarrow:⇓");
const OPENERS = new Set("([{⟨⌊⌈⟮"), CLOSERS = new Set(")]}⟩⌋⌉⟯");
const SPACES = new Map<string, number>([[",", 1 / 6], ["thinspace", 1 / 6], [":", 2 / 9], [">", 2 / 9], ["medspace", 2 / 9], [";", 5 / 18], ["thickspace", 5 / 18], ["!", -1 / 6], ["negthinspace", -1 / 6], ["enspace", 0.5], ["quad", 1], ["qquad", 2], [" ", 0.25], ["space", 0.25], ["nobreakspace", 0.25]]);
const VARIANTS = new Map<string, MathVariant>([["mathrm", "normal"], ["mathup", "normal"], ["mathbf", "bold"], ["mathit", "italic"], ["boldsymbol", "bold-italic"], ["bm", "bold-italic"], ["mathbb", "double-struck"], ["mathcal", "script"], ["mathscr", "script"], ["mathfrak", "fraktur"], ["mathsf", "sans-serif"], ["mathtt", "monospace"]]);
const TEXTS = new Map<string, MathVariant | undefined>([["text", undefined], ["textrm", undefined], ["textnormal", undefined], ["mbox", undefined], ["textbf", "bold"], ["textit", "italic"], ["textsf", "sans-serif"], ["texttt", "monospace"]]);
const SIZES = new Map<string, [number, MathClass]>([["big", 1], ["Big", 2], ["bigg", 3], ["Bigg", 4]].flatMap(([name, size]) => ([["", "ord"], ["l", "open"], ["r", "close"], ["m", "rel"]] as const).map(([side, cls]) => [`${name}${side}`, [size as number, cls as MathClass]] as [string, [number, MathClass]])));
const NEGATED = new Map([["=", "≠"], ["∈", "∉"], ["∋", "∌"], ["∣", "∤"], ["∥", "∦"], ["≡", "≢"], ["∼", "≁"], ["≈", "≉"], ["≅", "≇"], ["<", "≮"], [">", "≯"], ["≤", "≰"], ["≥", "≱"], ["⊂", "⊄"], ["⊃", "⊅"], ["⊆", "⊈"], ["⊇", "⊉"], ["∃", "∄"], ["→", "↛"], ["←", "↚"], ["⇒", "⇏"], ["⇔", "⇎"]]);
const ENVIRONMENTS = new Map<string, { kind: Extract<MathNode, { k: "table" }>["kind"]; open?: string; close?: string; align?: ("left" | "center" | "right")[] }>([
  ["matrix", { kind: "matrix" }], ["pmatrix", { kind: "matrix", open: "(", close: ")" }], ["bmatrix", { kind: "matrix", open: "[", close: "]" }], ["Bmatrix", { kind: "matrix", open: "{", close: "}" }],
  ["vmatrix", { kind: "matrix", open: "|", close: "|" }], ["Vmatrix", { kind: "matrix", open: "‖", close: "‖" }], ["smallmatrix", { kind: "small" }], ["array", { kind: "matrix" }], ["cases", { kind: "cases", open: "{", close: "", align: ["left", "left"] }],
  ...["aligned", "align", "align*", "split"].map((name) => [name, { kind: "aligned" as const, align: ["right" as const, "left" as const] }] as [string, { kind: "aligned"; align: ("left" | "center" | "right")[] }]),
  ...["gathered", "gather", "gather*", "equation", "equation*"].map((name) => [name, { kind: "gathered" as const }] as [string, { kind: "gathered" }]),
]);
/** Characters that may stand in an equation as they are, with what they are. */
const SIGNS = new Map<string, MathClass>([
  ...[...RELATIONS.values()].map((sign) => [sign, "rel"] as const), ...[...BINARIES.values()].map((sign) => [sign, "bin"] as const), ...[...NEGATED.values()].map((sign) => [sign, "rel"] as const),
  ["=", "rel"], [":", "rel"], ["+", "bin"], ["−", "bin"], ["·", "bin"], ["/", "ord"], ["|", "ord"], ["‖", "ord"], ["!", "close"], ["?", "close"], [",", "punct"], [";", "punct"], [".", "ord"], ["@", "ord"], ['"', "ord"],
  ...["∀", "∃", "∄", "¬", "…", "⋯", "⋮", "⋱"].map((sign) => [sign, "ord"] as const),
]);
const BIG_SIGNS = new Set(BIG.values());
const LETTER_SIGNS = new Set([...LETTERS.values()].filter((sign) => !/[%$#&_]/.test(sign)));
/** Letters and punctuation the equation font has: Latin, Greek and Cyrillic. */
const FONT_LETTERS = /^[ -~\u00a0-\u00b7\u00b9-\u017f\u0391-\u03a1\u03a3-\u03c9\u03d1\u03d5\u03d6\u03f0\u03f1\u03f5\u0400-\u045f\u0490\u0491\u2006\u2013\u2014\u2018-\u201e\u2022\u2026\u2030\u2032\u2033\u20ac]$/u;
/** Whether OPF can draw a character in an equation. The build of the equation engine keeps the outlines of these alone. */
export const mathDraws = (char: string): boolean => FONT_LETTERS.test(char) || SIGNS.has(char) || BIG_SIGNS.has(char) || LETTER_SIGNS.has(char) || OPENERS.has(char) || CLOSERS.has(char) || EXTRA_SIGNS.has(char);
const EXTRA_SIGNS = new Set([...DELIMITERS.values(), ...ACCENTS.values(), ...ORDINARY.values()]);

class Stop extends Error { constructor(readonly issue: MathIssue) { super(issue.message); } }
const row = (c: MathNode[]): MathNode => (c.length === 1 ? c[0]! : { k: "row", c });
const plain = (text: string) => (/^\p{L}$/u.test(text) ? `\\${text}` : text);

class Reader {
  at = 0;
  depth = 0;
  constructor(readonly source: string) {}

  fail(message: string, at = this.at, length = 1): never { throw new Stop({ at, length: Math.max(1, Math.min(length, this.source.length - at)), message }); }
  skip() { while (/\s/.test(this.source[this.at] ?? "")) this.at++; }
  /** The next command or character, without taking it. */
  peek(): { text: string; command?: string; end: number } | undefined {
    this.skip();
    const from = this.at, first = this.source[from];
    if (first === undefined) return undefined;
    if (first !== "\\") { const text = String.fromCodePoint(this.source.codePointAt(from)!); return { text, end: from + text.length }; }
    const name = /^\\([A-Za-z]+\*?|[\s\S])/.exec(this.source.slice(from, from + 64))?.[1];
    if (name === undefined) this.fail("The equation ends in a lone backslash.");
    const command = /\*$/.test(name) && !["operatorname*"].includes(name) ? name.slice(0, -1) : name;
    return { text: `\\${command}`, command, end: from + 1 + command.length };
  }
  take() { const token = this.peek()!; this.at = token.end; return token; }
  is(text: string) { return this.peek()?.text === text; }

  /** Everything up to one of `ends`, which is not taken. */
  list(ends: (token: { text: string; command?: string }) => boolean, variant?: MathVariant): MathNode[] {
    if (++this.depth > MAX_DEPTH) this.fail("The equation is nested too deeply.");
    const out: MathNode[] = [];
    for (;;) {
      const token = this.peek();
      if (!token || ends(token)) break;
      if (token.command === "displaystyle" || token.command === "textstyle") {
        this.take();
        out.push({ k: "style", display: token.command === "displaystyle", c: row(this.list(ends, variant)) });
        break;
      }
      const node = this.scripts(this.atom(variant), variant);
      if (node) out.push(node);
    }
    this.depth--;
    return out;
  }
  /** What a command works on: the next atom, or the words between { and }. */
  argument(of: string, variant?: MathVariant): MathNode {
    const from = this.at, token = this.peek();
    if (!token || token.text === "}" || token.text === "&" || token.text === "\\\\" || token.text === "^" || token.text === "_") this.fail(`${of} needs something after it, such as ${of}{x}.`, from, 1);
    return this.atom(variant) ?? this.fail(`${of} needs something after it, such as ${of}{x}.`, from, 1);
  }
  /** The words between { and }, exactly as written. */
  raw(of: string): { text: string; at: number } {
    this.skip();
    if (this.source[this.at] !== "{") this.fail(`${of} needs its words between { and }.`);
    const from = ++this.at;
    let depth = 1, text = "";
    for (; this.at < this.source.length; this.at++) {
      const char = this.source[this.at]!, next = this.source[this.at + 1] ?? "";
      if (char === "\\") {
        if (!/[%$#&_{} ]/.test(next)) this.fail(`Inside ${of} OPF reads plain words only.`, this.at, 2);
        text += next; this.at++; continue;
      }
      if (char === "$") this.fail(`Inside ${of} OPF reads plain words only.`);
      if (char === "{") depth++;
      else if (char === "}" && --depth === 0) { this.at++; return { text, at: from }; }
      const whole = String.fromCodePoint(this.source.codePointAt(this.at)!);
      if (!/\s/.test(whole) && !mathDraws(whole)) this.fail(`The equation font has no "${whole}". It has Latin, Greek and Cyrillic letters.`, this.at, whole.length);
      if (char !== "{" && char !== "}") text += char === "~" ? " " : /\s/.test(char) ? " " : char;
    }
    return this.fail("A { is never closed.", from - 1);
  }
  delimiter(of: string): string {
    const from = this.at, token = this.peek();
    if (!token) this.fail(`${of} needs a bracket after it, such as ${of}(.`, from);
    this.take();
    if (token.command !== undefined) return DELIMITERS.get(token.command) ?? this.fail(`${token.text} is not a bracket.`, token.end - token.text.length, token.text.length);
    if (token.text === ".") return "";
    if ("()[]|/⟨⟩⌊⌋⌈⌉‖<>".includes(token.text)) return token.text === "<" ? "⟨" : token.text === ">" ? "⟩" : token.text;
    return this.fail(`${token.text} is not a bracket. For a curly bracket write \\{ or \\}.`, token.end - token.text.length);
  }

  scripts(base: MathNode | undefined, variant?: MathVariant): MathNode | undefined {
    let sub: MathNode | undefined, sup: MathNode | undefined, limits: boolean | undefined, primes = "";
    for (;;) {
      const token = this.peek();
      if (token?.command === "limits" || token?.command === "nolimits") {
        if (!base || !(base.k === "op" && base.big) && !(base.k === "id" && base.fn)) this.fail(`${token.text} belongs after a sum, an integral or a function such as \\lim.`, this.at, token.text.length);
        this.take(); limits = token.command === "limits";
      } else if (token?.text === "'" || token?.text === "’" || token?.text === "′") { if (sup) this.fail("Write the prime before the ^.", this.at); this.take(); primes += "′"; }
      else if (token?.text === "_" || token?.text === "^") {
        const from = this.at;
        if (token.text === "_" ? sub : sup) this.fail(`Two ${token.text} in a row. Put them in brackets: {x${token.text}2}${token.text}3.`, from);
        this.take();
        const value = this.argument(token.text, variant);
        if (token.text === "_") sub = value; else sup = value;
      } else break;
    }
    if (primes) { const prime: MathNode = { k: "op", t: primes, cls: "ord" }; sup = sup ? { k: "row", c: [prime, sup] } : prime; }
    if (!sub && !sup) return base;
    const wide = base?.k === "op" && base.big ? !INTEGRALS.includes(base.t) : base?.k === "id" && base.fn ? LIMIT_NAMES.has(base.t) || base.v === "bold" : base?.k === "accent" && (base.t === "⏞" || base.t === "⏟");
    return { k: "script", base: base ?? { k: "row", c: [] }, ...(sub ? { sub } : {}), ...(sup ? { sup } : {}), ...(limits !== undefined ? { limits } : base?.k === "accent" && wide ? { limits: true } : wide || this.star ? { auto: true as const } : {}) };
  }
  /** \operatorname* takes limits like \lim. */
  star = false;

  atom(variant?: MathVariant): MathNode | undefined {
    this.star = false;
    const token = this.take(), from = token.end - token.text.length;
    return token.command === undefined ? this.character(token.text, from, variant) : this.command(token.command, from, variant);
  }

  character(char: string, from: number, variant?: MathVariant): MathNode | undefined {
    if (char === "{") {
      const inner = this.list((token) => token.text === "}", variant);
      if (!this.is("}")) this.fail("A { is never closed.", from);
      this.take();
      return inner.length === 1 ? inner[0] : { k: "row", c: inner };
    }
    if (/[0-9]/.test(char) || (char === "." && /[0-9]/.test(this.source[from + 1] ?? ""))) {
      const text = /^(?:[0-9]+(?:\{,\}[0-9]{3})*(?:\.[0-9]+)?|\.[0-9]+)/.exec(this.source.slice(from))![0];
      this.at = from + text.length;
      return { k: "num", t: text.replaceAll("{,}", ","), ...(variant && variant !== "normal" && variant !== "italic" ? { v: variant } : {}) };
    }
    switch (char) {
      case "}": return this.fail("This } closes nothing.", from);
      case "^": case "_": { this.at = from; return { k: "row", c: [] }; }
      case "'": case "’": case "′": { this.at = from; return { k: "row", c: [] }; }
      case "&": return this.fail("& separates columns and belongs inside an environment such as \\begin{aligned}. For the sign itself write \\&.", from);
      case "%": return this.fail("% starts a comment in LaTeX. For the sign itself write \\%.", from);
      case "$": return this.fail("Leave out the $ around an equation. For the sign itself write \\$.", from);
      case "#": return this.fail("For the sign itself write \\#.", from);
      case "~": return { k: "space", em: 0.25 };
      case "-": case "−": return { k: "op", t: "−", cls: "bin" };
      case "*": return { k: "op", t: "∗", cls: "bin" };
    }
    if (OPENERS.has(char)) return { k: "op", t: char, cls: "open" };
    if (CLOSERS.has(char)) return { k: "op", t: char, cls: "close" };
    if (BIG_SIGNS.has(char)) return { k: "op", t: char, cls: "op", big: true };
    const cls = SIGNS.get(char);
    if (cls) return { k: "op", t: char, cls };
    if (LETTER_SIGNS.has(char)) return { k: "id", t: char, v: "normal" };
    if (/\p{L}/u.test(char) && mathDraws(char)) return this.letter(char, variant);
    return this.fail(`OPF cannot draw "${char}" in an equation. Put words in \\text{…}.`, from, char.length);
  }
  letter(char: string, variant?: MathVariant): MathNode {
    const upright = /[\u0391-\u03a9]/.test(char) || !/[A-Za-z\u03b1-\u03f5ıȷ]/.test(char);
    if (variant === "bold-italic" && upright) return { k: "id", t: char, v: "bold" };
    const v = variant ?? (upright ? "normal" : undefined);
    return { k: "id", t: char, ...(v && v !== "italic" ? { v } : {}) };
  }

  command(name: string, from: number, variant?: MathVariant): MathNode | undefined {
    const text = `\\${name}`, length = text.length;
    const space = SPACES.get(/^\s$/.test(name) ? " " : name);
    if (space !== undefined) return { k: "space", em: space };
    const greek = GREEK.get(name);
    if (greek) return this.letter(greek, variant);
    const letter = LETTERS.get(name);
    if (letter) return letter === "′" ? { k: "op", t: letter, cls: "ord" } : { k: "id", t: letter, v: "normal" };
    const big = BIG.get(name);
    if (big) return { k: "op", t: big, cls: "op", big: true };
    if (FUNCTIONS.has(name)) return { k: "id", t: name, v: "normal", fn: true };
    const limit = LIMIT_FUNCTIONS.get(name);
    if (limit) return { k: "id", t: limit, v: "normal", fn: true };
    const relation = RELATIONS.get(name);
    if (relation) return { k: "op", t: relation, cls: "rel" };
    const binary = BINARIES.get(name);
    if (binary) return { k: "op", t: binary, cls: "bin" };
    const sized = SIZES.get(name);
    if (sized) { const t = this.delimiter(text); return { k: "op", t, cls: sized[1], size: sized[0] }; }
    const ordinary = ORDINARY.get(name);
    if (ordinary) return { k: "op", t: ordinary, cls: name === "colon" ? "punct" : "ord" };
    const bracket = DELIMITERS.get(name);
    if (bracket) return { k: "op", t: bracket, cls: OPENERS.has(bracket) || /^l[vV]/.test(name) ? "open" : CLOSERS.has(bracket) || /^r[vV]/.test(name) ? "close" : "ord" };
    const style = VARIANTS.get(name);
    if (style) {
      const inner = this.argument(text, style);
      // \mathrm{GDP} is one name, not three variables.
      const letters = inner.k === "row" && inner.c.length > 1 && inner.c.every((node) => (node.k === "id" && !node.fn && /^[A-Za-z]$/.test(node.t)) || node.k === "num");
      return letters && style !== "bold-italic" && style !== "double-struck" && style !== "script" && style !== "fraktur" && style !== "italic" ? { k: "id", t: (inner.c as { t: string }[]).map((node) => node.t).join(""), v: style } : inner;
    }
    if (TEXTS.has(name)) { const v = TEXTS.get(name); return { k: "text", t: this.raw(text).text, ...(v ? { v } : {}) }; }
    const accent = ACCENTS.get(name);
    if (accent) return { k: "accent", base: this.argument(text, variant), t: accent, ...(name === "underline" || name === "underbrace" ? { under: true as const } : {}), ...(WIDE.has(name) ? { wide: true as const } : {}) };
    switch (name) {
      case "frac": case "dfrac": case "tfrac": case "cfrac": case "binom": case "dbinom": case "tbinom": {
        const a = this.argument(text, variant), b = this.argument(text, variant), display = /^[dc]/.test(name) ? true : name[0] === "t" ? false : undefined;
        const frac: MathNode = { k: "frac", a, b, bar: !name.endsWith("binom"), ...(display === undefined ? {} : { display }) };
        return name.endsWith("binom") ? { k: "fence", open: "(", close: ")", c: [frac] } : frac;
      }
      case "sqrt": {
        let n: MathNode | undefined;
        if (this.is("[")) {
          const open = this.at; this.take();
          n = row(this.list((token) => token.text === "]", variant));
          if (!this.is("]")) this.fail("A [ is never closed.", open);
          this.take();
        }
        return { k: "root", c: this.argument(text, variant), ...(n ? { n } : {}) };
      }
      case "left": {
        const open = this.delimiter(text), c = this.list((token) => token.command === "right", variant);
        if (this.peek()?.command !== "right") this.fail("This \\left has no \\right.", from, length);
        this.take();
        return { k: "fence", open, close: this.delimiter("\\right"), c };
      }
      case "right": return this.fail("This \\right has no \\left before it.", from, length);
      case "middle": return { k: "op", t: this.delimiter(text), cls: "rel", size: 0 };
      case "operatorname": case "operatorname*": {
        const { text: words } = this.raw(text);
        const node: MathNode = { k: "id", t: words.trim(), v: "normal", fn: true };
        this.star = name.endsWith("*");
        return node;
      }
      case "overset": case "stackrel": { const over = this.argument(text, variant), base = this.argument(text, variant); return { k: "script", base, sup: over, limits: true }; }
      case "underset": { const under = this.argument(text, variant), base = this.argument(text, variant); return { k: "script", base, sub: under, limits: true }; }
      case "xrightarrow": case "xleftarrow": {
        let sub: MathNode | undefined;
        if (this.is("[")) { const open = this.at; this.take(); sub = row(this.list((token) => token.text === "]", variant)); if (!this.is("]")) this.fail("A [ is never closed.", open); this.take(); }
        return { k: "script", base: { k: "op", t: name === "xrightarrow" ? "→" : "←", cls: "rel", size: -1 }, sup: this.argument(text, variant), ...(sub ? { sub } : {}), limits: true };
      }
      case "not": {
        const target = this.atom(variant);
        const sign = target?.k === "op" ? NEGATED.get(target.t) : undefined;
        if (!sign || target?.k !== "op") this.fail("OPF has no crossed-out form of this sign.", from, this.at - from);
        return { ...target, t: sign };
      }
      case "bmod": return { k: "row", c: [{ k: "space", em: 2 / 9 }, { k: "id", t: "mod", v: "normal" }, { k: "space", em: 2 / 9 }] };
      case "pmod": return { k: "row", c: [{ k: "space", em: 1 }, { k: "op", t: "(", cls: "open" }, { k: "id", t: "mod", v: "normal" }, { k: "space", em: 1 / 3 }, this.argument(text, variant), { k: "op", t: ")", cls: "close" }] };
      case "substack": {
        this.skip();
        const open = this.at;
        if (!this.is("{")) this.fail("\\substack needs its lines between { and }.");
        this.take();
        const rows = this.rows((token) => token.text === "}", variant);
        if (!this.is("}")) this.fail("A { is never closed.", open);
        this.take();
        return { k: "table", rows, align: ["center"], kind: "small" };
      }
      case "begin": return this.environment(from, variant);
      case "end": return this.fail("This \\end has no \\begin before it.", from, length);
      case "\\": return this.fail("\\\\ starts a new line and belongs inside an environment such as \\begin{aligned}.", from, 2);
      case "limits": case "nolimits": return this.fail(`${text} belongs after a sum, an integral or a function such as \\lim.`, from, length);
      case "(": case ")": case "[": case "]": return this.fail(`Leave out the ${text} around an equation.`, from, length);
      case "tag": case "label": case "ref": return this.fail(`OPF does not number equations, so ${text} has no place. Write the number in a text beside it.`, from, length);
      case "newcommand": case "def": case "renewcommand": case "DeclareMathOperator": return this.fail("OPF equations have no commands of your own. Write each one out.", from, length);
    }
    return this.fail(`OPF does not know ${plain(text)}.${near(name)}`, from, length);
  }

  rows(ends: (token: { text: string; command?: string }) => boolean, variant?: MathVariant): MathNode[][] {
    const rows: MathNode[][] = [[]];
    for (;;) {
      rows.at(-1)!.push(row(this.list((token) => token.text === "&" || token.command === "\\" || ends(token), variant)));
      const token = this.peek();
      if (token?.text === "&") { this.take(); continue; }
      if (token?.command === "\\") {
        this.take();
        // \\[4pt] sets the space after the line; OPF spaces the lines itself.
        const gap = /^\s*\[\s*-?[\d.]+\s*(?:pt|em|ex|mm|cm|in|px|pc|mu)\s*\]/.exec(this.source.slice(this.at));
        if (gap) this.at += gap[0].length;
        if (this.peek() && !ends(this.peek()!)) rows.push([]);
        continue;
      }
      return rows;
    }
  }
  environment(from: number, variant?: MathVariant): MathNode {
    const { text: name } = this.raw("\\begin"), spec = ENVIRONMENTS.get(name);
    if (!spec) this.fail(`OPF does not know the environment ${name}. It has ${[...ENVIRONMENTS.keys()].filter((key) => !key.endsWith("*") && !["align", "gather", "split", "equation"].includes(key)).join(", ")}.`, from, this.at - from);
    let align = spec.align;
    if (name === "array") {
      const { text: columns, at } = this.raw("\\begin{array}"), bad = /[^lcr\s]/.exec(columns);
      if (bad) this.fail(`Columns are l, c or r. OPF draws no lines between them.`, at + bad.index);
      align = [...columns.replace(/\s/g, "")].map((column) => (column === "l" ? "left" : column === "r" ? "right" : "center"));
    }
    const rows = this.rows((token) => token.command === "end", variant), at = this.at;
    if (this.peek()?.command !== "end") this.fail(`\\begin{${name}} has no \\end{${name}}.`, from, 6);
    this.take();
    const { text: closed } = this.raw("\\end");
    if (closed !== name) this.fail(`\\begin{${name}} ends with \\end{${closed}}.`, at, this.at - at);
    const width = Math.max(...rows.map((cells) => cells.length));
    if (spec.kind === "gathered" && rows.length === 1 && width === 1) return rows[0]![0]!;
    const node: MathNode = { k: "table", rows, align: Array.from({ length: width }, (_, index) => (align?.length ? align[index % align.length]! : "center")), kind: spec.kind };
    return spec.open !== undefined ? { k: "fence", open: spec.open, close: spec.close!, c: [node] } : node;
  }
}
const LIMIT_NAMES = new Set(LIMIT_FUNCTIONS.values());

let signs: Map<string, string> | undefined;
/** The LaTeX of one sign or function name that an equation of another program holds (`≤` is `\le`, `sin` is `\sin`), or undefined. */
export function mathSignToTex(sign: string): string | undefined {
  if (!signs) {
    signs = new Map();
    for (const list of [GREEK, LETTERS, ORDINARY, RELATIONS, BINARIES, BIG, DELIMITERS]) for (const [name, char] of list) if (!signs.has(char)) signs.set(char, `\\${name}`);
    for (const [name, words] of LIMIT_FUNCTIONS) signs.set(words, name.startsWith("arg") ? `\\operatorname*{${name}}` : `\\${name}`);
    for (const name of FUNCTIONS) signs.set(name, `\\${name}`);
    for (const [sign, crossed] of NEGATED) if (!signs.has(crossed)) signs.set(crossed, `\\not${signs.get(sign) ?? sign}`);
    for (const [char, tex] of [["−", "-"], ["∗", "*"], ["·", "\\cdot"], ["|", "|"], ["/", "/"], ["[", "["], ["]", "]"], [":", ":"], ["<", "<"], [">", ">"], ["‖", "\\|"]] as const) signs.set(char, tex);
  }
  return signs.get(sign);
}

const KNOWN = [...new Set([...GREEK, ...LETTERS, ...ORDINARY, ...RELATIONS, ...BINARIES, ...BIG, ...LIMIT_FUNCTIONS, ...ACCENTS, ...DELIMITERS].map(([name]) => name)), ...FUNCTIONS, ...VARIANTS.keys(), ...TEXTS.keys(), ...SIZES.keys(),
  "frac", "dfrac", "tfrac", "binom", "sqrt", "left", "right", "operatorname", "overset", "underset", "stackrel", "xrightarrow", "substack", "begin"].filter((name) => /^[A-Za-z]{2,}$/.test(name));
/** " Did you mean \frac?" for a name one letter away from one OPF knows. */
function near(name: string): string {
  if (name.length < 3) return "";
  const distance = (a: string, b: string) => {
    let line = Array.from({ length: b.length + 1 }, (_, index) => index);
    for (let i = 1; i <= a.length; i++) { const next = [i]; for (let j = 1; j <= b.length; j++) next[j] = Math.min(next[j - 1]! + 1, line[j]! + 1, line[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1)); line = next; }
    return line[b.length]!;
  };
  const best = KNOWN.filter((known) => Math.abs(known.length - name.length) <= 1).map((known) => [known, distance(name, known)] as const).filter(([, far]) => far <= 1)[0];
  return best ? ` Did you mean \\${best[0]}?` : "";
}

const read = new Map<string, ParsedMath>();
/** Reads LaTeX as OPF draws it. `issue` names the first thing it cannot read and where. */
export function parseMath(source: string): ParsedMath {
  const known = read.get(source);
  if (known) return known;
  const parsed = readMath(source);
  if (read.size > 500) read.clear();
  read.set(source, parsed);
  return parsed;
}
function readMath(source: string): ParsedMath {
  source = source.normalize("NFC");
  const reader = new Reader(source), empty: MathNode = { k: "row", c: [] };
  if (source.length > MATH_MAX_LENGTH) return { node: empty, issue: { at: MATH_MAX_LENGTH, length: 1, message: `The equation is longer than ${MATH_MAX_LENGTH} characters.` } };
  if (!source.trim()) return { node: empty, issue: { at: 0, length: 1, message: "The equation is empty." } };
  try { return { node: row(reader.list(() => false)) }; } catch (error) {
    if (error instanceof Stop) return { node: empty, issue: error.issue };
    throw error;
  }
}

const xml = (text: string) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const SIZE_EM = [0, 1.2, 1.8, 2.4, 3];
/** An equation as MathML. `display`: it stands alone; false: it sits in a line of text. */
export function mathToMathML(node: MathNode, { display = true }: { display?: boolean } = {}): string {
  const variant = (v: MathVariant | undefined) => (v ? ` mathvariant="${v}"` : "");
  const all = (nodes: MathNode[]) => nodes.map(write).join("");
  const one = (value: MathNode) => (value.k === "row" ? `<mrow>${all(value.c)}</mrow>` : write(value));
  const bracket = (sign: string, side: "prefix" | "postfix") => (sign ? `<mo fence="true" stretchy="true" symmetric="true" form="${side}" data-mjx-texclass="${side === "prefix" ? "OPEN" : "CLOSE"}">${xml(sign)}</mo>` : "");
  const write = (value: MathNode): string => {
    switch (value.k) {
      case "row": return value.c.length ? `<mrow>${all(value.c)}</mrow>` : "<mrow></mrow>";
      case "id": return value.fn ? `<mo form="prefix" movablelimits="true" mathvariant="normal" data-mjx-texclass="OP">${xml(value.t.replace(/ /g, "\u2006"))}</mo>` : `<mi${variant(value.v ?? ([...value.t].length > 1 ? "normal" : undefined))}>${xml(value.t)}</mi>`;
      case "num": return `<mn${variant(value.v)}>${xml(value.t)}</mn>`;
      case "text": return `<mtext${variant(value.v)}>${xml(value.t.replace(/ /g, "\u00a0"))}</mtext>`;
      case "space": return `<mspace width="${Number(value.em.toFixed(4))}em"></mspace>`;
      case "op": {
        const cls = ` data-mjx-texclass="${value.cls.toUpperCase()}"`;
        if (value.size === 0) return `<mo stretchy="true" symmetric="true" fence="true"${cls}>${xml(value.t)}</mo>`;
        if (value.size === -1) return `<mo stretchy="true" minsize="3em"${cls}>${xml(value.t)}</mo>`;
        if (value.size) return `<mo stretchy="true" symmetric="true" minsize="${SIZE_EM[value.size]}em" maxsize="${SIZE_EM[value.size]}em"${cls}>${xml(value.t)}</mo>`;
        return `<mo${value.big ? "" : ' stretchy="false"'}${value.big && !INTEGRALS.includes(value.t) ? ' movablelimits="true"' : ""}${cls}>${xml(value.t)}</mo>`;
      }
      case "frac": {
        const frac = `<mfrac${value.bar ? "" : ' linethickness="0"'}>${one(value.a)}${one(value.b)}</mfrac>`;
        return value.display === undefined ? frac : `<mstyle displaystyle="${value.display}" scriptlevel="0">${frac}</mstyle>`;
      }
      case "root": return value.n ? `<mroot>${one(value.c)}${one(value.n)}</mroot>` : `<msqrt>${one(value.c)}</msqrt>`;
      case "script": {
        const over = value.limits ?? value.auto, base = value.base.k === "row" && !value.base.c.length ? "<mrow></mrow>" : one(value.base), { sub, sup } = value;
        const fixed = value.limits === true ? base.replace(' movablelimits="true"', ' movablelimits="false"') : value.limits === false ? base.replace(' movablelimits="true"', "") : base;
        const [both, below, above] = over ? ["munderover", "munder", "mover"] : ["msubsup", "msub", "msup"];
        const script = sub && sup ? `<${both}>${fixed}${one(sub)}${one(sup)}</${both}>` : sub ? `<${below}>${fixed}${one(sub)}</${below}>` : `<${above}>${fixed}${one(sup!)}</${above}>`;
        return script;
      }
      case "accent": {
        const name = value.under ? "munder" : "mover", stretchy = value.wide ? "true" : "false";
        return `<${name} ${value.under ? "accentunder" : "accent"}="${value.t === "⏞" || value.t === "⏟" ? "false" : "true"}">${one(value.base)}<mo stretchy="${stretchy}">${xml(value.t)}</mo></${name}>`;
      }
      case "fence": return `<mrow data-mjx-texclass="INNER">${bracket(value.open, "prefix")}${all(value.c)}${bracket(value.close, "postfix")}</mrow>`;
      case "table": {
        const gaps = value.kind === "aligned" ? value.align.slice(1).map((_, index) => (index % 2 ? "2em" : "0em")).join(" ") : value.kind === "small" ? "0.333em" : "1em";
        const cells = (value.kind === "aligned" ? (cell: MathNode, index: number) => (index % 2 ? `<mrow><mi></mi>${one(cell)}</mrow>` : one(cell)) : one) as (cell: MathNode, index: number) => string;
        const drawn = `<mtable columnalign="${value.align.join(" ")}"${value.align.length > 1 ? ` columnspacing="${gaps}"` : ""} rowspacing="${value.kind === "aligned" || value.kind === "gathered" ? "0.3em" : value.kind === "small" ? "0.1em" : "0.2em"}"${value.kind === "aligned" || value.kind === "gathered" ? ' displaystyle="true"' : ""}>${value.rows.map((cellsOf) => `<mtr>${value.align.map((_, index) => `<mtd>${cellsOf[index] ? cells(cellsOf[index]!, index) : ""}</mtd>`).join("")}</mtr>`).join("")}</mtable>`;
        return value.kind === "small" ? `<mstyle scriptlevel="1">${drawn}</mstyle>` : drawn;
      }
      case "style": return `<mstyle displaystyle="${value.display}" scriptlevel="0">${one(value.c)}</mstyle>`;
    }
  };
  return `<math xmlns="http://www.w3.org/1998/Math/MathML"${display ? ' display="block"' : ""}>${write(node)}</math>`;
}

const zip = (from: string, to: string) => { const signs = [...to]; return new Map([...from].map((char, index) => [char, signs[index]!])); };
const SUPERSCRIPT = zip("0123456789+−=()abcdefghijklmnoprstuvwxyz", "⁰¹²³⁴⁵⁶⁷⁸⁹⁺⁻⁼⁽⁾ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖʳˢᵗᵘᵛʷˣʸᶻ"), SUBSCRIPT = zip("0123456789+−=()aehijklmnoprstuvx", "₀₁₂₃₄₅₆₇₈₉₊₋₌₍₎ₐₑₕᵢⱼₖₗₘₙₒₚᵣₛₜᵤᵥₓ");
/** An equation in one line of plain characters, such as `c = 1/50`: its name for screen readers, and the words where nothing can draw it. */
export function mathToText(node: MathNode): string {
  const raised = (text: string, map: Map<string, string>, mark: string) => ([...text].every((char) => map.has(char)) ? [...text].map((char) => map.get(char)).join("") : `${mark}${group(text)}`);
  const group = (text: string) => ([...text].length === 1 || /^(?:\p{L}+|[\d.,]+)$/u.test(text) || /^\([^()]*\)$/.test(text) ? text : `(${text})`);
  const all = (nodes: MathNode[]): string => {
    let out = "";
    nodes.forEach((node, index) => {
      const text = write(node), before = nodes[index - 1];
      const name = node.k === "id" && node.fn || (node.k === "script" && node.base.k === "id" && node.base.fn), after = before && (before.k === "id" && before.fn || (before.k === "script" && ((before.base.k === "id" && before.base.fn) || (before.base.k === "op" && before.base.big))) || (before.k === "op" && before.big));
      if (((name && out && !/[\s(]$/.test(out)) || (after && !/^\s/.test(text) && !(node.k === "op" && node.cls === "open"))) && text) out += " ";
      out += text;
    });
    return out;
  };
  const write = (value: MathNode): string => {
    switch (value.k) {
      case "row": return all(value.c);
      case "id": case "num": case "text": return value.t;
      case "space": return value.em >= 0.25 ? " " : "";
      case "op": return value.cls === "rel" ? ` ${value.t} ` : value.cls === "bin" && /[+−×÷±∓]/.test(value.t) ? ` ${value.t} ` : value.cls === "punct" ? `${value.t} ` : value.t;
      case "frac": return !value.bar ? `${tidy(write(value.a))} ¦ ${tidy(write(value.b))}` : `${group(tidy(write(value.a)))}/${group(tidy(write(value.b)))}`;
      case "root": { const n = value.n ? tidy(write(value.n)) : ""; return `${n === "3" ? "∛" : n === "4" ? "∜" : n ? `${raised(n, SUPERSCRIPT, "^")}√` : "√"}${group(tidy(write(value.c)))}`; }
      case "script": {
        const sub = value.sub && tidy(write(value.sub)), sup = value.sup && tidy(write(value.sup)), base = write(value.base);
        const gap = value.base.k === "op" && value.base.cls === "rel" ? " " : "";
        return `${gap}${value.base.k === "id" || value.base.k === "num" || value.base.k === "op" || value.base.k === "fence" ? base.trim() : group(tidy(base))}${sub ? raised(sub.replace(/ /g, ""), SUBSCRIPT, "_") : ""}${sup ? (/^′+$/.test(sup) ? sup : raised(sup.replace(/ /g, ""), SUPERSCRIPT, "^")) : ""}${gap}`;
      }
      case "accent": { const mark = ({ "^": "\u0302", "~": "\u0303", "¯": "\u0304", "‾": "\u0305", "˙": "\u0307", "¨": "\u0308", "→": "\u20d7", "ˇ": "\u030c", "´": "\u0301", "`": "\u0300", "˘": "\u0306", "˚": "\u030a", _: "\u0332" } as Record<string, string>)[value.t], base = tidy(write(value.base)); return mark && [...base].length === 1 ? `${base}${mark}` : base; }
      case "fence": return `${value.open}${tidy(all(value.c))}${value.close}`;
      case "table": return value.rows.map((cells) => tidy(cells.map((cell) => tidy(write(cell))).join(value.kind === "aligned" ? " " : ", "))).join("; ");
      case "style": return write(value.c);
    }
  };
  const tidy = (text: string) => text.replace(/\s+/g, " ").replace(/([([{]) /g, "$1").replace(/ ([)\]}])/g, "$1").replace(/(^|[([{=<>≤≥,] ?)([−+±]) /g, "$1$2").trim();
  return tidy(write(node));
}
