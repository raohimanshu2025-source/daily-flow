// Transaction descriptions are stored in English ("Income from Delivery", "Saved to School Fees").
// Show them in the chosen language without changing what is stored.
import { t } from "./i18n";

const SOURCE_KEYS: Record<string, string> = {
  Construction: "src.construction", Delivery: "src.delivery", "Auto Driving": "src.auto",
  "Shop Work": "src.shop", Painting: "src.painting", Other: "src.other",
};
const EXPENSE_CATEGORIES = ["food", "transport", "rent", "medical", "education", "shopping", "utilities", "other"];

export function sourceLabel(s: string): string {
  return SOURCE_KEYS[s] ? t(SOURCE_KEYS[s]) : s;
}

export function categoryLabel(c: string): string {
  const k = c.toLowerCase();
  return EXPENSE_CATEGORIES.includes(k) ? t(`expense.${k}`) : c;
}

export function txLabel(description: string): string {
  const inc = /^Income from (.+)$/.exec(description);
  if (inc) return t("tx.incomeFrom").replace("{x}", sourceLabel(inc[1]));
  const sav = /^Saved to (.+)$/.exec(description);
  if (sav) return t("tx.savedTo").replace("{x}", sav[1]);
  return categoryLabel(description);
}
