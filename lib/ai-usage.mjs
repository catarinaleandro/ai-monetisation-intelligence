// Server-only callers. Estimate standard list-price USD using provider-reported
// tokens, not dashboard data. Actual invoices may differ (free tier, discounts).
// Rates verified 2026-12-18:
// https://console.groq.com/docs/model/openai/gpt-oss-20b
// https://ai.google.dev/gemini-api/docs/pricing
const count = n=>Number.isSafeInteger(n)&&n>=0?n:null;
const rates={
 groq:{model:"openai/gpt-oss-20b",input:0.17,cached:0.09,output:0.36},
 gemini:{model:"gemini-3.1-flash-lite",input:0.25,cached:0.025,output:1.50},
};
export function modelUsage(feature,provider,usage){
 const r=rates[provider];
 if(!r)return null;
 const input=count(provider==="groq"?usage?.prompt_tokens:usage?.promptTokenCount);
 const baseOutput=count(provider==="groq"?usage?.completion_tokens:usage?.candidatesTokenCount);
 const thoughts=provider==="gemini"?count(usage?.thoughtsTokenCount??0):0;
 const cached=count(provider==="groq"?usage?.prompt_tokens_details?.cached_tokens??0:usage?.cachedContentTokenCount??0);
 const output=baseOutput===null||thoughts===null?null:baseOutput+thoughts;
 const valid=input!==null&&output!==null&&cached!==null&&cached<=input;
 const estimatedCostUsd=valid?Number((((input-cached)*r.input+cached*r.cached+output*r.output)/1e6).toFixed(10)):null;
 return {event:"ai_model_usage",feature,provider,model:r.model,inputTokens:input,outputTokens:output,cachedInputTokens:cached,estimatedCostUsd,pricing:"standard-list-2026-12-18",usageAvailable:valid};
}
export function recordModelUsage(feature,provider,usage){
 const event=modelUsage(feature,provider,usage);
 if(event)console.info(JSON.stringify(event));
 return event;
}
