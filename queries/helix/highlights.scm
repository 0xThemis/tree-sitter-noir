; Later patterns take precedence over earlier ones, so general rules come first.

; -------
; Identifiers
; -------

(identifier) @variable
(type_identifier) @type
(self) @variable.builtin

((identifier) @constructor
  (#match? @constructor "^[A-Z]"))

((identifier) @constant
  (#match? @constant "^[A-Z][A-Z0-9_]+$"))

((identifier) @type.builtin
  (#match? @type.builtin "^(Field|bool|str|fmtstr|u(1|8|16|32|64|128)|i(8|16|32|64))$"))

((type_identifier) @type.builtin
  (#match? @type.builtin "^(Field|bool|str|fmtstr|u(1|8|16|32|64|128)|i(8|16|32|64)|Quoted|Type|TypedExpr|TraitConstraint|TraitDefinition|TraitImpl|FunctionDefinition|StructDefinition|EnumDefinition|Module|Expr|UnresolvedType|CtString|Self)$"))

; -------
; Members
; -------

(field_expression field: (identifier) @variable.other.member)
(field_declaration name: (identifier) @variable.other.member)
(field_initializer field: (identifier) @variable.other.member)
(shorthand_field_initializer (identifier) @variable.other.member)
(field_pattern name: (identifier) @variable.other.member)
(shorthand_field_pattern (identifier) @variable.other.member)
(enum_variant name: (identifier) @type.enum.variant)

; -------
; Paths
; -------

(mod_item name: (identifier) @namespace)
(scoped_identifier path: (identifier) @namespace)
(scoped_type_identifier path: (type_identifier) @namespace)
(scoped_type_identifier path: (scoped_type_identifier name: (type_identifier) @namespace))
(use_list (identifier) @namespace)
(scoped_use_list path: (identifier) @namespace)
(use_as_clause alias: (identifier) @namespace)
(use_declaration argument: (identifier) @namespace)
(scoped_identifier name: (identifier) @namespace)
[(crate) (super)] @keyword
((identifier) @keyword
  (#eq? @keyword "dep"))

; Capitalized path segments are types, not modules.
((scoped_identifier path: (identifier) @type)
  (#match? @type "^[A-Z]"))
((scoped_identifier path: (identifier) @type.builtin)
  (#match? @type.builtin "^(Field|bool|str|fmtstr|u(1|8|16|32|64|128)|i(8|16|32|64))$"))
((scoped_type_identifier path: (type_identifier) @type)
  (#match? @type "^[A-Z]"))
((scoped_type_identifier path: (scoped_type_identifier name: (type_identifier) @type))
  (#match? @type "^[A-Z]"))
((scoped_type_identifier path: (type_identifier) @type.builtin)
  (#match? @type.builtin "^(Field|bool|str|fmtstr|u(1|8|16|32|64|128)|i(8|16|32|64))$"))

; The last segment of a path is not a module: restore the rules for it.
((scoped_identifier name: (identifier) @constructor)
  (#match? @constructor "^[A-Z]"))
((scoped_identifier name: (identifier) @constant)
  (#match? @constant "^[A-Z][A-Z0-9_]+$"))

; -------
; Functions
; -------

(function_item name: (identifier) @function)

(call_expression function: (identifier) @function)
(call_expression function: (scoped_identifier name: (identifier) @function))
(call_expression function: (generic_path path: (identifier) @function))
(call_expression function: (generic_path path: (scoped_identifier name: (identifier) @function)))
(method_call_expression name: (identifier) @function.method)
(qualified_path name: (identifier) @function)

; Macro calls: `name!(...)`
(call_expression
  function: (identifier) @function.macro
  arguments: (arguments . "!"))
(call_expression
  function: (scoped_identifier name: (identifier) @function.macro)
  arguments: (arguments . "!"))
(method_call_expression
  name: (identifier) @function.macro
  arguments: (arguments . "!"))

(constrain_expression ["assert" "assert_eq"] @function.builtin)

; -------
; Parameters and generics
; -------

(parameter pattern: (identifier) @variable.parameter)
(parameter pattern: (mut_pattern (identifier) @variable.parameter))
(lambda_parameter pattern: (identifier) @variable.parameter)
(lambda_parameter pattern: (mut_pattern (identifier) @variable.parameter))
(type_parameter name: (type_identifier) @type.parameter)
(numeric_generic name: (identifier) @type.parameter)

; -------
; Constants
; -------

(global_item name: (identifier) @constant)
(associated_constant name: (identifier) @constant)
(integer_literal) @constant.numeric.integer
(boolean_literal) @constant.builtin.boolean

; -------
; Strings
; -------

(string_literal) @string
(raw_string_literal) @string
(fmt_string_literal) @string
(string_content) @string
(fmt_string_content) @string
(escape_sequence) @constant.character.escape
(fmt_interpolation ["{" "}"] @punctuation.special)

; -------
; Attributes
; -------

; Inner attributes `#![...]` are colored as a whole, like in Rust.
(attribute_item "!") @attribute
(tag_attribute) @attribute

; Attribute name, e.g. `test`, `oracle`, `my_lib::my_macro`.
(attribute path: (identifier) @function.macro)
(attribute path: (scoped_identifier name: (identifier) @function.macro))

; Arguments, e.g. `should_fail_with` in `#[test(should_fail_with = "...")]`.
(attribute arguments: (token_tree (identifier) @function.macro))

; `#[derive(Eq, Hash)]` lists trait names.
((attribute
   path: (identifier) @_derive
   arguments: (token_tree (identifier) @type))
  (#eq? @_derive "derive"))

(attribute_item ["#" "!"] @punctuation.special)

; -------
; Comments
; -------

(line_comment) @comment.line
(block_comment) @comment.block

(line_comment (outer_doc_comment_marker)) @comment.line.documentation
(line_comment (inner_doc_comment_marker)) @comment.line.documentation
((block_comment) @comment.block.documentation
  (#match? @comment.block.documentation "^/\\*(\\*[^*/]|!)"))

; -------
; Keywords
; -------

[
  "struct"
  "enum"
  "trait"
  "type"
  "impl"
  "global"
  "let"
] @keyword.storage.type

"fn" @keyword.function

; Item visibility and modules are colored like in Rust; `pub` on parameters and
; return types marks public circuit inputs/outputs and keeps the modifier color.
(visibility_modifier "pub" @keyword)
["mod" "contract"] @keyword
(mod_item ["mod" "contract"] @keyword.control.import !body)

[
  "mut"
  "comptime"
  "unconstrained"
  "constrained"
  "return_data"
  "call_data"
] @keyword.storage.modifier

(data_visibility "pub" @keyword.storage.modifier)

[
  "unsafe"
  "where"
  "quote"
] @keyword

"as" @keyword.operator

"use" @keyword.control.import
["if" "else" "match"] @keyword.control.conditional
["loop" "while" "for" "in" "break" "continue"] @keyword.control.repeat
"return" @keyword.control.return

; -------
; Operators
; -------

[
  "*"
  "->"
  "=>"
  "<="
  "="
  "=="
  "!"
  "!="
  "%"
  "%="
  "&"
  "&="
  "|"
  "|="
  "^"
  "^="
  "*="
  "-"
  "-="
  "+"
  "+="
  "/"
  "/="
  ">"
  "<"
  ">="
  ">>"
  "<<"
  ">>="
  "<<="
  "@"
  ".."
  "..="
] @operator

(unquote_expression "$" @punctuation.special)
(token_tree "$" @punctuation.special)

; -------
; Punctuation
; -------

["(" ")" "[" "]" "{" "}"] @punctuation.bracket
(lambda_parameters "|" @punctuation.bracket)
["," ";" ":" "::" "."] @punctuation.delimiter
(type_arguments ["<" ">"] @punctuation.bracket)
(generic_parameters ["<" ">"] @punctuation.bracket)
(qualified_path ["<" ">"] @punctuation.bracket)
