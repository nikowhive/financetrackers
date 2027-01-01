import { FinanceState } from '../types/finance';

export const SEED_DATA: FinanceState = {
  theme: 'light',
  privacyMode: false,
  entities: [
    {
      id: 1,
      name: 'Personal',
      slug: 'personal',
      type: 'personal',
      currency: 'NPR',
      is_active: true,
    },
    {
      id: 2,
      name: 'Startup A',
      slug: 'startup-a',
      type: 'business',
      currency: 'NPR',
      is_active: true,
    },
    {
      id: 3,
      name: 'Startup B',
      slug: 'startup-b',
      type: 'business',
      currency: 'NPR',
      is_active: true,
    },
  ],
  accounts: [
    {
      id: 1,
      name: 'MBL Personal',
      type: 'bank',
      owner_entity_id: 1,
      opening_balance: 85000,
    },
    {
      id: 2,
      name: 'SBL',
      type: 'bank',
      owner_entity_id: 1,
      opening_balance: 42000,
    },
    {
      id: 3,
      name: 'MBL Company',
      type: 'bank',
      owner_entity_id: 2,
      opening_balance: 150000,
    },
    {
      id: 4,
      name: 'eSewa',
      type: 'wallet',
      owner_entity_id: 1,
      opening_balance: 8500,
    },
  ],
  categories: [
    // Global shared categories (entity_id === null)
    { id: 1, entity_id: null, name: 'Bank Interest', type: 'income' },
    { id: 2, entity_id: null, name: 'Refund & Cashback', type: 'income' },
    { id: 3, entity_id: null, name: 'Transport & Fuel', type: 'expense' },
    { id: 4, entity_id: null, name: 'Bank Charges', type: 'expense' },
    { id: 5, entity_id: null, name: 'Misc Expense', type: 'expense' },

    // Personal categories
    { id: 6, entity_id: 1, name: 'Salary', type: 'income' },
    { id: 7, entity_id: 1, name: 'Groceries & Dining', type: 'expense' },
    { id: 8, entity_id: 1, name: 'Rent & Utilities', type: 'expense' },
    { id: 9, entity_id: 1, name: 'Health & Fitness', type: 'expense' },

    // Startup A categories
    { id: 10, entity_id: 2, name: 'Client Retainer', type: 'income' },
    { id: 11, entity_id: 2, name: 'Product Sales', type: 'income' },
    { id: 12, entity_id: 2, name: 'Cloud & SaaS', type: 'expense' },
    { id: 13, entity_id: 2, name: 'Contractor Payout', type: 'expense' },

    // Startup B categories
    { id: 14, entity_id: 3, name: 'Consulting Fee', type: 'income' },
    { id: 15, entity_id: 3, name: 'Domain & Hosting', type: 'expense' },
    { id: 16, entity_id: 3, name: 'Marketing Ads', type: 'expense' },
  ],
  transactions: [
    // 1. Company income landing in Personal bank account (cross-entity!)
    {
      id: 1,
      account_id: 1, // MBL Personal (owner: Personal)
      entity_id: 2, // Startup A
      category_id: 10, // Client Retainer
      type: 'income',
      amount: 35000,
      transfer_group_id: null,
      transaction_date: '2026-12-29',
      description: 'Himalaya Tech Q4 retainer deposit',
    },
    // 2. Personal expense paid from Company bank account (cross-entity!)
    {
      id: 2,
      account_id: 3, // MBL Company (owner: Startup A)
      entity_id: 1, // Personal
      category_id: 7, // Groceries & Dining
      type: 'expense',
      amount: 5000,
      transfer_group_id: null,
      transaction_date: '2026-12-28',
      description: 'Family dinner & Bhatbhateni groceries',
    },
    // 3. Internal transfer between same-entity accounts (Personal -> Personal)
    {
      id: 3,
      account_id: 1, // MBL Personal
      entity_id: 1, // Personal
      category_id: null,
      type: 'transfer_out',
      amount: 12000,
      transfer_group_id: 'txg-seed-1',
      transaction_date: '2026-12-27',
      description: 'Top-up eSewa wallet',
    },
    {
      id: 4,
      account_id: 4, // eSewa
      entity_id: 1, // Personal
      category_id: null,
      type: 'transfer_in',
      amount: 12000,
      transfer_group_id: 'txg-seed-1',
      transaction_date: '2026-12-27',
      description: 'Top-up eSewa wallet',
    },
    // Startup A regular business activity
    {
      id: 5,
      account_id: 3, // MBL Company
      entity_id: 2, // Startup A
      category_id: 10, // Client Retainer
      type: 'income',
      amount: 85000,
      transfer_group_id: null,
      transaction_date: '2026-12-24',
      description: 'Everest Logistics software milestone',
    },
    {
      id: 6,
      account_id: 3, // MBL Company
      entity_id: 2, // Startup A
      category_id: 12, // Cloud & SaaS
      type: 'expense',
      amount: 14500,
      transfer_group_id: null,
      transaction_date: '2026-12-22',
      description: 'AWS & workspace subscriptions',
    },
    // Startup B income landing in Personal SBL bank (cross-entity!)
    {
      id: 7,
      account_id: 2, // SBL (owner: Personal)
      entity_id: 3, // Startup B
      category_id: 14, // Consulting Fee
      type: 'income',
      amount: 15000,
      transfer_group_id: null,
      transaction_date: '2026-12-21',
      description: 'UI audit invoice settlement',
    },
    // Startup B expense paid from Startup A bank (cross-entity!)
    {
      id: 8,
      account_id: 3, // MBL Company (owner: Startup A)
      entity_id: 3, // Startup B
      category_id: 15, // Domain & Hosting
      type: 'expense',
      amount: 3500,
      transfer_group_id: null,
      transaction_date: '2026-12-19',
      description: 'Annual .com.np renewal & DNS',
    },
    // Regular Personal transactions
    {
      id: 9,
      account_id: 2, // SBL
      entity_id: 1, // Personal
      category_id: 6, // Salary
      type: 'income',
      amount: 62000,
      transfer_group_id: null,
      transaction_date: '2026-12-15',
      description: 'Monthly director draw',
    },
    {
      id: 10,
      account_id: 2, // SBL
      entity_id: 1, // Personal
      category_id: 8, // Rent & Utilities
      type: 'expense',
      amount: 18000,
      transfer_group_id: null,
      transaction_date: '2026-12-10',
      description: 'Apartment rent & fiber internet',
    },
    {
      id: 11,
      account_id: 4, // eSewa
      entity_id: 1, // Personal
      category_id: 3, // Transport & Fuel
      type: 'expense',
      amount: 2400,
      transfer_group_id: null,
      transaction_date: '2026-12-26',
      description: 'Pathao rides & fuel refill',
    },
  ],
};
