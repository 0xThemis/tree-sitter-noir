/**
 * @file Noir grammar for tree-sitter, targeting Noir 1.0.
 * @license MIT
 *
 * The syntax is derived from the Noir v1.0.0 compiler frontend
 * (compiler/noirc_frontend/src/{lexer,parser}). Each section below follows the
 * grammar documented in the matching parser module.
 */

/// <reference types="tree-sitter-cli/dsl" />
// @ts-check

const PREC = {
  closure: -1,
  assign: 1,
  equality: 2,
  or: 3,
  and: 4,
  xor: 5,
  compare: 6,
  shift: 7,
  add: 8,
  multiply: 9,
  cast: 10,
  unary: 11,
  call: 12,
  field: 13,
};

const BINARY_OPERATORS = [
  [PREC.equality, choice('==', '!=')],
  [PREC.or, '|'],
  [PREC.and, '&'],
  [PREC.xor, '^'],
  [PREC.compare, choice('<', '<=', '>', '>=')],
  [PREC.shift, choice('<<', '>>')],
  [PREC.add, choice('+', '-')],
  [PREC.multiply, choice('*', '/', '%')],
];

const COMPOUND_ASSIGNMENT_OPERATORS = [
  '+=', '-=', '*=', '/=', '%=', '&=', '|=', '^=', '<<=', '>>=',
];

// Tokens that may appear inside a `quote { ... }` body or an attribute argument
// list, where the content is an arbitrary token stream.
const TOKEN_TREE_KEYWORDS = [
  'as', 'assert', 'assert_eq', 'break', 'call_data', 'comptime', 'constrained',
  'continue', 'contract', 'else', 'enum', 'fn', 'for', 'global', 'if', 'impl',
  'in', 'let', 'loop', 'match', 'mod', 'mut', 'pub', 'quote', 'return',
  'return_data', 'struct', 'trait', 'type', 'unchecked', 'unconstrained',
  'unsafe', 'use', 'where', 'while',
];

const TOKEN_TREE_PUNCTUATION = [
  '+', '-', '*', '/', '%', '^', '!', '&', '|', '=', '<', '>', '.', ',', ';',
  ':', '::', '->', '=>', '..', '..=', '==', '!=', '<=', '>=', '<<', '>>', '@',
  '#', '$', '\\', "'",
  ...COMPOUND_ASSIGNMENT_OPERATORS,
];

/**
 * @param {RuleOrLiteral} rule
 */
function commaSep1(rule) {
  return seq(rule, repeat(seq(',', rule)), optional(','));
}

/**
 * @param {RuleOrLiteral} rule
 */
function commaSep(rule) {
  return optional(commaSep1(rule));
}

/**
 * Noir forbids struct constructors in the condition of `if`, `while`, `for`
 * and `match` (`ExpressionExceptConstructor` in the compiler). Both variants
 * of every expression rule are generated so the parser stays deterministic.
 *
 * @param {boolean} noConstructor
 */
