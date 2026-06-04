const key = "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";

async function test() {
  console.log("Sending request...");
  try {
    const res = await fetch('https://integrate.api.nvidia.com/v1/chat/completions', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${key}`,
        'Accept': 'text/event-stream'
      },
      body: JSON.stringify({
        model: 'google/gemma-4-31b-it',
        messages: [{role: 'user', content: 'hello'}],
        temperature: 1,
        top_p: 1,
        max_tokens: 16384,
        stream: true,
        chat_template_kwargs: { enable_thinking: true }
      })
    });
    
    console.log("Status:", res.status);
    if (!res.ok) {
      console.log(await res.text());
      return;
    }
    
    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    
    while(true) {
      const {done, value} = await reader.read();
      if (done) {
        console.log("DONE");
        break;
      }
      console.log("CHUNK:", decoder.decode(value));
    }
  } catch(e) {
    console.error("ERROR", e);
  }
}
test();
