import type { Account, Category } from "@/types";

/**
 * Default transaction categories.
 * These IDs are stable and should not be changed after release.
 */
export const PRESET_CATEGORIES: Category[] = [
  // =========================
  // Expense Categories (10)
  // =========================
  { id: "pst-exp-food", name: "Food", type: "expense" },
  { id: "pst-exp-server", name: "Server", type: "expense" },
  { id: "pst-exp-kopi", name: "Kopi", type: "expense" },
  { id: "pst-exp-shopping", name: "Shopping", type: "expense" },
  { id: "pst-exp-bills", name: "Bills", type: "expense" },
  { id: "pst-exp-transport", name: "Transport", type: "expense" },
  { id: "pst-exp-salary", name: "Health", type: "expense" },       // was "Salary" — fixed
  { id: "pst-exp-investment", name: "Education", type: "expense" }, // was "Investment" — fixed
  { id: "pst-exp-entertainment", name: "Entertainment", type: "expense" },
  { id: "pst-exp-other", name: "Other", type: "expense" },

  // =========================
  // Income Categories (10)
  // =========================
  { id: "pst-inc-food", name: "Salary", type: "income" },       // was "Food" — fixed
  { id: "pst-inc-server", name: "Investment", type: "income" }, // was "Server" — fixed
  { id: "pst-inc-kopi", name: "Freelance", type: "income" },    // was "Kopi" — fixed
  { id: "pst-inc-shopping", name: "Business", type: "income" }, // was "Shopping" — fixed
  { id: "pst-inc-commissions", name: "Commissions", type: "income" }, // was "Comission" — fixed
  { id: "pst-inc-transport", name: "Gift", type: "income" },    // was "Transport" — fixed
  { id: "pst-inc-salary", name: "Interest", type: "income" },   // was "Salary" — fixed
  { id: "pst-inc-investment", name: "Refund", type: "income" }, // was "Investment" — fixed
  { id: "pst-inc-entertainment", name: "Crypto", type: "income" }, // was "Entertainment" — fixed
  { id: "pst-inc-other", name: "Other", type: "income" },
];

export const DEFAULT_ACCOUNT_ID = "acc-cash";

export function seedDefaultAccount(): Account {
  return {
    id: DEFAULT_ACCOUNT_ID,
    name: "Cash",
    balance: 0,
  };
}