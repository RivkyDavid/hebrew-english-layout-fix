'use strict';
// Core logic (no vscode dependency) – keyboard-layout conversion and detection.
const fs = require('fs');
const path = require('path');
const KEYWORDS = require('./keywords');

// Standard Israeli Hebrew keyboard (SI-1452): English key -> Hebrew char
const EN_TO_HE = {
  q: '/', w: "'", e: 'ק', r: 'ר', t: 'א', y: 'ט', u: 'ו', i: 'ן', o: 'ם', p: 'פ',
  a: 'ש', s: 'ד', d: 'ג', f: 'כ', g: 'ע', h: 'י', j: 'ח', k: 'ל', l: 'ך', ';': 'ף', "'": ',',
  z: 'ז', x: 'ס', c: 'ב', v: 'ה', b: 'נ', n: 'מ', m: 'צ', ',': 'ת', '.': 'ץ', '/': '.'
};
const HE_TO_EN = {};
for (const [en, he] of Object.entries(EN_TO_HE)) HE_TO_EN[he] = en;

const HEB_LETTER = /[א-ת]/;
const FINALS = 'ךםןףץ';
const NON_FINAL_OF_FINAL = 'כמנפצ';

let commonWords, fullWords;
function loadWords() {
  if (!commonWords) {
    const read = (f) => fs.readFileSync(path.join(__dirname, '..', 'words', f), 'utf8').split('\n');
    commonWords = new Set(read('common.txt'));
    fullWords = new Set(read('full.txt'));
  }
}

/** Text typed in Hebrew layout -> what was meant in English layout. */
function hebToEng(text) {
  let out = '';
  for (const ch of text) out += HE_TO_EN[ch] !== undefined ? HE_TO_EN[ch] : ch;
  return out;
}

/** Text typed in English layout -> what was meant in Hebrew layout. */
function engToHeb(text) {
  let out = '';
  for (const ch of text) {
    const low = ch.toLowerCase();
    out += EN_TO_HE[low] !== undefined ? EN_TO_HE[low] : ch;
  }
  return out;
}

/** Does the text contain Hebrew letters? decides conversion direction. */
function hasHebrew(text) { return HEB_LETTER.test(text); }

function convertAuto(text) {
  return hasHebrew(text) ? hebToEng(text) : engToHeb(text);
}

