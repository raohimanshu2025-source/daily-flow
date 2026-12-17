import { t } from "@/lib/i18n";

// Kinds of work for income entries (stored in English, shown translated).
export const SOURCE_KEYS: Record<string, string> = { Construction: "construction", Delivery: "delivery", "Auto Driving": "auto", "Shop Work": "shop", Painting: "painting", Other: "other" };
export const SOURCES = Object.keys(SOURCE_KEYS);
export const sourceLabel = (s: string) => (SOURCE_KEYS[s] ? t(`src.${SOURCE_KEYS[s]}`) : s);
