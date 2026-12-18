import test from "node:test";
import assert from "node:assert/strict";
import {modelUsage} from "../lib/ai-usage.mjs";
test("Groq actual input/output and cached token estimate",()=>{const r=modelUsage("ask-data","groq",{prompt_tokens:1000,completion_tokens:200,prompt_tokens_details:{cached_tokens:100}});assert.equal(r.estimatedCostUsd,0.000234);assert.equal(r.inputTokens,1000);assert.equal(r.outputTokens,200);});
test("Gemini includes thinking tokens and cache discount",()=>{const r=modelUsage("explain-margin","gemini",{promptTokenCount:1000,candidatesTokenCount:100,thoughtsTokenCount:50,cachedContentTokenCount:100});assert.equal(r.outputTokens,150);assert.equal(r.estimatedCostUsd,0.0004525);});
test("missing provider metadata never becomes zero cost",()=>assert.equal(modelUsage("ask-data","groq",{}).estimatedCostUsd,null));
test("usage output cannot expose prompt or key",()=>{const r=modelUsage("ask-data","groq",{prompt_tokens:3,completion_tokens:4,prompt:"private",key:"test-secret"});assert.ok(!JSON.stringify(r).includes("test-secret"));assert.ok(!JSON.stringify(r).includes("private"));});
