import type { ClaimStatus, ItemStatus } from './constants';

const ITEM_TRANSITIONS: Record<ItemStatus, readonly ItemStatus[]> = {
  draft: ['in_storage', 'archived'],
  in_storage: ['reserved', 'archived'],
  reserved: ['in_storage', 'returned'],
  returned: ['archived'],
  archived: ['in_storage'],
};

const CLAIM_TRANSITIONS: Record<ClaimStatus, readonly ClaimStatus[]> = {
  pending: ['approved', 'rejected', 'cancelled'],
  approved: ['completed', 'cancelled'],
  rejected: [],
  cancelled: [],
  completed: [],
};

export const canTransitionItem = (from: ItemStatus, to: ItemStatus) => ITEM_TRANSITIONS[from].includes(to);
export const canTransitionClaim = (from: ClaimStatus, to: ClaimStatus) => CLAIM_TRANSITIONS[from].includes(to);

/** Transitions an admin may trigger by hand. reserved/returned only happen through the claim workflow. */
export const MANUAL_ITEM_TARGETS: Record<ItemStatus, readonly ItemStatus[]> = {
  draft: ['in_storage', 'archived'],
  in_storage: ['archived'],
  reserved: [],
  returned: ['archived'],
  archived: ['in_storage'],
};
