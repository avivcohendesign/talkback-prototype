import { describe, expect, it } from "vitest";
import { isOffensive } from "./contentFilter";

describe("isOffensive", () => {
  it.each([
    ["alone", "שרמוטה"],
    ["inside a sentence", "הדיון הזה חרא, תודה"],
    ["with one prefix letter", "תקשיבו לשרמוטה"],
    ["with two prefix letters", "זה מה שהשרמוטה אמרה"],
    ["with niqqud", "שַׁרְמוּטָה"],
    ["with precomposed niqqud letters", "שׁרמוטה"],
    ["with invisible characters", "שר​מו‏טה"],
    ["with repeated letters", "שרמוווווטה"],
    ["with a final letter written as a regular one", "ערבושימ"],
    ["a repeated final letter", "מניאקיםםם"],
    ["after a maqaf", "אותה־שרמוטה"],
    ["in quotes after a prefix", 'ה"שרמוטה" הזאת'],
    ["a phrase", "כוס אמק על הוועדה"],
    ["a phrase with a prefix", "וכוס אמק"],
    ["a phrase split by punctuation", "כוס... אמק"],
    ["English in any case", "What the FuCk"],
    ["repeated letters that stand for one", "fuuuuck this"],
    ["repeated letters that stand for two", "assssshole"],
  ])("rejects a listed word %s", (_, text) => {
    expect(isOffensive(text)).toBe(true);
  });

  it.each([
    ["תזונה", "תוכנית תזונה בבתי הספר ובתזונה בצהרונים"],
    ["מזונות", "חוק המזונות, תשלום מזונות, ושהמזונות ייגבו, ולמזונות ילדים"],
    ["מזונה", "איכות מזונה של האוכלוסייה המבוגרת"],
    ["מכושים", "רכישת מכושים ואתים"],
    ["כוס", "כוס מים לכל תלמיד, ואמא של תלמיד"],
    ["כלי זין", "רישוי כלי זין ושוד מזוין"],
    ["ברזל זיון", "תקן לברזל זיון בבנייה"],
    ["Scunthorpe", "Scunthorpe and shitake"],
    ["אחרא", "האחראי על הנושא"],
  ])("accepts innocent text with %s", (_, text) => {
    expect(isOffensive(text)).toBe(false);
  });

  it.each([
    "הממשלה משקרת לציבור, וזו בושה וחרפה",
    "השר מושחת וצריך להתפטר",
    "הקואליציה והאופוזיציה נכשלו, זו הפקרות",
    "ראש הממשלה אחראי למחדל הזה",
    "הכיבוש, ההתנחלויות והטרור צריכים לעלות לדיון",
    "This government is corrupt and a disgrace",
  ])("accepts political criticism: %s", (text) => {
    expect(isOffensive(text)).toBe(false);
  });

  it("handles empty text and the longest allowed body", () => {
    expect(isOffensive("")).toBe(false);
    expect(isOffensive("ש".repeat(1000))).toBe(false);
    expect(isOffensive("ה ".repeat(500))).toBe(false);
  });
});
