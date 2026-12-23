export interface WordSearch {
  grid: string[][];
  words: string[];
}

const SIZE = 11;
const DIRECTIONS = [[0, 1], [1, 0], [1, 1], [-1, 1]] as const;
const FILLER = "BCDFGHLMNPRSTVZAEIOU";
/** What must not turn up by chance in a present. */
const UNWANTED = /PUT[AO]|MIERD|CULO|POLLA|TETA|TONT[AO]|FE[AO]|GORD[AO]|NAZI/;

/** Uppercase letters without accents, keeping the Ñ. */
function letters(text: string): string {
  return text.toUpperCase().replace(/Ñ/g, "\u0001").normalize("NFD").replace(/[^A-Z\u0001]/g, "").replace(/\u0001/g, "Ñ");
}

/** The receiver's name and the longest word that fits of each topic. */
export function puzzleWords(recipient: string, topics: string[]): string[] {
  const longest = (text: string) =>
    text.split(/\s+/).map(letters).filter((w) => w.length >= 3 && w.length <= SIZE).sort((a, b) => b.length - a.length)[0];
  return [...new Set([recipient, ...topics].map(longest).filter(Boolean))];
}

/** Small seeded generator (mulberry32): the same copy always prints the same puzzle. */
function randomFrom(seed: string): () => number {
  let state = 0;
  for (const char of seed) state = (Math.imul(state, 31) + char.codePointAt(0)!) | 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function lines(grid: string[][]): string[] {
  const all: string[] = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      for (const [dr, dc] of DIRECTIONS) {
        if (grid[r - dr]?.[c - dc]) continue;
        let line = "";
        for (let i = 0; grid[r + dr * i]?.[c + dc * i]; i++) line += grid[r + dr * i][c + dc * i];
        all.push(line, [...line].reverse().join(""));
      }
    }
  }
  return all;
}

function attempt(words: string[], random: () => number): WordSearch {
  const pick = (n: number) => Math.floor(random() * n);
  const cells: (string | null)[][] = Array.from({ length: SIZE }, () => Array(SIZE).fill(null));
  const placed: string[] = [];
  for (const word of words) {
    for (let tries = 0; tries < 200; tries++) {
      const [dr, dc] = DIRECTIONS[pick(DIRECTIONS.length)];
      const [row, col] = [pick(SIZE), pick(SIZE)];
      const at = [...word].map((letter, i) => ({ letter, r: row + dr * i, c: col + dc * i }));
      if (!at.every(({ letter, r, c }) => cells[r]?.[c] === null || cells[r]?.[c] === letter)) continue;
      for (const { letter, r, c } of at) cells[r][c] = letter;
      placed.push(word);
      break;
    }
  }
  return { grid: cells.map((row) => row.map((cell) => cell ?? FILLER[pick(FILLER.length)])), words: placed };
}

export function makeWordSearch(words: string[], seed: string): WordSearch {
  const random = randomFrom(seed);
  let puzzle = attempt(words, random);
  // A given word may hold one of them ("feos"), so it stops after a few tries
  for (let i = 0; i < 20 && lines(puzzle.grid).some((line) => UNWANTED.test(line)); i++) puzzle = attempt(words, random);
  return puzzle;
}
