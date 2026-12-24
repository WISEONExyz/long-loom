/** The first BNB Chain address in a pasted address or link, lower case. Ignores transaction hashes. */
export function findBnbAddress(input: string): string | null {
  return input.match(/0x[0-9a-fA-F]{40}(?![0-9a-zA-Z])/)?.[0].toLowerCase() ?? null;
}
