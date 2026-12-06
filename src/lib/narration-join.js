/* Joining wrapped narration lines.

   Banks print a long narration in a narrow column. The renderer wraps it in one of two ways and the PDF keeps
   no space character for either, so the geometry has to say which one it was:
     - a word-boundary wrap ("...-Payment" / "from Phone"): the next word did not fit, a space was lost;
     - a hard wrap inside a token ("E" / "xecution", "YouTub" / "e"): the line was filled to the column edge.
   A hard wrap can only happen on a line that is filled to the column limit, so a short line is always a word
   break. A filled line is ambiguous (a word may end exactly at the edge), so the text decides: a join that
   makes a known narration word, or leaves two fragments that are not words, is glued; two complete words are not. */

const WORDS = new Set((
  "payment pay paid from for to at by on in of the and phone upi imps neft rtgs ach nach ecs mandate execute execution test " +
  "remarks remark intent addmoney add money lite autopay auto debit credit transfer withdrawal deposit atm cash value ref " +
  "youtube premium subscription subscriptions google apple netflix spotify amazon prime media services service online " +
  "salary refund reversal charges charge interest dividend div sip mf fund funds broking limited ltd bank account " +
  "balance purchase sale order bill bills recharge mobile electricity insurance loan emi rent maintenance fee fees gst " +
  "cgst sgst igst card cred club clearing indian india private pvt ltd inc corp web self wallet topup sweep"
).split(" "));
const known = (w) => WORDS.has(w.toLowerCase());

/** Does the end of `tail` plus `head` spell a known word (even when the word starts inside a longer token)? */
const makesWord = (tail, head) => {
  for (let k = 1; k <= tail.length; k++) if (known(tail.slice(-k) + head) && tail.slice(-k).length + head.length >= 4) return true;
  return false;
};
const lineText = (toks) => toks.map((t) => t.str).join(" ");
const right = (toks) => { const l = toks[toks.length - 1]; return l.x + (l.w || 0); };
const charW = (toks) => { const n = lineText(toks).length || 1; return toks.reduce((s, t) => s + (t.w || 0), 0) / n || 4; };

/** Join the tokens of one line: separate items get a space only when there is a real gap between them. */
export function joinTokens(toks) {
  let out = "";
  toks.forEach((t, i) => {
    if (i === 0) { out = t.str; return; }
    const p = toks[i - 1];
    const gap = t.x - (p.x + (p.w || 0));
    const cw = (p.w && p.str.length) ? p.w / p.str.length : 4;
    out += (p.w && gap < 0.2 * cw ? "" : " ") + t.str;
  });
  return out;
}

/** Should `next` be glued to `prev` with no space? `limit` is the right edge of the narration column. */
export function gluesWithoutSpace(prev, next, limit) {
  const a = joinTokens(prev), b = joinTokens(next);
  if (!a || !b) return false;
  // a break right after an @, or between a handle's pieces, is never a word break
  if (/[@/]$/.test(a) || /^@/.test(b)) return true;
  const full = limit != null && limit - right(prev) <= 1.5 * charW(prev);
  if (/[^\s]-$/.test(a)) return true; // "...-" then the rest of the same token
  if (!full) return false; // the next word did not fit: an ordinary word wrap
  if (/\d$/.test(a) && /^\d/.test(b)) return true; // a reference number split across lines
  const tail = (a.match(/[A-Za-z]+$/) || [""])[0];
  const head = (b.match(/^[A-Za-z]+/) || [""])[0];
  if (!tail || !head) return false;
  if (known(tail) && known(head)) return false; // two complete words
  if (makesWord(tail, head)) return true; // the pieces make a word
  if (known(tail) || known(head)) return false; // one side is a word on its own
  return /^[a-z]/.test(head); // two fragments, the second a lower-case continuation
}

/** Join all wrapped lines of one row. */
export function joinWrapped(lines, limit) {
  let out = joinTokens(lines[0]);
  for (let i = 1; i < lines.length; i++) {
    out += (gluesWithoutSpace(lines[i - 1], lines[i], limit) ? "" : " ") + joinTokens(lines[i]);
  }
  return out;
}

/** The right edge of the narration column: the furthest any line that was followed by a wrapped line reaches. */
export function columnLimit(rows) {
  let m = null;
  for (const r of rows) for (let i = 0; i < r.lines.length - 1; i++) if (r.lines[i].length) m = Math.max(m ?? 0, right(r.lines[i]));
  return m;
}
