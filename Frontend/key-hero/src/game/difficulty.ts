export type Difficulty = {
  difficultyLevel: DifficultyLevels;
  alphabetPool: string;
};

export type DifficultyLevels = "easy" | "medium" | "hard" | "extreme";

export const difficulties: Difficulty[] = [
  { difficultyLevel: "easy", alphabetPool: "asdfjkl" },
  { difficultyLevel: "medium", alphabetPool: "asdfghjklqweruiop" },
  { difficultyLevel: "hard", alphabetPool: "abcdefghijklmnopqrstuvwxyz" },
  {
    difficultyLevel: "extreme",
    alphabetPool: "abcdefghijklmnopqrstuvwxyz1234567890",
  },
];

export const defaultDifficulty = difficulties[1];
