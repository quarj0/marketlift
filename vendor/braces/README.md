# Marketlift's reviewed braces security backport

This private, local copy comes from MIT-licensed [braces 3.0.3](https://github.com/micromatch/braces/tree/3.0.3), with upstream copyright retained in LICENSE.

Marketlift applies small depth guards to input parsing, brace compilation, expansion, stringification, nested array flattening and direct AST traversal. The guards reject nesting deeper than 100 with a catchable SyntaxError/RangeError rather than allow uncontrolled recursive stack consumption. This is a **local backport**, not a published upstream 3.0.4 release. See [GHSA-vfj7-8cjw-p6xm](https://github.com/advisories/GHSA-vfj7-8cjw-p6xm).

Package is installed only through the pnpm root override `braces: link:./vendor/braces` and remains a `braces`-compatible module. Do not replace with npm braces 3.0.3 until upstream ships a real patch. Re-run `pnpm run test:dependency-security` and `pnpm install --frozen-lockfile` when changing the override.

Limitations: guard does not solve unrelated combinatorial expansion or arbitrary cyclic user-supplied ASTs. In Marketlift, the package is reached through build/lint-time developer-defined globs; never pass untrusted user input directly into those tools.
