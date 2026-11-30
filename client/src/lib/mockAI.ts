import { MOCK_MODELS, MOCK_RESPONSES, TYPING_SPEEDS } from "./config";

function selectRandomModel() {
  return MOCK_MODELS[Math.floor(Math.random() * MOCK_MODELS.length)];
}

function selectResponse(prompt: string): string {
  const lowerPrompt = prompt.toLowerCase();
  
  if (lowerPrompt.includes("code") || lowerPrompt.includes("function") || 
      lowerPrompt.includes("bug") || lowerPrompt.includes("error") ||
      lowerPrompt.includes("implement") || lowerPrompt.includes("fix")) {
    return MOCK_RESPONSES.coding[Math.floor(Math.random() * MOCK_RESPONSES.coding.length)];
  }
  
  if (lowerPrompt.includes("write") || lowerPrompt.includes("story") ||
      lowerPrompt.includes("creative") || lowerPrompt.includes("poem")) {
    return MOCK_RESPONSES.creative[Math.floor(Math.random() * MOCK_RESPONSES.creative.length)];
  }
  
  return MOCK_RESPONSES.general[Math.floor(Math.random() * MOCK_RESPONSES.general.length)];
}

function selectFileResponse(): string {
  return MOCK_RESPONSES.file[Math.floor(Math.random() * MOCK_RESPONSES.file.length)];
}

export interface StreamCallbacks {
  onRoutingBanner: (model: { name: string; icon: string; color: string }) => void;
  onToken: (token: string) => void;
  onComplete: (fullResponse: string) => void;
}

export async function streamMockResponse(
  prompt: string,
  callbacks: StreamCallbacks,
  isFileUpload = false
): Promise<void> {
  const model = selectRandomModel();
  const response = isFileUpload ? selectFileResponse() : selectResponse(prompt);
  
  // Initial delay before showing routing banner
  await new Promise(resolve => setTimeout(resolve, 300 + Math.random() * 400));
  
  callbacks.onRoutingBanner(model);
  
  // Simulate "thinking" delay
  await new Promise(resolve => setTimeout(resolve, 800 + Math.random() * 1200));
  
  // Stream the response character by character
  const speed = TYPING_SPEEDS.normal + (Math.random() - 0.5) * 40;
  const charDelay = 1000 / speed;
  
  let currentIndex = 0;
  const totalChars = response.length;
  
  return new Promise(resolve => {
    const streamChar = () => {
      if (currentIndex < totalChars) {
        // Sometimes emit multiple characters for more natural feel
        const charsToEmit = Math.random() > 0.7 ? 2 : 1;
        const chars = response.slice(currentIndex, currentIndex + charsToEmit);
        callbacks.onToken(chars);
        currentIndex += charsToEmit;
        
        // Variable delay for more natural typing
        const delay = charDelay * (0.5 + Math.random());
        setTimeout(streamChar, delay);
      } else {
        callbacks.onComplete(response);
        resolve();
      }
    };
    
    streamChar();
  });
}

export function generateMockImage(prompt: string): { url: string; caption: string } {
  // Use placeholder service for mock images
  const seed = Math.floor(Math.random() * 1000);
  const width = 512;
  const height = 512;
  
  return {
    url: `https://picsum.photos/seed/${seed}/${width}/${height}`,
    caption: prompt,
  };
}

// Stub functions for future real API integration
export async function sendToGroq(prompt: string): Promise<string> {
  // TODO: Implement real Groq API call
  throw new Error("Real API not implemented. Set USE_REAL_API to false.");
}

export async function sendToGemini(prompt: string): Promise<string> {
  // TODO: Implement real Gemini API call
  throw new Error("Real API not implemented. Set USE_REAL_API to false.");
}

export async function sendToRouter(prompt: string): Promise<string> {
  // TODO: Implement smart routing between models
  throw new Error("Real API not implemented. Set USE_REAL_API to false.");
}
