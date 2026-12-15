import test from "node:test";
import assert from "node:assert/strict";
import { exactReceipt } from "../lib/action-reconciliation.mjs";
const reference="a".repeat(64);
const url="https://trello.com/c/example";
const valid=v=>v.startsWith("https://trello.com/c/");
const result=items=>exactReceipt(items,"desc","url",reference,valid);
test("exact full marker permits reconciliation",()=>assert.equal(result([{desc:"Reviewed action\nAction reference: "+reference,url}]),url));
test("no result cannot authorize a repeat write",()=>assert.equal(result([]),null));
test("substring, short marker and unrelated marker do not reconcile",()=>{
  assert.equal(result([{desc:"Action reference: "+reference+"b",url}]),null);
  assert.equal(result([{desc:"Action reference: "+reference.slice(0,16),url}]),null);
  assert.equal(result([{desc:"Action reference: "+"b".repeat(64),url}]),null);
});
test("multiple results or untrusted URL fail closed",()=>{
  const desc="Action reference: "+reference;
  assert.equal(result([{desc,url},{desc,url:url+"2"}]),null);
  assert.equal(result([{desc,url:"https://evil.example/c/example"}]),null);
});
