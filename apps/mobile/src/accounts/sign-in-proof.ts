import type { ProofVerdict, SignInProof } from '@shared-expense/domain/crypto';
import type { Database } from '../storage';

/** The proof of a sign-in, and what the phone that shows it wants. */
export interface ShownProof extends SignInProof {
  groupId: string;
  /** The phone whose place the other one is to take. */
  replacedDeviceId: string;
}

/**
 * Whether the person at the other phone is the member whom the replaced phone stands for, by what
 * this phone knows of the group (ACCOUNTS-65.1, ADR-0103). It writes nothing down.
 */
export async function checkSignInProof(
  database: Database,
  shown: ShownProof,
): Promise<ProofVerdict> {
  void [database, shown];
  throw new Error('Not implemented');
}
