/* The 1963 London accent for the One Man, Two Guvnors songs: which words change, and how to say them.
   Single dictionary words only (never lines of lyrics: this file is public).

   word: 'light London'            or 'light London > cockney'          ('-' = no change at that level)
   each side: 'how to say it|sounds'. Sounds: r = dropped R inside the word, R = dropped R at the END (comes back
   when the next word starts with a vowel), o = short O, oh = long O, t = crisp T, ah = "ah" words, a = short A,
   h = dropped H, th = TH to F/V, day = "day" towards "die". The cockney side lists only what it adds.
   Long O before an L ("rolling", "stole", "whole") stays put in London, so those aren't here. */
const ACCENT_SETS = ['om2g'];
const ACCENT_SOUNDS = [
  ['r', 'Drop the R', 'No R after a vowel. If you only fix one thing, fix this. In the lines, “-r” on the end means the R comes back, because the next word starts with a vowel.'],
  ['o', 'Short O', 'ŏ = short, with rounded lips. Never the American “gaht”.'],
  ['oh', 'Long O', 'Start it further forward: “geh-oo”.'],
  ['t', 'Crisp T', 'A clean T, never a D. In cockney it’s a catch in the throat, written ’.'],
  ['ah', '“Ah” words', 'A long “ah”, as in “father”.'],
  ['a', 'Short A', 'ă = short and flat. No nasal “ay-uh”.'],
  ['h', 'Drop the H', 'Cockney only. A little goes a long way.'],
  ['th', 'TH becomes F or V', 'Cockney only.'],
  ['day', '“Day” towards “die”', 'Cockney only. Lean towards it, don’t go all the way.'],
];
const ACCENT_WORDS = {
  // dropped R
  "anymore": 'enny-maw|R', "are": 'ah|R', "arms": 'ahmz|r', "bar": 'bah|R', "bladder": 'bladdah|R', "born": 'bawn|r', "burstin": 'buhstin|r',
  "cards": 'kahdz|r', "cigar": 'si-gah|R', "compares": 'kuhm-pehz|r', "curves": 'kuhvz|r', "door": 'daw|R', "ears": 'eeahz|r',
  "fierce": 'feeahss|r', "figure": 'figgah|R', "first": 'fuhst|r', "for": 'fuh|R', "fortune": 'faw-choon|r', "geezer": 'gee-zah|R',
  "girl": 'gehl|r', "guards": 'gahdz|r', "leonard's": 'len-uhdz|r', "liquor": 'likkah|R', "lord": 'lawd|r', "mugger": 'muggah|R',
  "near": 'neeah|R', "nerve": 'nuhv|r', "never": 'nevah|R', "our": 'ow-ah|R', "pier": 'peeah|R', "poor": 'paw|R', "purrs": 'puhz|r',
  "regulars": 'reg-yuh-luhz|r', "river": 'rivvah|R', "river's": 'rivvahz|r', "shiver": 'shivvah|R', "shudders": 'shuddahz|r',
  "staggered": 'staggahd|r', "start": 'staht|r', "swear": 'sweh|R', "their": 'theh|R', "there": 'theh|R', "they're": 'theh|R',
  "we're": 'weeah|R', "were": 'wuh|R', "wonder": 'wundah|R', "words": 'wuhdz|r', "worry": 'wuh-ree|r', "year": 'yeeah|R',
  "you're": 'yaw|R', "your": 'yaw|R',
  "another": 'anuthah|R > anuvvah|th', "others": 'uthahz|r > uvvahz|th',
  "heard": 'huhd|r > ’uhd|h', "her": 'huh|R > ’uh|h', "hers": 'huhz|r > ’uhz|h',
  "over": 'eh-oo-vah|R oh', "copper": 'kŏppah|R o', "after": 'ahf-tah|R ah', "afternoon": 'ahf-tah-noon|r ah',
  "chatter": 'chat-tah|R t > cha’ah|t', "deserted": 'di-zuh-tid|r t > di-zuh’id|t', "partying": 'pah-tee-ing|r t > pah’ee-ing|t',
  // short O
  "block": 'blŏck|o', "bobby": 'bŏbby|o', "colombina": 'kŏl-um-bee-nah|o', "cos": 'kŏz|o', "dropped": 'drŏpt|o', "from": 'frŏm|o',
  "gone": 'gŏn|o', "got": 'gŏt|o > gŏ’|t', "knocking": 'nŏcking|o', "long": 'lŏng|o', "lot": 'lŏt|o > lŏ’|t', "on": 'ŏn|o',
  "pockets": 'pŏckits|o', "promise": 'prŏmiss|o', "strong": 'strŏng|o', "tom": 'tŏm|o', "want": 'wŏnt|o', "was": 'wŏz|o',
  "what": 'wŏt|o > wŏ’|t',
  // long O
  "alone": 'uh-leh-oon|oh', "blow": 'bleh-oo|oh', "coast": 'keh-oost|oh', "don't": 'deh-oont|oh', "going": 'geh-oo-ing|oh',
  "know": 'neh-oo|oh', "most": 'meh-oost|oh', "motion": 'meh-oo-shun|oh', "no": 'neh-oo|oh', "no-one": 'neh-oo-wun|oh', "i.o.u": 'eye-eh-oo-yoo|oh',
  "i.o.u's": 'eye-eh-oo-yooz|oh', "oh": 'eh-oo|oh', "only": 'eh-oon-lee|oh', "own": 'eh-oon|oh', "pony": 'peh-oo-nee|oh', "shown": 'sheh-oon|oh', "so": 'seh-oo|oh',
  "those": 'theh-ooz|oh', "won't": 'weh-oont|oh', "hotel": 'heh-oo-tel|oh > ’eh-oo-tel|h',
  // crisp T
  "brighton": 'brigh-tun|t > brigh’n|t', "city": 'sit-tee|t > si’ee|t', "fighting": 'figh-ting|t > figh’ing|t', "little": 'lit-tul|t > li’ul|t',
  "mighty": 'migh-tee|t > migh’ee|t', "plenty": 'plen-tee|t > plen’ee|t', "politely": 'puh-lite-lee|t > puh-ligh’lee|t',
  "rattle": 'rat-tul|t > ra’ul|t', "waited": 'way-tid|t > why’id|t day', "waiting": 'way-ting|t > why’ing|t day',
  // "ah" words
  "ask": 'ahsk|ah', "asked": 'ahskt|ah', "asking": 'ahsking|ah', "can't": 'kahnt|ah', "chance": 'chahnce|ah', "class": 'klahss|ah',
  "dance": 'dahnce|ah', "dancing": 'dahn-sing|ah', "glance": 'glahnce|ah', "half": 'hahf|ah > ’ahf|h', "passing": 'pahssing|ah',
  // short A
  "carriage": 'kă-ridge|a', "fancy": 'făn-see|a', "gamblin": 'gămblin|a', "grand": 'grănd|a', "guaranteed": 'gă-run-teed|a',
  "hand": 'hănd|a > ’ănd|h', "man": 'măn|a', "paradise": 'pă-ruh-dice|a', "stands": 'stăndz|a',
  // cockney only: H
  "behind": '- > be-’ind|h', "had": '- > ’ad|h', "happy": '- > ’appy|h', "has": '- > ’az|h', "hasn't": '- > ’aznt|h', "have": '- > ’av|h',
  "he": '- > ’ee|h', "help": '- > ’elp|h', "hiding": '- > ’iding|h', "him": '- > ’im|h', "his": '- > ’iz|h', "hit": '- > ’it|h',
  "how": '- > ’ow|h', "whole": '- > ’ole|h', "who's": '- > ’ooz|h',
  // cockney only: TH
  "thin": '- > fin|th', "things": '- > fings|th', "think": '- > fink|th', "three": '- > free|th', "thrills": '- > frills|th',
  "through": '- > froo|th', "with": '- > wiv|th', "without": '- > wiv-out|th', "faithful": '- > fife-ful|th day',
  // cockney only: "day"
  "ain't": '- > ine’t|day', "aint": '- > ine’t|day', "aintcha": '- > ine-cha|day', "alleyway": '- > alley-wye|day', "always": '- > awl-wize|day',
  "came": '- > kime|day', "embrace": '- > em-brice|day', "game": '- > gime|day', "jail": '- > jile|day', "jailhouse": '- > jile-’ouse|day h',
  "late": '- > lite|day', "made": '- > mide|day', "makes": '- > mikes|day', "maniac": '- > mine-ee-ac|day', "patience": '- > pie-shunce|day',
  "played": '- > plide|day', "race": '- > rice|day', "races": '- > rice-iz|day', "take": '- > tike|day', "way": '- > wye|day', "weight": '- > wite|day',
};
const accentKey = (w) => w.toLowerCase().replace(/[‘’]/g, "'").replace(/^[^a-z]+|[^a-z]+$/g, '');
// One word on its own: { say, sounds: ['r', …], end: true when its last R is dropped }, or null when nothing changes.
function accentWord(w, cockney) {
  const key = accentKey(w), entry = Object.prototype.hasOwnProperty.call(ACCENT_WORDS, key) ? ACCENT_WORDS[key] : '';
  if (!entry) return null;
  const [light, more] = entry.split(' > ').map((x) => (x === '-' ? null : x.split('|')));
  if (!light && !(cockney && more)) return null;
  const tags = [...(light ? light[1].split(' ') : []), ...(cockney && more ? more[1].split(' ') : [])];
  return { key, say: cockney && more ? more[0] : light[0], sounds: [...new Set(tags.map((t) => t.replace('R', 'r')))], end: tags.includes('R') };
}
// A line's words in order. A dropped R at the end of a word comes back before a vowel sound ("over it"), unless there's a pause.
function accentLine(words, cockney) {
  return words.map((w, i) => {
    const a = accentWord(w, cockney), next = words[i + 1];
    if (!a || !a.end || !next || /[.,!?;:)”"—–-]$/.test(w)) return a;
    const n = accentWord(next, cockney), k = accentKey(next);
    const vowel = n && n.sounds.includes('h') ? /^’[aeiouă]/.test(n.say) : /^[aeiou]/.test(k) && !/^(one|once|u$|u's|use|uni)/.test(k);
    return vowel ? { ...a, say: `${a.say}-r`, link: true } : a;
  });
}
