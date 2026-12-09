# tree-sitter-noir

[Tree-sitter](https://tree-sitter.github.io) grammar for [Noir](https://noir-lang.org), targeting Noir 1.0.

The grammar is derived from the Noir v1.0.0 compiler frontend
(`compiler/noirc_frontend/src/{lexer,parser}`). Each section of `grammar.js` follows the
rule documented in the matching parser module.

It parses all of Noir's `noir_stdlib` and the `execution_success`, `compile_success_*` and
`noir_test_success` test programs at v1.0.0 without errors.

## Syntax covered

- Items: `fn`, `struct` (including unit structs), `enum`, `impl`, `trait` (including trait
  aliases), `global`, `type` (including numeric aliases), `mod`, `contract`, `use`
- Modifiers: `pub`, `pub(crate)`, `unconstrained`, `comptime`, `mut`; databus visibility
  (`pub`, `return_data`, `call_data(n)`) on parameters and return types
- Types: `Field`, integers, `[T; N]` arrays, `[T]` vectors, tuples, `&mut T`, `fn[Env](..) -> T`,
  `impl Trait`, `<T as Trait>::Name`, numeric type expressions (`N + 1`)
- Expressions: full precedence table, `as` casts, `if`/`match`/`loop`/`while`/`for`, ranges,
  lambdas, `unsafe` and `comptime` blocks, `assert`/`assert_eq`, `@[..]` vector literals,
  `f"{x}"` format strings, raw strings, macro calls (`foo!(..)`), `quote { .. }` with `$x` and `$(..)`
- Attributes: `#[..]`, `#![..]`, tag attributes `#['tag ..]`
- Nested block comments and doc comments (`///`, `//!`, `/** */`)

Struct constructors are not allowed in the condition of `if`, `while`, `for` and `match`, as in the
compiler, so `if x == y { z }` parses as a block rather than a struct literal.

## Helix

Queries live in `queries/helix`. In `languages.toml`:

```toml
[[grammar]]
name = "noir"
source = { git = "https://github.com/<you>/tree-sitter-noir", rev = "<commit>" }
# or, for a local checkout:
# source = { path = "/path/to/tree-sitter-noir" }

[[language]]
name = "noir"
scope = "source.noir"
file-types = ["nr"]
grammar = "noir"
comment-token = "//"
block-comment-tokens = { start = "/*", end = "*/" }
indent = { tab-width = 4, unit = "    " }
```

Then copy or symlink `queries/helix` to `runtime/queries/noir` in your Helix config directory and run
`hx --grammar fetch && hx --grammar build`.

## Development

```sh
npm install        # or: cargo install tree-sitter-cli
tree-sitter generate
tree-sitter test
```
