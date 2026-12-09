; Scopes

[
  (function_item)
  (struct_item)
  (enum_item)
  (type_item)
  (trait_item)
  (impl_item)
  (lambda_expression)
  (block)
] @local.scope

; Definitions

(parameter
  pattern: (identifier) @local.definition.variable.parameter)

(parameter
  pattern: (mut_pattern (identifier) @local.definition.variable.parameter))

(lambda_parameter
  pattern: (identifier) @local.definition.variable.parameter)

(let_statement
  pattern: (identifier) @local.definition.variable)

(let_statement
  pattern: (mut_pattern (identifier) @local.definition.variable))

; References

(identifier) @local.reference
