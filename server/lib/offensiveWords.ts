/*
 * The word list behind contentFilter.ts. A teammate reviews every change.
 *
 * Slurs and explicit curses ONLY. Never add political terms, names of people
 * or parties, or words of criticism (שקר, בושה, מושחת): blocking those would
 * break neutrality.
 *
 * Leave out words that also have an ordinary meaning, because posts about the
 * real subject would be rejected. Deliberately not here: כוס (a glass), זין
 * (כלי זין, weapons), מזוין (armed), זיון (concrete reinforcement), כלבה
 * (a dog), מפגר (lagging behind), פרחה (flourished), ניגר (flowing).
 * Where only one phrase is offensive, list the phrase.
 *
 * Entries are normalized like the text, so final letters, niqqud and case
 * don't matter. Hebrew prefixes are handled by the filter: don't list them.
 */

export const OFFENSIVE_WORDS = [
  // Curses
  "זונה",
  "זונות",
  "בנזונה",
  "בנזונות",
  "שרמוטה",
  "שרמוטות",
  "חרא",
  "מניאק",
  "מניאקים",
  "שמוק",
  "שמוקים",
  "כוסאמק",
  "כוסעמק",
  "כוסאמו",
  "כוסאומו",
  "כוס אמק",
  "כוס אמך",
  "כוס אמו",
  "כוס אמא שלך",
  "כוס אמא שלכם",
  "כוס אמא שלו",
  "כוס אמא שלהם",
  "זין עליך",
  "זין עליכם",
  "זין עליו",
  "זין עליהם",
  "על הזין",
  "תזדיין",
  "תזדייני",
  "תזדיינו",
  "לך להזדיין",
  "לכי להזדיין",
  "לכו להזדיין",

  // Slurs against groups of people
  "כושי",
  "כושים",
  "כושית",
  "כושיות",
  "ערבוש",
  "ערבושים",
  "ערבושית",
  "יהודון",
  "יהודונים",
  "אשכנאצי",
  "אשכנאצים",
  "קוקסינל",
  "קוקסינלים",

  // English
  "fuck",
  "fucks",
  "fucked",
  "fucker",
  "fuckers",
  "fucking",
  "motherfucker",
  "motherfuckers",
  "motherfucking",
  "shit",
  "shitty",
  "bullshit",
  "asshole",
  "assholes",
  "bitch",
  "bitches",
  "cunt",
  "cunts",
  "whore",
  "whores",
  "slut",
  "sluts",
  "nigger",
  "niggers",
  "nigga",
  "niggas",
  "faggot",
  "faggots",
  "kike",
  "kikes",
  "raghead",
  "ragheads",
  "towelhead",
  "towelheads",
];

/**
 * Ordinary words that look like a Hebrew prefix plus a listed word: child
 * support (מזונות) and "her food" (מזונה) are not מ + the curse, and
 * pickaxes (מכושים) are not מ + the slur.
 */
export const INNOCENT_WORDS = ["מזונות", "מזונה", "מכושים"];
