import { extname } from "node:path";
import ts from "typescript";
import { checkDependency, checkManifest } from "./dependencies.ts";
import { readSource } from "./files.ts";
import { report } from "./report.ts";

const scriptPattern = /\.(?:[cm]?js|jsx|[cm]?ts|tsx)$/;
const limitedPattern = /\.(?:ts|tsx|js|mjs|cjs|css|rs|py)$/;
const maxLines = 400;

export interface SourceViolation {
  offset: number;
  message: string;
}

function checkLineCount(source: string, violations: SourceViolation[]): void {
  const lines =
    source.split("\n").length - Number(source === "" || source.endsWith("\n"));
  if (lines <= maxLines) return;
  const offset = source.split("\n", maxLines).join("\n").length + 1;
  violations.push({
    offset,
    message: `File has ${lines} lines (limit: ${maxLines}). Split it by responsibility.`,
  });
}

function checkTs(
  file: string,
  source: string,
  ast: ts.SourceFile,
  violations: SourceViolation[],
  verifyDependencies: boolean,
): void {
  const scanner = ts.createScanner(
    ts.ScriptTarget.Latest,
    false,
    ast.languageVariant,
    source,
  );

  function scanTrivia(start: number, end: number): void {
    scanner.setTextPos(start);
    for (
      let token = scanner.scan();
      scanner.getTokenPos() < end;
      token = scanner.scan()
    ) {
      if (
        token === ts.SyntaxKind.SingleLineCommentTrivia ||
        token === ts.SyntaxKind.MultiLineCommentTrivia
      ) {
        violations.push({
          offset: scanner.getTokenPos(),
          message: "Remove the source comment and put explanations in docs/.",
        });
      }
    }
  }

  function scanTokens(node: ts.Node): void {
    const children = node.getChildren(ast);
    if (children.length > 0) {
      for (const child of children) scanTokens(child);
    } else {
      const start = node.getStart(ast);
      if (node.pos < start) scanTrivia(node.pos, start);
    }
  }

  function visitNode(node: ts.Node): void {
    const offset = node.getStart(ast);
    if (node.kind === ts.SyntaxKind.AnyKeyword) {
      violations.push({
        offset,
        message: "Use a concrete type or validate unknown at the boundary.",
      });
    }
    if (ts.isAsExpression(node) || ts.isTypeAssertionExpression(node)) {
      let expression: ts.Expression = node.expression;
      while (ts.isParenthesizedExpression(expression)) {
        expression = expression.expression;
      }
      if (
        ts.isAsExpression(expression) ||
        ts.isTypeAssertionExpression(expression)
      ) {
        let type: ts.TypeNode = expression.type;
        while (ts.isParenthesizedTypeNode(type)) type = type.type;
        if (type.kind === ts.SyntaxKind.UnknownKeyword) {
          violations.push({
            offset,
            message:
              "Remove the double assertion through unknown and validate the value.",
          });
        }
      }
    }
    if (
      ts.isIdentifier(node) &&
      ["xit", "xtest", "xdescribe"].includes(node.text)
    ) {
      violations.push({
        offset,
        message: "Run the test instead of skipping it.",
      });
    }
    if (
      (ts.isPropertyAccessExpression(node) &&
        /^(?:skip|skipIf)$/.test(node.name.text)) ||
      (ts.isElementAccessExpression(node) &&
        ts.isStringLiteralLike(node.argumentExpression) &&
        /^(?:skip|skipIf)$/.test(node.argumentExpression.text))
    ) {
      violations.push({
        offset,
        message: "Remove the skip modifier so the test runs.",
      });
    }

    if (verifyDependencies) {
      let specifier: ts.Expression | ts.Node | undefined;
      if (ts.isImportDeclaration(node) || ts.isExportDeclaration(node)) {
        specifier = node.moduleSpecifier;
      }
      if (ts.isExternalModuleReference(node)) specifier = node.expression;
      if (ts.isImportTypeNode(node) && ts.isLiteralTypeNode(node.argument)) {
        specifier = node.argument.literal;
      }
      if (
        ts.isCallExpression(node) &&
        (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
          (ts.isIdentifier(node.expression) &&
            node.expression.text === "require"))
      ) {
        specifier = node.arguments[0];
      }
      if (specifier && ts.isStringLiteralLike(specifier)) {
        checkDependency(file, source, specifier.getStart(ast), specifier.text);
      }
    }
    ts.forEachChild(node, visitNode);
  }

  scanTokens(ast);
  visitNode(ast);
}

function checkCss(source: string, violations: SourceViolation[]): void {
  const index = source.indexOf("/*");
  if (index !== -1) {
    violations.push({
      offset: index,
      message: "Remove the CSS comment and put explanations in docs/.",
    });
  }
}

function checkRust(source: string, violations: SourceViolation[]): void {
  const lexemes =
    /[bc]?r(?<hashes>#{0,255})"[\s\S]*?"\k<hashes>|"(?:\\[\s\S]|[^"\\])*"|b?'(?:\\(?:u\{[\da-fA-F_]+\}|x[\da-fA-F]{2}|[^\n])|[^'\\\n])'|(?<comment>\/\/|\/\*)/g;
  for (const match of source.matchAll(lexemes)) {
    if (match.groups?.comment) {
      violations.push({
        offset: match.index ?? 0,
        message: "Remove the Rust comment and put explanations in docs/.",
      });
      break;
    }
  }
}

function checkPython(source: string, violations: SourceViolation[]): void {
  const lexemes =
    /[furb]{0,2}("""[\s\S]*?"""|'''[\s\S]*?'''|"(?:\\[\s\S]|[^"\\\n])*"|'(?:\\[\s\S]|[^'\\\n])*')|(?<comment>#)/gi;
  for (const match of source.matchAll(lexemes)) {
    if (match.groups?.comment) {
      violations.push({
        offset: match.index ?? 0,
        message: "Remove the Python comment and put explanations in docs/.",
      });
      break;
    }
  }
}

export function inspectSource(
  file: string,
  source: string,
  verifyDependencies = false,
): SourceViolation[] {
  const violations: SourceViolation[] = [];
  if (!limitedPattern.test(file) && !scriptPattern.test(file)) {
    return violations;
  }
  if (limitedPattern.test(file)) checkLineCount(source, violations);
  if (scriptPattern.test(file)) {
    const ast = ts.createSourceFile(file, source, ts.ScriptTarget.Latest, true);
    checkTs(file, source, ast, violations, verifyDependencies);
  }
  if (extname(file) === ".css") checkCss(source, violations);
  if (extname(file) === ".rs") checkRust(source, violations);
  if (extname(file) === ".py") checkPython(source, violations);
  return violations;
}

export function checkSource(file: string): void {
  if (file.endsWith("/package.json")) {
    checkManifest(file);
    return;
  }
  if (!limitedPattern.test(file) && !scriptPattern.test(file)) return;
  const source = readSource(file);
  for (const violation of inspectSource(file, source, true)) {
    report(file, source, violation.offset, violation.message);
  }
}
