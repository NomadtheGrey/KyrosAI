// Configuration for AI API integration
// Set USE_REAL_API to true and configure API keys when ready to use real AI
import { AVAILABLE_MODELS} from "./groqAI" 

export const USE_REAL_API = false;

// API Configuration - Add your keys here when ready
export const API_CONFIG = {
  groq: {
    apiKey: import.meta.env.VITE_GROQ_API_KEY || "",
    model: AVAILABLE_MODELS[0],
  },
  gemini: {
    apiKey: import.meta.env.VITE_GEMINI_API_KEY || "",
    model: "gemini-pro",
  },
  openai: {
    apiKey: import.meta.env.VITE_OPENAI_API_KEY || "",
    model: "gpt-4-turbo-preview",
  },
};

// Mock AI routing models for realistic feel
export const MOCK_MODELS = [
  { name: "DeepSeek Coder", icon: "code", color: "text-blue-400" },
  { name: "Llama 3.3 70B", icon: "brain", color: "text-purple-400" },
  { name: "Claude 3 Opus", icon: "sparkles", color: "text-orange-400" },
  { name: "GPT-4 Turbo", icon: "zap", color: "text-green-400" },
  { name: "Mixtral 8x7B", icon: "layers", color: "text-cyan-400" },
  { name: "Gemini Pro", icon: "gem", color: "text-pink-400" },
];

// Mock responses for different types of prompts
export const MOCK_RESPONSES = {
  coding: [
    "I'll help you with that code. Here's an optimized solution:\n\n```javascript\nfunction optimizedFunction(data) {\n  return data\n    .filter(item => item.isActive)\n    .map(item => ({\n      ...item,\n      processed: true\n    }));\n}\n```\n\nThis approach uses method chaining for better readability and performance. Let me know if you need any clarification!",
    "Looking at your code, I can suggest a few improvements:\n\n1. **Use const instead of let** when the variable won't be reassigned\n2. **Extract magic numbers** into named constants\n3. **Add proper error handling**\n\nHere's the refactored version:\n\n```typescript\nconst MAX_RETRIES = 3;\nconst TIMEOUT_MS = 5000;\n\nasync function fetchWithRetry(url: string): Promise<Response> {\n  for (let attempt = 0; attempt < MAX_RETRIES; attempt++) {\n    try {\n      return await fetch(url, { timeout: TIMEOUT_MS });\n    } catch (error) {\n      if (attempt === MAX_RETRIES - 1) throw error;\n    }\n  }\n  throw new Error('Unreachable');\n}\n```",
  ],
  general: [
    "That's a great question! Let me break it down for you.\n\nThe key concepts to understand are:\n\n1. **Foundation**: Start with the basics and build up\n2. **Practice**: Regular hands-on experience is essential\n3. **Iteration**: Improve through continuous refinement\n\nWould you like me to elaborate on any of these points?",
    "I'd be happy to help you understand this better.\n\n**Here's how it works:**\n\nThe process involves several interconnected steps that work together seamlessly. Each component plays a crucial role in the overall system.\n\n- First, the input is processed and validated\n- Then, the core logic transforms the data\n- Finally, the output is formatted and returned\n\nDoes this help clarify things?",
    "Absolutely! This is a fascinating topic.\n\n**Key insights:**\n\n> \"The best way to learn is by doing.\"\n\nI recommend starting with small experiments and gradually increasing complexity. This approach helps build intuition while avoiding overwhelm.\n\nWant me to suggest some specific exercises to get started?",
  ],
  creative: [
    "What a wonderful creative challenge! Here are some ideas to spark inspiration:\n\n**Concept 1: The Unexpected Journey**\nA protagonist discovers their mundane routine hides something extraordinary.\n\n**Concept 2: Echoes of Tomorrow**\nExplore how today's choices ripple into an uncertain future.\n\n**Concept 3: The Last Conversation**\nA poignant dialogue that changes everything.\n\nWhich direction resonates with you?",
  ],
  file: [
    "I've analyzed the uploaded file and here's what I found:\n\n**Document Summary:**\n- Type: Technical documentation\n- Pages: 12\n- Key topics: API integration, authentication, data models\n\n**Main Takeaways:**\n1. The authentication flow uses OAuth 2.0 with JWT tokens\n2. Rate limiting is set at 1000 requests per hour\n3. Webhooks are available for real-time updates\n\nWould you like me to dive deeper into any specific section?",
    "I've processed your file and extracted the relevant information:\n\n**Analysis Results:**\n\nThe document contains structured data with the following insights:\n\n- **Total Records**: 1,247 entries\n- **Date Range**: January 2024 - Present\n- **Key Metrics**: 94% success rate, 2.3s average response time\n\nI noticed some patterns that might be worth investigating further. Shall I elaborate?",
  ],
};

// Typing simulation speeds (characters per second)
export const TYPING_SPEEDS = {
  slow: 30,
  normal: 60,
  fast: 100,
};
