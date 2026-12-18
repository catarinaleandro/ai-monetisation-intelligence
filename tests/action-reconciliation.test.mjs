import test from "node:test";import assert from "node:assert/strict";import {exactReceipt} from "../lib/action-reconciliation.mjs";
const ref="a".repeat(64),url="https://github.com/example/repo/issues/1",item={body:"Action reference: "+ref,html_url:url},valid=u=>u===url;
test("one exact positive match reconciles",()=>assert.equal(exactReceipt([item],"body","html_url",ref,valid),url));
test("missing or duplicate result cannot retry",()=>{assert.equal(exactReceipt([],"body","html_url",ref,valid),null);assert.equal(exactReceipt([item,item],"body","html_url",ref,valid),null);});
test("substring and wrong URL fail",()=>{assert.equal(exactReceipt([{...item,body:item.body+" extra"}],"body","html_url",ref,valid),null);assert.equal(exactReceipt([{...item,html_url:"https://bad.example"}],"body","html_url",ref,valid),null);});
test("invalid marker rejected",()=>assert.equal(exactReceipt([item],"body","html_url","a".repeat(16)+"bad",valid),null));
