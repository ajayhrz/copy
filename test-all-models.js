const fs = require('fs');

const config = JSON.parse(fs.readFileSync('/Users/ajaymishra/Library/Application Support/codeghost/codeghost-config.json', 'utf8'));
const geminiKey = config.geminiApiKey;
const groqKey = config.groqApiKey; // wait, let's see if groq key is set
const nvidiaKey = config.nvidiaApiKey;

async function testGroq(model) {
  if (!groqKey) return { model, status: 'No Key' };
  try {
    const res = await fetch('https://api.groq.com/openai/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${groqKey}` },
      body: JSON.stringify({ model, messages: [{role:'user',content:'hi'}], max_tokens: 10 })
    });
    return { model, status: res.status === 200 ? 'OK' : `Fail (${res.status})` };
  } catch(e) { return { model, status: 'Error' }; }
}

async function testNvidia(model) {
  if (!nvidiaKey) return { model, status: 'No Key' };
  try {
    const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Authorization': `Bearer ${nvidiaKey}` },
      body: JSON.stringify({ model, messages: [{role:'user',content:'hi'}], max_tokens: 10 })
    });
    return { model, status: res.status === 200 ? 'OK' : `Fail (${res.status})` };
  } catch(e) { return { model, status: 'Error' }; }
}

async function testGemini() {
  if (!geminiKey) return { model: 'gemini', status: 'No Key' };
  try {
    // simplified check
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/gemini-1.5-pro:generateContent?key=${geminiKey}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ contents: [{parts:[{text:'hi'}]}] })
    });
    return { model: 'gemini', status: res.status === 200 ? 'OK' : `Fail (${res.status})` };
  } catch(e) { return { model: 'gemini', status: 'Error' }; }
}

async function runTests() {
  console.log("Testing Groq models...");
  const groqResults = await Promise.all([
    testGroq('llama3-8b-8192'),
    testGroq('llama3-70b-8192'),
    testGroq('mixtral-8x7b-32768'),
    testGroq('gemma2-9b-it')
  ]);
  console.table(groqResults);

  console.log("\nTesting NVIDIA models...");
  const nvidiaResults = await Promise.all([
    testNvidia('z-ai/glm-5.1'),
    testNvidia('meta/llama-3.1-70b-instruct'),
    testNvidia('google/gemma-4-31b-it')
  ]);
  console.table(nvidiaResults);

  console.log("\nTesting Gemini...");
  const geminiResult = await testGemini();
  console.table([geminiResult]);
}

runTests();
