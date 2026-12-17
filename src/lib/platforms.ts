// Gig apps people can tag on an income entry (optional). Free text is allowed through
// "Other", capped at 30 characters; the database enforces the same limit.
export const PLATFORMS = [
  "Swiggy", "Zomato", "Blinkit", "Zepto", "Uber", "Ola", "Rapido", "Porter", "Urban Company", "Amazon / Flipkart",
] as const;
export const PLATFORM_MAX = 30;

const ALIASES: Record<string, string> = {
  swiggy: "Swiggy", "swiggy instamart": "Swiggy", instamart: "Swiggy",
  zomato: "Zomato", blinkit: "Blinkit", zepto: "Zepto",
  uber: "Uber", "uber eats": "Uber", ola: "Ola", rapido: "Rapido", porter: "Porter",
  "urban company": "Urban Company", urbanclap: "Urban Company", "urban clap": "Urban Company",
  amazon: "Amazon / Flipkart", flipkart: "Amazon / Flipkart", "amazon flex": "Amazon / Flipkart",
  "amazon / flipkart": "Amazon / Flipkart",
  "स्विगी": "Swiggy", "ज़ोमैटो": "Zomato", "जोमैटो": "Zomato", "ज़ोमाटो": "Zomato", "उबर": "Uber",
  "ओला": "Ola", "रैपिडो": "Rapido", "ब्लिंकिट": "Blinkit", "ज़ेप्टो": "Zepto", "पोर्टर": "Porter",
};

/** Clean a typed or AI-suggested app name: known apps get their usual spelling,
 *  anything else is trimmed to 30 characters; empty, "none" or "work" means no app. */
export function normalizePlatform(input: unknown): string | null {
  const s = String(input ?? "").replace(/\s+/g, " ").trim();
  if (!s) return null;
  const low = s.toLowerCase();
  if (["none", "no app", "no", "na", "n/a", "work", "other", "cash"].includes(low)) return null;
  if (ALIASES[low]) return ALIASES[low];
  // Whole words only, so "cola shop" never becomes Ola. Longer names are tried first.
  const keys = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    const esc = k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    if (new RegExp(`(^|[^\\p{L}])${esc}($|[^\\p{L}])`, "u").test(low)) return ALIASES[k];
  }
  return s.slice(0, PLATFORM_MAX);
}

/** Find a known app named anywhere in a sentence ("meri Zomato ki earning"), whole words only. */
export function findPlatform(text: string): string | null {
  const low = String(text ?? "").toLowerCase();
  const keys = Object.keys(ALIASES).sort((a, b) => b.length - a.length);
  for (const k of keys) {
    const esc = k.replace(/[.*+?^${}()|[\]\\/]/g, "\\$&");
    if (new RegExp(`(^|[^\\p{L}\\p{M}])${esc}($|[^\\p{L}\\p{M}])`, "u").test(low)) return ALIASES[k];
  }
  return null;
}