function expressionFamily(noConstructor) {
  const sfx = noConstructor ? '_nc' : '';
  /** @param {GrammarSymbols<string>} $ */
  const expr = ($) => (noConstructor ? $._expression_nc : $._expression);
  /**
   * @param {GrammarSymbols<string>} $
   * @param {string} name
   */
  const variant = ($, name) =>
    noConstructor ? alias($[`${name}_nc`], $[name]) : $[name];

  /** @type {Record<string, ($: GrammarSymbols<string>) => RuleOrLiteral>} */
  const rules = {
    [`_expression${sfx}`]: ($) =>
      choice(
        $._primary_expression,
        ...(noConstructor ? [] : [$.struct_expression, $.assignment_expression, $.compound_assignment_expression, $.lambda_expression, $.return_expression]),
        variant($, 'unary_expression'),
        variant($, 'reference_expression'),
        variant($, 'cast_expression'),
        variant($, 'binary_expression'),
        variant($, 'call_expression'),
        variant($, 'field_expression'),
        variant($, 'method_call_expression'),
        variant($, 'index_expression'),
      ),

    [`unary_expression${sfx}`]: ($) =>
      prec(PREC.unary, seq(field('operator', choice('-', '!', '*')), field('operand', expr($)))),

    [`reference_expression${sfx}`]: ($) =>
      prec(PREC.unary, seq('&', optional('mut'), field('operand', expr($)))),

    [`cast_expression${sfx}`]: ($) =>
      prec.left(PREC.cast, seq(field('value', expr($)), 'as', field('type', $._cast_type))),

    [`binary_expression${sfx}`]: ($) =>
      choice(
        ...BINARY_OPERATORS.map(([precedence, operator]) =>
          prec.left(
            precedence,
            seq(field('left', expr($)), field('operator', operator), field('right', expr($))),
          ),
        ),
      ),

    [`call_expression${sfx}`]: ($) =>
      prec(PREC.call, seq(field('function', expr($)), field('arguments', $.arguments))),

    [`field_expression${sfx}`]: ($) =>
      prec(
        PREC.field,
        seq(field('value', expr($)), '.', field('field', choice($.identifier, $.integer_literal))),
      ),

    [`method_call_expression${sfx}`]: ($) =>
      prec(
        PREC.call,
        seq(
          field('value', expr($)),
          '.',
          field('name', $.identifier),
          optional(field('type_arguments', $.turbofish)),
          field('arguments', $.arguments),
        ),
      ),

    [`index_expression${sfx}`]: ($) =>
      prec(PREC.call, seq(expr($), '[', $._expression, ']')),
  };
  return rules;
}

