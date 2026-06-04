const { AIEngine } = require('./ai-engine');
// Mock electron app for ai-engine
const path = require('path');
const fs = require('fs');

const Module = require('module');
const originalRequire = Module.prototype.require;
Module.prototype.require = function(id) {
  if (id === 'electron') {
    return {
      app: {
        getPath: () => '/tmp'
      }
    };
  }
  return originalRequire.apply(this, arguments);
};

const EngineClass = require('./ai-engine').AIEngine;
const engine = new EngineClass();
engine.setNvidiaApiKey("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");
engine.setModel("nvidia-google/gemma-4-31b-it");
engine.setMode("general");

console.log("Starting chat stream...");
engine.streamChat(
  "Hello, are you working?",
  (chunk, fullText) => {
    process.stdout.write(chunk);
  },
  (fullText) => {
    console.log("\n\nDONE.");
    process.exit(0);
  },
  (error) => {
    console.error("\n\nERROR:", error);
    process.exit(1);
  }
);
