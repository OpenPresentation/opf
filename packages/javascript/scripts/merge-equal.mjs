// The validators Ajv generates hold the same function many times: a definition reached from its schema, from a union branch compiled on its
// own and from another schema is compiled each time. This keeps one of each.
//
// Two top-level declarations are the same when their source is the same after every name of a top-level declaration in it is replaced by the
// group of the declaration it names. The groups start as large as possible (all names alike) and are split until nothing changes, so two
// sets of functions that call each other in a circle are merged too, as two equal automata are. What a function is given after its
// declaration (`validate12.evaluated = {...}`) is part of it. The generated code is synchronous and each call reads `.errors` of the function
// it has just called, so which of two equal functions ran cannot be told.
import { createRequire } from 'node:module';

const ts = createRequire(import.meta.url)('typescript');

/** `source` (a script of `const` declarations, functions and assignments, as Ajv writes it) without its repeated declarations. */
export function mergeEqualDeclarations(source) {
  const file = ts.createSourceFile('validators.js', source, ts.ScriptTarget.Latest, true, ts.ScriptKind.JS);
  if (file.parseDiagnostics.length) throw new Error('merge-equal: the generated validators do not parse.');
  const { SyntaxKind } = ts;

  // The declarations by name, and the statements that belong to no single one (`exports.a = validate1`), which stay as they are.
  const declared = new Map();
  const statements = [...file.statements].map((statement) => {
    let name;
    if (statement.kind === SyntaxKind.FunctionDeclaration) name = statement.name.text;
    else if (statement.kind === SyntaxKind.VariableStatement) {
      const { declarations, flags } = statement.declarationList;
      if (declarations.length !== 1 || declarations[0].name.kind !== SyntaxKind.Identifier || !(flags & ts.NodeFlags.Const)) throw new Error('merge-equal: a declaration that is not one constant.');
      name = declarations[0].name.text;
    }
    if (name !== undefined) {
      if (declared.has(name)) throw new Error(`merge-equal: ${name} is declared twice.`);
      declared.set(name, []);
    }
    return { statement, name };
  });

  // Each statement as its text cut at the references to declarations.
  const isKey = (node) => {
    const { parent } = node;
    return (parent.kind === SyntaxKind.PropertyAccessExpression && parent.name === node) || (parent.kind === SyntaxKind.PropertyAssignment && parent.name === node);
  };
  const cut = (statement) => {
    const texts = [], names = [];
    let at = statement.getStart(file);
    const visit = (node) => {
      if (node.kind === SyntaxKind.ShorthandPropertyAssignment && declared.has(node.name.text)) throw new Error('merge-equal: a shorthand property would lose its name.');
      if (node.kind === SyntaxKind.Identifier && declared.has(node.text) && !isKey(node)) {
        const { parent } = node, binds = parent.name === node && [SyntaxKind.VariableDeclaration, SyntaxKind.Parameter, SyntaxKind.BindingElement, SyntaxKind.FunctionDeclaration, SyntaxKind.FunctionExpression].includes(parent.kind);
        if (binds && !(parent === statement || parent.parent?.parent === statement)) throw new Error(`merge-equal: ${node.text} is declared again inside a function.`);
        texts.push(source.slice(at, node.getStart(file)));
        names.push(node.text);
        at = node.end;
      }
      ts.forEachChild(node, visit);
    };
    visit(statement);
    texts.push(source.slice(at, statement.end));
    return { texts, names };
  };
  for (const entry of statements) {
    Object.assign(entry, cut(entry.statement));
    let owner = entry.name;
    if (owner === undefined && entry.statement.kind === SyntaxKind.ExpressionStatement) {
      // `name.property = value` belongs to `name`.
      const { expression } = entry.statement, left = expression.kind === SyntaxKind.BinaryExpression ? expression.left : undefined;
      if (left?.kind === SyntaxKind.PropertyAccessExpression && left.expression.kind === SyntaxKind.Identifier && declared.has(left.expression.text)) owner = left.expression.text;
    }
    entry.owner = owner;
    if (owner !== undefined) declared.get(owner).push(entry);
  }

  let groups = new Map([...declared.keys()].map((name) => [name, 0])), count = 1;
  for (;;) {
    const ids = new Map(), next = new Map();
    for (const [name, parts] of declared) {
      const text = JSON.stringify([groups.get(name), parts.map((part) => [part.texts, part.names.map((other) => groups.get(other))])]);
      if (!ids.has(text)) ids.set(text, ids.size);
      next.set(name, ids.get(text));
    }
    groups = next;
    if (ids.size === count) break;
    count = ids.size;
  }

  const kept = new Map();
  for (const [name, group] of groups) if (!kept.has(group)) kept.set(group, name);
  const keeps = (name) => kept.get(groups.get(name));
  const out = statements.filter(({ owner }) => owner === undefined || keeps(owner) === owner).map(({ texts, names }) => texts.map((text, index) => (index < names.length ? text + keeps(names[index]) : text)).join(''));
  return { source: out.join('\n'), before: declared.size, after: kept.size };
}