module.exports = grammar({
  name: 'noir',

  word: ($) => $.identifier,

  extras: ($) => [/\s/, $.line_comment, $.block_comment],

  externals: ($) => [$.block_comment, $.raw_string_literal, $._error_sentinel],

  supertypes: ($) => [$._expression, $._type, $._pattern, $._literal],

  inline: ($) => [$._expression_ending_with_block],

  conflicts: ($) => [[$.type_parameter, $._type]],

  rules: {
    source_file: ($) => repeat($._item),

    // ---------------------------------------------------------------- items

    _item: ($) =>
      choice(
        $.attribute_item,
        $.function_item,
        $.struct_item,
        $.enum_item,
        $.impl_item,
        $.trait_item,
        $.global_item,
        $.type_item,
        $.mod_item,
        $.use_declaration,
      ),

    _modifiers: ($) =>
      choice(
        seq($.visibility_modifier, repeat($._modifier_keyword)),
        repeat1($._modifier_keyword),
      ),

    _modifier_keyword: ($) => choice('unconstrained', 'comptime', 'mut'),

    visibility_modifier: ($) => seq('pub', optional(seq('(', $.crate, ')'))),

    // Visibility of function parameters and return values (ACIR/ABI data bus).
    data_visibility: ($) =>
      choice('pub', 'return_data', seq('call_data', '(', $.integer_literal, ')')),

    function_item: ($) =>
      seq(
        optional($._modifiers),
        'fn',
        field('name', $.identifier),
        optional(field('type_parameters', $.generic_parameters)),
        field('parameters', $.parameters),
        optional(
          seq('->', optional($.data_visibility), field('return_type', $._type)),
        ),
        optional($.where_clause),
        choice(field('body', $.block), ';'),
      ),

    parameters: ($) => seq('(', commaSep(choice($.parameter, $.self_parameter)), ')'),

    parameter: ($) =>
      seq(
        field('pattern', $._pattern),
        ':',
        optional($.data_visibility),
        field('type', $._type),
      ),

    self_parameter: ($) =>
      seq(
        optional('&'),
        optional('mut'),
        $.self,
        optional(seq(':', field('type', $._type))),
      ),

    struct_item: ($) =>
      seq(
        optional($._modifiers),
        'struct',
        field('name', $._type_identifier),
        optional(field('type_parameters', $.generic_parameters)),
        choice(field('body', $.field_declaration_list), ';'),
      ),

    field_declaration_list: ($) => seq('{', commaSep($.field_declaration), '}'),

    field_declaration: ($) =>
      seq(
        repeat($.attribute_item),
        optional($.visibility_modifier),
        field('name', $.identifier),
        ':',
        field('type', $._type),
      ),

    enum_item: ($) =>
      seq(
        optional($._modifiers),
        'enum',
        field('name', $._type_identifier),
        optional(field('type_parameters', $.generic_parameters)),
        field('body', $.enum_variant_list),
      ),

    enum_variant_list: ($) => seq('{', commaSep($.enum_variant), '}'),

    enum_variant: ($) =>
      seq(
        repeat($.attribute_item),
        field('name', $.identifier),
        optional(field('parameters', $.variant_parameters)),
      ),

    variant_parameters: ($) => seq('(', commaSep($._type), ')'),

    impl_item: ($) =>
      seq(
        optional('comptime'),
        'impl',
        optional(field('type_parameters', $.generic_parameters)),
        optional(seq(field('trait', $._type), 'for')),
        field('type', $._type),
        optional($.where_clause),
        field('body', $.declaration_list),
      ),

    trait_item: ($) =>
      seq(
        optional($._modifiers),
        'trait',
        field('name', $._type_identifier),
        optional(field('type_parameters', $.generic_parameters)),
        optional(field('bounds', $.trait_bounds)),
        optional($.where_clause),
        choice(
          field('body', $.declaration_list),
          seq('=', field('alias', $._trait_bounds_list), optional($.where_clause), ';'),
        ),
      ),

    // Body of an impl or trait.
    declaration_list: ($) => seq('{', repeat($._declaration_item), '}'),

    _declaration_item: ($) =>
      choice($.attribute_item, $.function_item, $.type_item, $.associated_constant),

    associated_constant: ($) =>
      seq(
        'let',
        field('name', $.identifier),
        optional(seq(':', field('type', $._type))),
        optional(seq('=', field('value', $._expression))),
        ';',
      ),

    global_item: ($) =>
      seq(
        optional($._modifiers),
        'global',
        field('name', $.identifier),
        optional(seq(':', field('type', $._type))),
        '=',
        field('value', $._expression),
        ';',
      ),

    // `type Alias<T> = Foo<T>;` and, inside traits/impls, associated types.
    type_item: ($) =>
      seq(
        optional($._modifiers),
        'type',
        field('name', $._type_identifier),
        optional(field('type_parameters', $.generic_parameters)),
        optional(seq(':', field('bounds', $._trait_bounds_list))),
        optional(seq('=', field('type', $._type_expression))),
        ';',
      ),

    mod_item: ($) =>
      seq(
        optional($.visibility_modifier),
        choice('mod', 'contract'),
        field('name', $.identifier),
        choice(';', field('body', $.mod_body)),
      ),

    mod_body: ($) => seq('{', repeat($._item), '}'),

    use_declaration: ($) =>
      seq(optional($.visibility_modifier), 'use', field('argument', $._use_clause), ';'),

    _use_clause: ($) =>
      choice($._expr_path, $.use_as_clause, $.use_list, $.scoped_use_list),

    use_as_clause: ($) =>
      seq(field('path', $._expr_path), 'as', field('alias', $.identifier)),

    use_list: ($) => seq('{', commaSep($._use_clause), '}'),

    scoped_use_list: ($) =>
      seq(field('path', $._expr_path), '::', field('list', $.use_list)),

    // ------------------------------------------------------------ attributes

    attribute_item: ($) =>
      seq(
        '#',
        optional('!'),
        '[',
        choice($.attribute, $.tag_attribute),
        ']',
      ),

    // `#['tag some tokens]`
    tag_attribute: ($) => seq("'", repeat($._bracket_item)),

    attribute: ($) =>
      seq(
        field('path', choice($.identifier, $.scoped_identifier)),
        optional(
          choice(
            field('arguments', $.token_tree),
            seq('=', field('value', $._literal)),
          ),
        ),
      ),

    // -------------------------------------------------------------- generics

    generic_parameters: ($) =>
      seq('<', commaSep(choice($.numeric_generic, $.type_parameter)), '>'),

    type_parameter: ($) =>
      seq(
        field('name', $._type_identifier),
        optional(seq(':', field('bounds', $._trait_bounds_list))),
      ),

    numeric_generic: ($) =>
      seq('let', field('name', $.identifier), ':', field('type', $._type)),

    trait_bounds: ($) => seq(':', $._trait_bounds_list),

    _trait_bounds_list: ($) => seq($._trait_bound, repeat(seq('+', $._trait_bound)), optional('+')),

    _trait_bound: ($) =>
      choice($._type_identifier, $.scoped_type_identifier, $.generic_type),

    where_clause: ($) => seq('where', commaSep($.where_predicate)),

    where_predicate: ($) =>
      seq(field('left', $._type), ':', field('bounds', $._trait_bounds_list)),

    type_arguments: ($) => seq('<', commaSep($._type_argument), '>'),

    _type_argument: ($) => choice($.named_type_argument, $._type_expression),

    named_type_argument: ($) =>
      seq(field('name', $._type_identifier), '=', field('type', $._type)),

    turbofish: ($) => seq('::', $.type_arguments),

    // ----------------------------------------------------------------- types

    _type: ($) =>
      choice(
        $.tuple_type,
        $.parenthesized_type,
        $.array_type,
        $.vector_type,
        $.reference_type,
        $.function_type,
        $.impl_type,
        $.qualified_path,
        $.generic_type,
        $.scoped_type_identifier,
        $._type_identifier,
      ),

    // Noir disallows generic arguments on a cast target so `x as u8 < 3` parses.
    _cast_type: ($) =>
      choice(
        $.tuple_type,
        $.parenthesized_type,
        $.array_type,
        $.vector_type,
        $.reference_type,
        $.function_type,
        $.impl_type,
        $.qualified_path,
        $.scoped_type_identifier,
        $._type_identifier,
      ),

    _type_identifier: ($) => alias($.identifier, $.type_identifier),

    scoped_type_identifier: ($) =>
      seq(
        field('path', choice($._type_identifier, $.crate, $.super, $.scoped_type_identifier)),
        '::',
        field('name', choice($._type_identifier, $.super)),
      ),

    // Greedy: `-> Foo<T>` after a lambda is always a generic type.
    generic_type: ($) =>
      prec.right(
        1,
        seq(
          field('type', choice($._type_identifier, $.scoped_type_identifier)),
          optional('::'),
          field('type_arguments', $.type_arguments),
        ),
      ),

    parenthesized_type: ($) => seq('(', $._type_expression, ')'),

    tuple_type: ($) => seq('(', optional(seq($._type, ',', commaSep($._type))), ')'),

    array_type: ($) =>
      seq('[', field('element', $._type), ';', field('length', $._type_expression), ']'),

    vector_type: ($) => seq('[', field('element', $._type), ']'),

    reference_type: ($) => seq('&', optional('mut'), field('type', $._type)),

    function_type: ($) =>
      seq(
        optional('unconstrained'),
        'fn',
        optional(seq('[', field('environment', $._type), ']')),
        field('parameters', $.function_type_parameters),
        optional(seq('->', field('return_type', $._type))),
      ),

    function_type_parameters: ($) => seq('(', commaSep($._type), ')'),

    impl_type: ($) => seq('impl', field('trait', $._trait_bound)),

    // `<T as Trait>::Name` in a type, `<T as Trait>::method` or `<T>::method`
    // in an expression.
    qualified_path: ($) =>
      seq(
        '<',
        field('type', $._type),
        optional(seq('as', field('trait', $._trait_bound))),
        '>',
        '::',
        field('name', $.identifier),
      ),

    // Numeric type-level expressions, e.g. `N + 1` in `[Field; N + 1]`.
    _type_expression: ($) =>
      choice($._type, $.integer_literal, $.type_binary_expression, $.type_unary_expression),

    type_binary_expression: ($) =>
      choice(
        ...[
          [PREC.add, choice('+', '-')],
          [PREC.multiply, choice('*', '/', '%')],
        ].map(([precedence, operator]) =>
          prec.left(
            precedence,
            seq(
              field('left', $._type_expression),
              field('operator', operator),
              field('right', $._type_expression),
            ),
          ),
        ),
      ),

    type_unary_expression: ($) =>
      prec(PREC.unary, seq('-', field('operand', $._type_expression))),

    // -------------------------------------------------------------- patterns

    _pattern: ($) =>
      choice($.identifier, $.mut_pattern, $.tuple_pattern, $.struct_pattern),

    mut_pattern: ($) => seq('mut', $._pattern),

    tuple_pattern: ($) => seq('(', commaSep($._pattern), ')'),

    struct_pattern: ($) =>
      seq(
        field('type', choice($._type_identifier, $.scoped_type_identifier)),
        '{',
        commaSep(choice($.field_pattern, $.shorthand_field_pattern)),
        '}',
      ),

    field_pattern: ($) => seq(field('name', $.identifier), ':', field('pattern', $._pattern)),

    shorthand_field_pattern: ($) => $.identifier,

    // ------------------------------------------------------------ statements

    block: ($) =>
      seq('{', repeat($._statement), optional($._expression), '}'),

    _statement: ($) =>
      choice(
        $.expression_statement,
        $.let_statement,
        alias(';', $.empty_statement),
      ),

    expression_statement: ($) =>
      seq(
        repeat($.attribute_item),
        choice(seq($._expression, ';'), prec(1, $._expression_ending_with_block)),
      ),

    let_statement: ($) =>
      seq(
        repeat($.attribute_item),
        optional('comptime'),
        'let',
        field('pattern', $._pattern),
        optional(seq(':', field('type', $._type))),
        '=',
        field('value', $._expression),
        ';',
      ),

    // ----------------------------------------------------------- expressions

    ...expressionFamily(false),
    ...expressionFamily(true),

    _expression_ending_with_block: ($) =>
      choice(
        $.block,
        $.unsafe_block,
        $.comptime_block,
        $.if_expression,
        $.match_expression,
        $.loop_expression,
        $.while_expression,
        $.for_expression,
      ),

    _primary_expression: ($) =>
      choice(
        $._literal,
        $.identifier,
        $.self,
        $.crate,
        $.super,
        $.scoped_identifier,
        $.generic_path,
        $.qualified_path,
        $.parenthesized_expression,
        $.tuple_expression,
        $.unit_expression,
        $.array_expression,
        $.vector_expression,
        $.constrain_expression,
        $.break_expression,
        $.continue_expression,
        $.unquote_expression,
        $._expression_ending_with_block,
      ),

    _expr_path: ($) =>
      choice($.identifier, $.crate, $.super, $.scoped_identifier, $.generic_path, $.qualified_path),

    scoped_identifier: ($) =>
      seq(
        optional(field('path', $._expr_path)),
        '::',
        field('name', choice($.identifier, $.super)),
      ),

    // `Foo::<T>`, `foo::bar::<T>`
    generic_path: ($) =>
      seq(field('path', $._expr_path), '::', field('type_arguments', $.type_arguments)),

    self: ($) => 'self',
    crate: ($) => 'crate',
    super: ($) => 'super',

    parenthesized_expression: ($) => seq('(', $._expression, ')'),

    unit_expression: ($) => seq('(', ')'),

    tuple_expression: ($) =>
      seq('(', $._expression, ',', commaSep($._expression), ')'),

    array_expression: ($) => seq('[', optional($._array_body), ']'),

    vector_expression: ($) => seq('@', '[', optional($._array_body), ']'),

    _array_body: ($) =>
      choice(
        seq($._expression, ';', field('length', $._expression)),
        commaSep1($._expression),
      ),

    // `foo!(..)` is a macro call: the arguments are quoted.
    arguments: ($) => seq(optional('!'), '(', commaSep($._expression), ')'),

    struct_expression: ($) =>
      seq(
        field(
          'name',
          choice(
            alias($.identifier, $.type_identifier),
            $.scoped_identifier,
            $.generic_path,
          ),
        ),
        field('body', $.field_initializer_list),
      ),

    field_initializer_list: ($) =>
      seq('{', commaSep(choice($.shorthand_field_initializer, $.field_initializer)), '}'),

    shorthand_field_initializer: ($) => $.identifier,

    field_initializer: ($) =>
      seq(field('field', $.identifier), ':', field('value', $._expression)),

    assignment_expression: ($) =>
      prec.right(PREC.assign, seq(field('left', $._expression), '=', field('right', $._expression))),

    compound_assignment_expression: ($) =>
      prec.right(
        PREC.assign,
        seq(
          field('left', $._expression),
          field('operator', choice(...COMPOUND_ASSIGNMENT_OPERATORS)),
          field('right', $._expression),
        ),
      ),

    lambda_expression: ($) =>
      prec(
        PREC.closure,
        seq(
          optional('unconstrained'),
          field('parameters', $.lambda_parameters),
          optional(seq('->', field('return_type', $._type))),
          field('body', $._expression),
        ),
      ),

    lambda_parameters: ($) => seq('|', commaSep($.lambda_parameter), '|'),

    lambda_parameter: ($) =>
      seq(field('pattern', $._pattern), optional(seq(':', field('type', $._type)))),

    constrain_expression: ($) =>
      seq(choice('assert', 'assert_eq'), field('arguments', $.arguments)),

    return_expression: ($) =>
      choice(prec.left(seq('return', $._expression)), prec(-1, 'return')),

    break_expression: ($) => 'break',

    continue_expression: ($) => 'continue',

    unsafe_block: ($) => seq('unsafe', field('body', $.block)),

    comptime_block: ($) => seq('comptime', field('body', $.block)),

    if_expression: ($) =>
      seq(
        'if',
        field('condition', $._expression_nc),
        field('consequence', $.block),
        optional(field('alternative', $.else_clause)),
      ),

    else_clause: ($) => seq('else', choice($.block, $.if_expression)),

    match_expression: ($) =>
      seq(
        'match',
        field('value', $._expression_nc),
        field('body', $.match_block),
      ),

    match_block: ($) =>
      seq(
        '{',
        repeat(choice($.match_arm_with_block, $.match_arm)),
        optional(alias($.last_match_arm, $.match_arm)),
        '}',
      ),

    match_arm_with_block: ($) =>
      prec(
        1,
        seq(
          field('pattern', $._expression),
          '=>',
          field('value', choice($.block, $.unsafe_block, $.comptime_block)),
          optional(','),
        ),
      ),

    match_arm: ($) =>
      seq(field('pattern', $._expression), '=>', field('value', $._expression), ','),

    last_match_arm: ($) =>
      seq(field('pattern', $._expression), '=>', field('value', $._expression)),

    loop_expression: ($) => seq('loop', field('body', $.block)),

    while_expression: ($) =>
      seq('while', field('condition', $._expression_nc), field('body', $.block)),

    for_expression: ($) =>
      seq(
        optional('comptime'),
        'for',
        field('pattern', $._pattern),
        'in',
        field('value', choice($.range_expression, $._expression_nc)),
        field('body', $.block),
      ),

    range_expression: ($) =>
      prec.left(
        seq(
          field('start', $._expression_nc),
          field('operator', choice('..', '..=')),
          field('end', $._expression_nc),
        ),
      ),

    unquote_expression: ($) =>
      seq('$', choice($.identifier, seq('(', $._expression, ')'))),

    // --------------------------------------------------------------- quoting

    quote_expression: ($) => seq('quote', $.token_tree),

    // Only the delimiter that opens the tree nests: `quote { assert( }` is valid
    // because the unbalanced `(` is just another token inside braces.
    token_tree: ($) =>
      choice(
        seq('(', repeat($._paren_item), ')'),
        seq('[', repeat($._bracket_item), ']'),
        seq('{', repeat($._brace_item), '}'),
      ),

    _paren_tree: ($) => seq('(', repeat($._paren_item), ')'),
    _bracket_tree: ($) => seq('[', repeat($._bracket_item), ']'),
    _brace_tree: ($) => seq('{', repeat($._brace_item), '}'),

    _paren_item: ($) =>
      choice(alias($._paren_tree, $.token_tree), $._token, '[', ']', '{', '}'),
    _bracket_item: ($) =>
      choice(alias($._bracket_tree, $.token_tree), $._token, '(', ')', '{', '}'),
    _brace_item: ($) =>
      choice(alias($._brace_tree, $.token_tree), $._token, '(', ')', '[', ']'),

    _token: ($) =>
      choice(
        $._plain_literal,
        $.identifier,
        $.self,
        $.crate,
        $.super,
        ...TOKEN_TREE_KEYWORDS,
        ...TOKEN_TREE_PUNCTUATION,
      ),

    // -------------------------------------------------------------- literals

    _literal: ($) => choice($._plain_literal, $.quote_expression),

    _plain_literal: ($) =>
      choice(
        $.string_literal,
        $.raw_string_literal,
        $.fmt_string_literal,
        $.integer_literal,
        $.boolean_literal,
      ),

    integer_literal: ($) =>
      token(
        seq(
          choice(/0x[0-9a-fA-F_]+/, /[0-9][0-9_]*/),
          optional(choice(/[ui](8|16|32|64|128)/, 'Field')),
        ),
      ),

    boolean_literal: ($) => choice('true', 'false'),

    string_literal: ($) =>
      seq(
        '"',
        repeat(choice($.escape_sequence, $.string_content)),
        token.immediate('"'),
      ),

    string_content: ($) => token.immediate(prec(1, /[^"\\]+/)),

    escape_sequence: ($) => token.immediate(seq('\\', /./)),

    fmt_string_literal: ($) =>
      seq(
        'f"',
        repeat(
          choice(
            $.escape_sequence,
            $.fmt_string_content,
            $.fmt_interpolation,
            alias(token.immediate('{{'), $.fmt_string_content),
            alias(token.immediate('}}'), $.fmt_string_content),
          ),
        ),
        token.immediate('"'),
      ),

    fmt_string_content: ($) => token.immediate(prec(1, /[^"\\{}]+/)),

    fmt_interpolation: ($) => seq(token.immediate('{'), $._expression, '}'),

    identifier: ($) => /[a-zA-Z_][a-zA-Z0-9_]*/,

    // `//` followed by one of:
    //  - another `/` (`////...`): a regular comment, not a doc comment
    //  - `/` or `!`: an outer or inner doc comment, with markdown content
    //  - anything else: a regular comment
    // The whole rule is made of immediate tokens, so the comment never
    // swallows the following line.
    line_comment: ($) =>
      seq(
        '//',
        choice(
          token.immediate(prec(2, /\/\/[^\n]*/)),
          seq(
            field('outer', alias($._outer_doc_marker, $.outer_doc_comment_marker)),
            field('doc', alias($._line_doc_content, $.doc_comment)),
          ),
          seq(
            field('inner', alias($._inner_doc_marker, $.inner_doc_comment_marker)),
            field('doc', alias($._line_doc_content, $.doc_comment)),
          ),
          token.immediate(prec(1, /[^\n]*/)),
        ),
      ),

    // Regexes rather than strings, so that the marker nodes are not matched by
    // the anonymous `"/"` and `"!"` operator patterns in highlights.scm.
    _outer_doc_marker: () => token.immediate(prec(2, /\//)),
    _inner_doc_marker: () => token.immediate(prec(2, /!/)),

    // Includes the trailing newline so that the combined markdown injection
    // sees one line per doc comment.
    _line_doc_content: () => token.immediate(/[^\n]*\n?/),
  },
});
