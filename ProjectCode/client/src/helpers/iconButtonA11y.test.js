import fs from 'fs';
import path from 'path';
import { findUnlabeledIconButtons } from './iconButtonA11y';

test('flags an icon button with no accessible name', () => {
  const source = [
    'const a = (',
    '  <IconButton onClick={onClose}>',
    '    <CloseIcon />',
    '  </IconButton>',
    ');',
  ].join('\n');
  expect(findUnlabeledIconButtons(source)).toEqual([2]);
});

test('accepts aria-label and aria-labelledby, static or dynamic', () => {
  const source = [
    '<IconButton aria-label="Close / 关闭" onClick={onClose}>',
    '<IconButton aria-label={liked ? "Unlike" : "Like"} onClick={toggle}>',
    '<IconButton aria-label={`Delete ${name}`} onClick={remove}>',
    '<IconButton aria-labelledby="title-id" onClick={open}>',
  ].join('\n');
  expect(findUnlabeledIconButtons(source)).toEqual([]);
});

test('handles multiline tags with sx objects and > inside strings', () => {
  const source = [
    '<IconButton',
    '  onClick={handleNext}',
    "  sx={{ content: 'a > b', '&:hover': { bgcolor: 'rgba(0,0,0,0.7)' } }}",
    '>',
    '  <NavigateNextIcon />',
    '</IconButton>',
    '<IconButton size="small" onClick={other} />',
  ].join('\n');
  expect(findUnlabeledIconButtons(source)).toEqual([1, 7]);
});

test('does not match longer component names', () => {
  const source = '<IconButtonGroup onClick={x}>\n<IconButtons onClick={y}>';
  expect(findUnlabeledIconButtons(source)).toEqual([]);
});

test('every icon button under src/ has an accessible name', () => {
  const srcRoot = path.join(__dirname, '..');
  // This scanner's own files mention the tag name in code; skip them.
  const ownFiles = new Set(['iconButtonA11y.js', 'iconButtonA11y.test.js']);
  const offenders = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
      } else if (
        entry.name.endsWith('.js') &&
        !entry.name.endsWith('.test.js') &&
        !ownFiles.has(entry.name)
      ) {
        const lines = findUnlabeledIconButtons(fs.readFileSync(full, 'utf8'));
        for (const line of lines) {
          offenders.push(`${path.relative(srcRoot, full)}:${line}`);
        }
      }
    }
  };
  walk(srcRoot);
  expect(offenders).toEqual([]);
});