/** Final letters only at the end, and no regular form of a final letter at the end. */
function isWellFormedHebrew(word) {
  const letters = word.replace(/['"׳״]/g, '');
  if (!/^[א-ת]+$/.test(letters)) return false;
  for (let i = 0; i < letters.length - 1; i++) {
    if (FINALS.includes(letters[i])) return false;
  }
  const last = letters[letters.length - 1];
  if (letters.length > 1 && NON_FINAL_OF_FINAL.includes(last)) return false;
  return true;
}

function isKnownEnglish(lower, identifiers) {
  loadWords();
  return KEYWORDS.has(lower) || fullWords.has(lower) || (identifiers && identifiers.has(lower));
}

/**
 * Collect English identifiers/words present in a document (lower-cased),
 * with their counts.
 */
function collectIdentifiers(text) {
  const map = new Map();
  const re = /[A-Za-z_$][A-Za-z0-9_$]*/g;
  let m;
  while ((m = re.exec(text))) {
    const k = m[0].toLowerCase();
    map.set(k, (map.get(k) || 0) + 1);
  }
  return map;
}

/**
 * Decide whether a Hebrew-layout token should be English.
 * Returns {replacement, confident} or null.
 */
function analyzeHebrewToken(token, identifiers) {
  loadWords();
  const conv = hebToEng(token);
  if (!/^[A-Za-z]+$/.test(conv)) return null;
  const lower = conv.toLowerCase();
  const inKeywords = KEYWORDS.has(lower);
  const inIdentifiers = identifiers ? (identifiers.get(lower) || 0) > 0 : false;
  const inCommon = commonWords.has(lower);
  const inFull = fullWords.has(lower);
  const wellFormed = isWellFormedHebrew(token);
  let ok;
  if (!wellFormed) {
    ok = (lower.length >= 2 && (inKeywords || inIdentifiers || inCommon)) || (lower.length >= 4 && inFull);
  } else {
    ok = (lower.length >= 3 && (inKeywords || inIdentifiers)) || (lower.length >= 4 && inCommon);
  }
  if (!ok) return null;
  return { replacement: conv, confident: !wellFormed };
}

/**
 * Decide whether an English-layout token should be Hebrew.
 * Returns {replacement, start, end} (offsets inside token) or null.
 */
function analyzeEnglishToken(token, identifiers) {
  if (/[A-Z]/.test(token)) return null;               // acronyms, camelCase – leave alone
  const core = token.replace(/^[,.;]+|[,.;]+$/g, '');
  if (!/[a-z]/.test(core)) return null;
  const letters = core.replace(/[,.;]/g, '');
  if (letters.length < 2 || token.length > 30) return null;
  if (/^[a-z]+$/.test(core)) {
    if (isKnownEnglish(core, null)) return null;
    if (identifiers && (identifiers.get(core) || 0) > 1) return null; // used elsewhere as an identifier
  }
  // Try the whole token (trailing ,.; are Hebrew letters ת ץ ף), then the core.
  const leadLen = token.length - token.replace(/^[,.;]+/, '').length;
  const candidates = [
    { text: token, start: 0 },
    { text: core, start: leadLen }
  ];
  for (const c of candidates) {
    const heb = engToHeb(c.text);
    if (heb.length >= 2 && isWellFormedHebrew(heb)) {
      return { replacement: heb, start: c.start, end: c.start + c.text.length };
    }
  }
  return null;
}

const HEB_TOKEN_RE = /[א-ת'\/A-Z]+/g;
const ENG_TOKEN_RE = /[A-Za-z,.;]+/g;

/** Variants of a Hebrew token with leading/trailing ' or / stripped. */
function hebrewVariants(token, offset) {
  const out = [{ text: token, start: offset }];
  const lead = token.match(/^['\/]+/);
  const trail = token.match(/['\/]+$/);
  const l = lead ? lead[0].length : 0;
  const t = trail ? trail[0].length : 0;
  if (l) out.push({ text: token.slice(l), start: offset + l });
  if (t) out.push({ text: token.slice(0, token.length - t), start: offset });
  if (l && t && token.length > l + t) out.push({ text: token.slice(l, token.length - t), start: offset + l });
  return out.filter((v) => HEB_LETTER.test(v.text));
}

/**
 * Scan text and return findings:
 * [{start, end, original, replacement, direction: 'he2en'|'en2he', confident}]
 */
function scanText(text, opts) {
  opts = opts || {};
  const identifiers = opts.identifiers || collectIdentifiers(text);
  const results = [];
  if (opts.hebToEng !== false) {
    HEB_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = HEB_TOKEN_RE.exec(text))) {
      if (!HEB_LETTER.test(m[0])) continue;
      for (const v of hebrewVariants(m[0], m.index)) {
        const r = analyzeHebrewToken(v.text, identifiers);
        if (r) {
          results.push({ start: v.start, end: v.start + v.text.length, original: v.text,
            replacement: r.replacement, direction: 'he2en', confident: r.confident });
          break;
        }
      }
    }
  }
  if (opts.engToHeb) {
    ENG_TOKEN_RE.lastIndex = 0;
    let m;
    while ((m = ENG_TOKEN_RE.exec(text))) {
      const before = text[m.index - 1];
      const after = text[m.index + m[0].length];
      // skip parts of identifiers, numbers, paths, urls, emails, etc.
      if (before && /[\w$@#\\\/\-:'"`]/.test(before)) continue;
      if (after && /[\w$@#\\\/\-:(\['"`]/.test(after)) continue;
      const r = analyzeEnglishToken(m[0], identifiers);
      if (r) {
        results.push({ start: m.index + r.start, end: m.index + r.end,
          original: m[0].slice(r.start, r.end), replacement: r.replacement, direction: 'en2he', confident: false });
      }
    }
  }
  return results.sort((a, b) => a.start - b.start);
}

/**
 * Find the token around/just before a column in a single line.
 * Returns {start, end, text} or null.
 */
function tokenAt(line, col) {
  const res = [];
  for (const re of [/[א-ת'\/A-Z]+/g, /[A-Za-z,']+[.;]?/g]) {
    re.lastIndex = 0;
    let m;
    while ((m = re.exec(line))) {
      const s = m.index, e = s + m[0].length;
      if (col >= s && col <= e) res.push({ start: s, end: e, text: m[0] });
    }
  }
  // Prefer tokens with Hebrew letters if they exist, otherwise English letters
  const heb = res.find((t) => HEB_LETTER.test(t.text));
  if (heb) {
    // trim surrounding quote/slash if the inner part is a known word
    const variants = hebrewVariants(heb.text, heb.start);
    for (const v of variants) {
      if (analyzeHebrewToken(v.text, null)) return { start: v.start, end: v.start + v.text.length, text: v.text };
    }
    return heb;
  }
  const eng = res.find((t) => /[A-Za-z]/.test(t.text));
  if (eng) {
    // strip a leading quote and trailing , . ; that look like punctuation only when the result is not better
    let { start, end, text } = eng;
    const lead = text.match(/^'+/);
    if (lead) { start += lead[0].length; text = text.slice(lead[0].length); }
    return { start, end, text };
  }
  return null;
}

module.exports = {
  EN_TO_HE, HE_TO_EN, hebToEng, engToHeb, convertAuto, hasHebrew, isWellFormedHebrew,
  collectIdentifiers, analyzeHebrewToken, analyzeEnglishToken, scanText, tokenAt
};
