export const stageCount = 11;
export const stageNumbers = Array.from({ length: stageCount }, (_, i) => i + 1);
export const stageLabel = (n: number) => n === stageCount ? "ED" : n + "단계";
export const stageCode = (n: number) => n === stageCount ? "ED" : String(n).padStart(2, "0");
