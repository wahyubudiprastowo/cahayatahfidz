import { readFile } from 'node:fs/promises';
import { arabicTokens } from '../src/services/recitationAlignment';

type BenchmarkItem = {
  id: string;
  reference: string;
  hypothesis: string;
  tags?: string[];
};

const normalize = arabicTokens;

function editDistance(reference: string[], hypothesis: string[]) {
  const matrix = Array.from({ length: reference.length + 1 }, (_, row) =>
    Array.from({ length: hypothesis.length + 1 }, (_, column) => row === 0 ? column : column === 0 ? row : 0),
  );
  for (let row = 1; row <= reference.length; row += 1) {
    for (let column = 1; column <= hypothesis.length; column += 1) {
      matrix[row][column] = reference[row - 1] === hypothesis[column - 1]
        ? matrix[row - 1][column - 1]
        : Math.min(matrix[row - 1][column - 1], matrix[row - 1][column], matrix[row][column - 1]) + 1;
    }
  }
  return matrix[reference.length][hypothesis.length];
}

const file = process.argv[2];
if (!file) {
  console.error('Usage: npx tsx scripts/tilawahBenchmark.ts path/to/items.json');
  process.exit(1);
}

const items = JSON.parse(await readFile(file, 'utf8')) as BenchmarkItem[];
if (!Array.isArray(items) || items.length === 0) throw new Error('Benchmark harus berupa array item berlabel.');

let totalErrors = 0;
let totalReferenceWords = 0;
const tags = new Map<string, { errors: number; words: number; items: number }>();
for (const item of items) {
  const reference = normalize(item.reference);
  const hypothesis = normalize(item.hypothesis);
  const errors = editDistance(reference, hypothesis);
  totalErrors += errors;
  totalReferenceWords += reference.length;
  for (const tag of item.tags || ['untagged']) {
    const current = tags.get(tag) || { errors: 0, words: 0, items: 0 };
    current.errors += errors;
    current.words += reference.length;
    current.items += 1;
    tags.set(tag, current);
  }
}

console.log(JSON.stringify({
  itemCount: items.length,
  wordErrorRate: Number((totalErrors / Math.max(1, totalReferenceWords)).toFixed(4)),
  wordCoverage: Number((Math.max(0, totalReferenceWords - totalErrors) / Math.max(1, totalReferenceWords)).toFixed(4)),
  byCondition: Object.fromEntries([...tags.entries()].map(([tag, value]) => [tag, {
    ...value,
    wordErrorRate: Number((value.errors / Math.max(1, value.words)).toFixed(4)),
  }])),
  note: 'Text benchmark only; it does not score tajwid or makhraj.',
}, null, 2));

