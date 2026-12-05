import { SEARCH_SYNONYMS } from "@/domains/discovery/schemas";

export function tokenize(input: string) {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .split(/\s+/g)
    .map((token) => token.trim())
    .filter((token) => token.length >= 2);
}

export function expandSearchTerms(query: string) {
  const baseTokens = tokenize(query);
  const expanded = new Set<string>(baseTokens);

  for (const token of baseTokens) {
    const synonyms = SEARCH_SYNONYMS[token] ?? [];

    for (const synonym of synonyms) {
      expanded.add(synonym.toLowerCase());
      for (const nested of tokenize(synonym)) {
        expanded.add(nested);
      }
    }
  }

  return Array.from(expanded);
}

export function levenshteinDistance(left: string, right: string) {
  if (left === right) {
    return 0;
  }

  if (left.length === 0) {
    return right.length;
  }

  if (right.length === 0) {
    return left.length;
  }

  const matrix: number[][] = Array.from({ length: left.length + 1 }, () => []);

  for (let i = 0; i <= left.length; i += 1) {
    matrix[i][0] = i;
  }

  for (let j = 0; j <= right.length; j += 1) {
    matrix[0][j] = j;
  }

  for (let i = 1; i <= left.length; i += 1) {
    for (let j = 1; j <= right.length; j += 1) {
      const substitutionCost = left[i - 1] === right[j - 1] ? 0 : 1;

      matrix[i][j] = Math.min(
        matrix[i - 1][j] + 1,
        matrix[i][j - 1] + 1,
        matrix[i - 1][j - 1] + substitutionCost,
      );
    }
  }

  return matrix[left.length][right.length];
}

export function isFuzzyMatch(term: string, word: string) {
  const lengthDelta = Math.abs(term.length - word.length);

  if (lengthDelta > 2) {
    return false;
  }

  const maxDistance = term.length <= 5 ? 1 : 2;
  return levenshteinDistance(term, word) <= maxDistance;
}
