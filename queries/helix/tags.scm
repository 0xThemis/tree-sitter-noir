(struct_item name: (type_identifier) @name) @definition.class

(enum_item name: (type_identifier) @name) @definition.class

(type_item name: (type_identifier) @name) @definition.class

(trait_item name: (type_identifier) @name) @definition.interface

(function_item name: (identifier) @name) @definition.function

(mod_item name: (identifier) @name) @definition.module

(global_item name: (identifier) @name) @definition.constant

(call_expression function: (identifier) @name) @reference.call

(call_expression
  function: (scoped_identifier name: (identifier) @name)) @reference.call

(method_call_expression name: (identifier) @name) @reference.call
