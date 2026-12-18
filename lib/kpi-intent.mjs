// The classifier may suggest a metric, but precise KPI names and relative periods
// take precedence. Never use assistant-authored figures as evidence.
const patterns = [
 ["margin",/\b(?:contribution\s+margin|margin percentage|margin)\b/i],
 ["servingCost",/\b(?:ai\s+)?serving\s+costs?\b/i],
 ["mrr",/\b(?:mrr|monthly recurring revenue)\b/i],
 ["paidAccounts",/\b(?:paid accounts|paying accounts|paid subscriptions)\b/i],
 ["activeUsers",/\b(?:monthly\s+)?active\s+(?:ai\s+)?(?:users|accounts)\b/i],
 ["allowanceEncounters",/\ballowance encounters?\b/i],
 ["allowanceAccounts",/\b(?:accounts reaching allowance|accounts at allowance|allowance accounts)\b/i],
 ["upgradePrompts",/\bupgrade prompts?\b/i],
 ["requests",/\b(?:ai\s+)?requests?\b/i],
 ["revenue",/\b(?:subscription\s+)?revenue\b/i],
 ["contribution",/\b(?:simplified\s+)?contribution\b/i],
];
// Only normalize a narrow, known KPI synonym/typo, not arbitrary instructions.
const normalize = value => String(value).normalize("NFD").replace(/\p{M}/gu,"").toLowerCase();
function nearWord(word,target) {
  if (Math.abs(word.length-target.length)>1) return false;
  let a=0,b=0,edits=0;
  while (a<word.length && b<target.length) {
    if(word[a]===target[b]){a++;b++;continue;}
    if(++edits>1)return false;
    if(word.length>=target.length)a++;
    if(target.length>=word.length)b++;
  }
  return edits+(word.length-a)+(target.length-b)<=1;
}
export function explicitMetric(question) {
  const normalized=normalize(question);
  if (/\b(?:margen de contribucion|margem de contribuicao|margen porcentual|margem percentual)\b/.test(normalized)) return "margin";
  const words=normalized.match(/[a-z]+/g)||[];
  // A near spelling of margin next to contribution is more specific than dollars.
  if(words.some((word,i)=>nearWord(word,"contribution")&&nearWord(words[i+1]||"","margin")))return "margin";
  return patterns.find(([,pattern])=>pattern.test(normalized))?.[0];
}
const earlier = month=>{const d=new Date(month+"T00:00:00Z");d.setUTCMonth(d.getUTCMonth()-1);return d.toISOString().slice(0,10);};
export function resolveIntent(intent,question,history,selectedMonth) {
 if(!intent || intent.metric==="unsupported")return intent;
 const followup=/^\s*(?:and\s+)?(?:the\s+)?(?:last|previous|prior)\s+month\s*[?.!]?\s*$/i.test(question);
 const last=history.filter(t=>t.role==="user").at(-1)?.text||"";
 const metric=explicitMetric(question)||(followup?explicitMetric(last):undefined)||intent.metric;
 let month=intent.month,compare=intent.compare;
 if(/\b(?:selected|current|this)\s+month\b/i.test(question))month=selectedMonth;
 if(followup && explicitMetric(last)){
  const priorPeriod=/\b(?:last|previous|prior)\s+month\b/i.test(last) && !/\b(?:change|compare|versus|vs\.?|from)\b/i.test(last);
  const direct=last.match(/\b(20\d{2})-(0[1-9]|1[0-2])\b/);
  month=earlier(direct?direct[0]+"-01":priorPeriod?earlier(selectedMonth):selectedMonth);compare=false;
 }
 if(/\b(?:change|changed|compare|versus|vs\.?|difference)\b/i.test(question)&&/\b(?:last|previous|prior)\s+month\b/i.test(question)){month=selectedMonth;compare=true;}
 return {...intent,metric,month,compare};
}
