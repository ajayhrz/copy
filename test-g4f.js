const { AIEngine } = require('./ai-engine.js');
const engine = new AIEngine();
engine.getModels().then(models => console.log(models)).catch(console.error);
