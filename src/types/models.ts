export type AccountType =
  | 'checking' | 'savings' | 'credit' | 'investment' | 'cash' | 'loan' | 'other';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  balance: number;      // non-negative magnitude; liability vs asset derived from type
  currency: string;
  isArchived: boolean;
  updatedAt: number;    // epoch millis
}
