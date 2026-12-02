import { readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { describe, expect, it } from 'vitest';

const root = fileURLToPath(new URL('../../', import.meta.url));
const tool = resolve(root, 'tools/urls');
const config = ts.readConfigFile(
  resolve(root, 'tsconfig.json'),
  (file) => ts.sys.readFile(file),
);
const { options } = ts.parseJsonConfigFileContent(
  config.config,
  ts.sys,
  root,
);
const sides = [
  'client',
  'server',
  'redirect-server',
  'server-shared',
  'shared',
] as const;
type Side = (typeof sides)[number];
const allowed: Record<Side, readonly string[]> = {
  client: ['client', 'shared'],
  'redirect-server': [
    'redirect-server',
    'server-shared',
    'shared',
  ],
  server: ['server', 'server-shared', 'shared'],
  'server-shared': ['server-shared', 'shared'],
  shared: ['shared'],
};

function imports(file: string, failures: string[]) {
  const source = ts.createSourceFile(
    file,
    readFileSync(file, 'utf8'),
    ts.ScriptTarget.Latest,
    true,
  );
  const result: string[] = [];
  function visit(node: ts.Node) {
    let specifier: ts.Node | undefined;
    if (
      ts.isImportDeclaration(node) ||
      ts.isExportDeclaration(node)
    ) {
      specifier = node.moduleSpecifier;
    } else if (
      ts.isImportTypeNode(node) &&
      ts.isLiteralTypeNode(node.argument)
    ) {
      specifier = node.argument.literal;
    } else if (
      ts.isImportEqualsDeclaration(node) &&
      ts.isExternalModuleReference(node.moduleReference)
    ) {
      specifier = node.moduleReference.expression;
    } else if (
      ts.isCallExpression(node) &&
      (node.expression.kind === ts.SyntaxKind.ImportKeyword ||
        (ts.isIdentifier(node.expression) &&
          node.expression.text === 'require'))
    ) {
      specifier = node.arguments[0];
      if (!specifier || !ts.isStringLiteralLike(specifier)) {
        failures.push(
          `${relative(root, file)}: computed module loading bypasses boundaries`,
        );
      }
    }
    if (specifier && ts.isStringLiteralLike(specifier)) {
      result.push(specifier.text);
    }
    ts.forEachChild(node, visit);
  }
  visit(source);
  return result;
}

describe('URLs architecture', () => {
  it.each(sides)(
    '%s stays inside its dependency boundary, including re-exports',
    (side) => {
      const files = ts.sys.readDirectory(
        resolve(tool, side),
        ['.ts'],
        ['**/*.test.ts', '**/*.spec.ts'],
      );
      expect(files.length).toBeGreaterThan(0);
      const failures: string[] = [];
      const seen = new Set<string>();
      function inspect(file: string) {
        if (seen.has(file)) {
          return;
        }
        seen.add(file);
        for (const specifier of imports(file, failures)) {
          const label = `${relative(root, file)} -> ${specifier}`;
          if (
            (side !== 'client' &&
              /^@angular\/|^@axa-fr\//.test(specifier)) ||
            (['client', 'shared'].includes(side) &&
              /^(node:|pg(?:\/|$)|sharp(?:\/|$)|fastify|drizzle-orm|qrcode)/.test(
                specifier,
              ))
          ) {
            failures.push(label);
          }
          const resolved = ts.resolveModuleName(
            specifier,
            file,
            options,
            ts.sys,
          ).resolvedModule;
          if (!resolved) {
            if (!specifier.startsWith('node:')) {
              failures.push(`${label}: unresolved`);
            }
            continue;
          }
          if (resolved.isExternalLibraryImport) {
            continue;
          }
          const target = resolved.resolvedFileName;
          const targetSide =
            relative(tool, target).split('/')[0] ?? '';
          const ui = relative(root, target).startsWith(
            'projects/ui/src/',
          );
          const contrast =
            target ===
            resolve(root, 'projects/ui/src/contrast.ts');
          if (
            !allowed[side].includes(targetSide) &&
            !(side === 'client' && ui) &&
            !contrast
          ) {
            failures.push(label);
            continue;
          }
          inspect(target);
        }
      }
      files.forEach(inspect);
      expect(failures).toEqual([]);
    },
  );

  it('only imports public URLs entries from the host', () => {
    const failures: string[] = [];
    const host = resolve(root, 'apps/tools/src');
    for (const file of ts.sys.readDirectory(
      host,
      ['.ts'],
      ['**/*.test.ts', '**/*.spec.ts'],
    )) {
      for (const specifier of imports(file, failures)) {
        const resolved = ts.resolveModuleName(
          specifier,
          file,
          options,
          ts.sys,
        ).resolvedModule;
        if (!resolved?.resolvedFileName.startsWith(`${tool}/`)) {
          continue;
        }
        const side = relative(
          tool,
          resolved.resolvedFileName,
        ).split('/')[0];
        const client = relative(host, file).startsWith('app/');
        if (
          ![
            '@urls/client',
            '@urls/redirect-server',
            '@urls/server',
            '@urls/shared',
          ].includes(specifier) ||
          (client &&
            (side === 'server' || side === 'redirect-server')) ||
          (!client && side === 'client') ||
          dirname(resolved.resolvedFileName) !==
            resolve(tool, side ?? '')
        ) {
          failures.push(
            `${relative(root, file)} -> ${specifier}`,
          );
        }
      }
    }
    expect(failures).toEqual([]);
  });
});
