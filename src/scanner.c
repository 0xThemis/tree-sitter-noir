#include "tree_sitter/parser.h"

#include <stdbool.h>
#include <stdint.h>

// Order must match the `externals` array in grammar.js.
enum TokenType {
  BLOCK_COMMENT,
  RAW_STRING_LITERAL,
  ERROR_SENTINEL,
};

static void advance(TSLexer *lexer) { lexer->advance(lexer, false); }

// Scans a block comment. Block comments nest: `/* /* */ */` is one comment.
// Expects the lexer to be positioned at the opening `/`.
static bool scan_block_comment(TSLexer *lexer) {
  advance(lexer);
  if (lexer->lookahead != '*') {
    return false;
  }
  advance(lexer);

  unsigned depth = 1;
  while (depth > 0) {
    if (lexer->eof(lexer)) {
      return false;
    }
    if (lexer->lookahead == '/') {
      advance(lexer);
      if (lexer->lookahead == '*') {
        advance(lexer);
        depth++;
      }
    } else if (lexer->lookahead == '*') {
      advance(lexer);
      if (lexer->lookahead == '/') {
        advance(lexer);
        depth--;
      }
    } else {
      advance(lexer);
    }
  }
  return true;
}

// Scans `r"..."` or `r#"..."#` (any number of hashes). Expects the lexer to be
// positioned at the `r`. Returns false, consuming nothing observable by the
// parser, when the input is just an identifier starting with `r`.
static bool scan_raw_string(TSLexer *lexer) {
  advance(lexer);

  unsigned hashes = 0;
  while (lexer->lookahead == '#') {
    advance(lexer);
    hashes++;
  }
  if (lexer->lookahead != '"') {
    return false;
  }
  advance(lexer);

  for (;;) {
    if (lexer->eof(lexer)) {
      return false;
    }
    if (lexer->lookahead != '"') {
      advance(lexer);
      continue;
    }
    advance(lexer);
    unsigned closing = 0;
    while (closing < hashes && lexer->lookahead == '#') {
      advance(lexer);
      closing++;
    }
    if (closing == hashes) {
      return true;
    }
  }
}

void *tree_sitter_noir_external_scanner_create(void) { return NULL; }

void tree_sitter_noir_external_scanner_destroy(void *payload) { (void)payload; }

unsigned tree_sitter_noir_external_scanner_serialize(void *payload, char *buffer) {
  (void)payload;
  (void)buffer;
  return 0;
}

void tree_sitter_noir_external_scanner_deserialize(void *payload, const char *buffer,
                                                    unsigned length) {
  (void)payload;
  (void)buffer;
  (void)length;
}

bool tree_sitter_noir_external_scanner_scan(void *payload, TSLexer *lexer,
                                            const bool *valid_symbols) {
  (void)payload;

  // During error recovery every external token is marked valid; bail out so the
  // scanner never swallows input the parser cannot use.
  if (valid_symbols[ERROR_SENTINEL]) {
    return false;
  }

  while (lexer->lookahead == ' ' || lexer->lookahead == '\t' || lexer->lookahead == '\n' ||
         lexer->lookahead == '\r') {
    lexer->advance(lexer, true);
  }

  if (valid_symbols[BLOCK_COMMENT] && lexer->lookahead == '/') {
    lexer->result_symbol = BLOCK_COMMENT;
    return scan_block_comment(lexer);
  }

  if (valid_symbols[RAW_STRING_LITERAL] && lexer->lookahead == 'r') {
    lexer->result_symbol = RAW_STRING_LITERAL;
    return scan_raw_string(lexer);
  }

  return false;
}
