// The scripted call used by the public demo: same wording as backend/database/seeders/DemoSeeder.php.
// Shared by the browser (plays the call) and the server (writes the transcript).
import type { CallOutcome } from "../types";

/** Set at build time for the hosted demo: sample data and scripted calls, no backend or API keys. */
export const DEMO = process.env.NEXT_PUBLIC_DEMO === "true";

export type Lang = "en" | "ur";

export const DEMO_ADDRESS = "House 22, Street 5, Model Town";

const EN = {
  yes: "Yes, please confirm it.",
  cancel: "No, I don't want it anymore. Please cancel the order.",
  change: "Yes, but please deliver it to a different address.",
  ask_address: "Sure. Please tell me your complete new address.",
  new_address: `${DEMO_ADDRESS}.`,
  read_back: `I've noted your new address as ${DEMO_ADDRESS}. Is that correct?`,
  address_ok: "Yes, that's correct.",
  question: "When will it be delivered?",
  answer:
    "Your order will arrive in two to five working days, and you pay the rider in cash. Shall I confirm your order, yes or no?",
  okay: "Okay, confirm it.",
  later: "I'm driving right now, can you call me later?",
  wrong: "I didn't order anything. You have the wrong number.",
  confirmed: "Your order is confirmed and will reach you in two to five working days. Thank you, have a great day!",
  cancelled: "No problem, I've cancelled your order. Thank you for your time. Goodbye!",
  callback: "No problem, we'll call you back a little later. Goodbye!",
  wrong_number: "Sorry for the trouble, it looks like we have the wrong number. Goodbye!",
};

export type LineKey = keyof typeof EN;

const UR: Record<LineKey, string> = {
  yes: "جی ہاں، کنفرم کر دیں۔",
  cancel: "نہیں، مجھے نہیں چاہیے۔ آرڈر کینسل کر دیں۔",
  change: "جی، لیکن ڈیلیوری ایڈریس تبدیل کرنا ہے۔",
  ask_address: "جی ضرور، براہ کرم اپنا مکمل نیا ایڈریس بتا دیں۔",
  new_address: `${DEMO_ADDRESS}.`,
  read_back: `میں نے نیا ایڈریس لکھ لیا ہے: ${DEMO_ADDRESS}۔ کیا یہ درست ہے؟`,
  address_ok: "جی، بالکل درست ہے۔",
  question: "ڈیلیوری کب تک ہوگی؟",
  answer: "آپ کا آرڈر دو سے پانچ ورکنگ دن میں پہنچ جائے گا۔ کیا میں آپ کا آرڈر کنفرم کر دوں؟ جی ہاں یا نہیں؟",
  okay: "ٹھیک ہے، کنفرم کر دیں۔",
  later: "میں ابھی مصروف ہوں، بعد میں کال کریں۔",
  wrong: "میں نے کوئی آرڈر نہیں کیا، غلط نمبر ہے۔",
  confirmed: "آپ کا آرڈر کنفرم ہو گیا ہے اور دو سے پانچ دن میں آپ تک پہنچ جائے گا۔ بہت شکریہ، اللہ حافظ!",
  cancelled: "ٹھیک ہے، آپ کا آرڈر کینسل کر دیا گیا ہے۔ وقت دینے کا شکریہ، اللہ حافظ!",
  callback: "کوئی بات نہیں، ہم آپ کو بعد میں دوبارہ کال کر لیں گے۔ اللہ حافظ!",
  wrong_number: "معذرت، شاید غلط نمبر پر کال ہو گئی۔ اللہ حافظ!",
};

export const SAY: Record<Lang, Record<LineKey, string>> = { en: EN, ur: UR };

export interface Reply {
  key: LineKey;
  /** What the agent says back. */
  answer: LineKey;
  intent: string;
  stage: string;
  /** Set when this reply settles the call. */
  outcome?: CallOutcome;
}

const YES: Reply = { key: "yes", answer: "confirmed", intent: "confirm", stage: "done", outcome: "confirmed" };
const OKAY: Reply = { ...YES, key: "okay" };
const CANCEL: Reply = { key: "cancel", answer: "cancelled", intent: "cancel", stage: "done", outcome: "cancelled" };
const LATER: Reply = { key: "later", answer: "callback", intent: "callback_later", stage: "done", outcome: "callback" };
const CHANGE: Reply = { key: "change", answer: "ask_address", intent: "change_address", stage: "collect_address" };
const QUESTION: Reply = { key: "question", answer: "answer", intent: "question", stage: "confirm_order" };
const WRONG: Reply = { key: "wrong", answer: "wrong_number", intent: "wrong_person", stage: "done", outcome: "wrong_number" };

/** What the customer can say after each agent line. */
export const REPLIES: Partial<Record<LineKey | "greeting", Reply[]>> = {
  greeting: [YES, CHANGE, QUESTION, CANCEL, LATER, WRONG],
  answer: [OKAY, CHANGE, CANCEL, LATER],
  ask_address: [{ key: "new_address", answer: "read_back", intent: "change_address", stage: "confirm_address" }],
  read_back: [{ ...YES, key: "address_ok" }],
};

/** Follows a list of customer replies through the script; null if they don't fit it. */
export function followScript(keys: string[]) {
  const lines: { role: "agent" | "customer"; key: LineKey }[] = [];
  let at: LineKey | "greeting" = "greeting";
  let outcome: CallOutcome | null = null;
  for (const key of keys) {
    const reply: Reply | undefined = outcome ? undefined : REPLIES[at]?.find((r) => r.key === key);
    if (!reply) return null;
    lines.push({ role: "customer", key: reply.key }, { role: "agent", key: reply.answer });
    at = reply.answer;
    outcome = reply.outcome ?? null;
  }
  return { lines, outcome, newAddress: keys.includes("address_ok") ? DEMO_ADDRESS : null };
}

export function greeting(
  order: { customerName: string; address: string; city: string; total: number; items: { name: string }[] },
  returning: boolean,
  lang: Lang,
): string {
  const first = order.customerName.split(" ")[0];
  const extra = order.items.length - 1;
  const total = order.total.toLocaleString("en-US");
  const item = order.items[0]?.name ?? "";
  if (lang === "ur") {
    const what = item + (extra > 0 ? ` اور ${extra === 1 ? "ایک" : extra} دیگر چیزوں` : "");
    return [
      `السلام علیکم ${first}! میں نور لائف اسٹائل سے بات کر رہا ہوں۔`,
      returning ? "دوبارہ خریداری کا بہت شکریہ!" : "",
      `آپ نے ${what} کا آرڈر دیا ہے، ${total} روپے، کیش آن ڈیلیوری۔`,
      `ڈیلیوری ${order.address}، ${order.city} پر ہوگی۔`,
      "کیا میں آرڈر کنفرم کر دوں؟",
    ].filter(Boolean).join(" ");
  }
  const what = item + (extra > 0 ? ` and ${extra} more item${extra > 1 ? "s" : ""}` : "");
  return [
    `Hi ${first}, this is Noor Lifestyle.`,
    returning ? "Thanks for shopping with us again!" : "",
    `You ordered ${what}, ${total} rupees, cash on delivery.`,
    `We'll deliver it to ${order.address}, ${order.city}.`,
    "Shall I confirm your order?",
  ].filter(Boolean).join(" ");
}
