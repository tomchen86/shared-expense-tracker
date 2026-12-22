/**
 * Asks Apple's on-device model, the language model that Apple Intelligence runs on the iPhone
 * itself, which of `choices` fits a store named `storeName`, and resolves with the one it chooses
 * (LEDGER-526.1, ADR-0081). Rejects when the model cannot be asked and when it gives no answer
 * (LEDGER-528.1). It may take many seconds: the caller stops waiting (LEDGER-529.1). The
 * acceptance tests stand in for this file.
 */
export const chooseOnDevice: (
  storeName: string,
  choices: readonly string[],
) => Promise<string> = async () => {
  throw new Error('Not implemented: issue 494');
};
