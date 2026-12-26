// A text is an attempt at an instruction if its first word is the instruction's name, in any case (story 0006, Rule 3).
// An attempt that does not have the instruction's exact form is malformed, rather than free text.
export function isAttemptedInstruction(name: string, text: string): boolean {
  const firstWord = text.split(/\s/)[0];
  return firstWord.toUpperCase() === name;
}
