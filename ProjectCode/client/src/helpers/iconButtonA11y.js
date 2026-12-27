// Accessibility guard for icon-only buttons.
//
// Every MUI icon button in the client must carry an accessible name
// (aria-label or aria-labelledby) — an icon alone announces as just
// "button" to a screen reader. This module statically scans JSX source
// for icon-button opening tags and reports the ones without a name, so
// the coverage test in iconButtonA11y.test.js fails if a new unlabeled
// icon button lands anywhere under src/.

// Extract the opening tag starting at `start` (the index of the tag's
// "<"), walking to the ">" that closes it while skipping over quoted
// strings and balanced { } expressions (sx objects, template labels).
function extractOpeningTag(source, start) {
  let depth = 0;
  let quote = null;
  for (let i = start; i < source.length; i += 1) {
    const ch = source[i];
    if (quote) {
      if (ch === '\\') {
        i += 1;
      } else if (ch === quote) {
        quote = null;
      }
      continue;
    }
    if (ch === '"' || ch === "'" || ch === '`') {
      quote = ch;
    } else if (ch === '{') {
      depth += 1;
    } else if (ch === '}') {
      depth -= 1;
    } else if (ch === '>' && depth === 0) {
      return source.slice(start, i + 1);
    }
  }
  return source.slice(start);
}

// Returns the 1-based line numbers of every icon-button opening tag in
// `source` that has neither aria-label nor aria-labelledby.
export function findUnlabeledIconButtons(source) {
  const unlabeled = [];
  const tagStart = /<IconButton(?=[\s/>])/g;
  let match;
  while ((match = tagStart.exec(source)) !== null) {
    const tag = extractOpeningTag(source, match.index);
    if (!/aria-label\s*=/.test(tag) && !/aria-labelledby\s*=/.test(tag)) {
      unlabeled.push(source.slice(0, match.index).split('\n').length);
    }
  }
  return unlabeled;
}
