export {};

export interface PuterModel {
  id: string;
  provider?: string;
  name?: string;
  aliases?: string[];
  context?: number;
  max_tokens?: number;
}

export interface PuterUser {
  username: string;
  uuid?: string;
  email?: string;
}

declare global {
  var puter: {
    auth: {
      isSignedIn(): boolean;
      signIn(): Promise<void>;
      signOut(): void;
      getUser(): Promise<PuterUser>;
    };
    ai: {
      txt2img(prompt: string, options?: { model?: string }): Promise<HTMLImageElement>;
      chat(prompt: string, options?: { model?: string }): Promise<string>;
      listModels(provider?: string): Promise<PuterModel[]>;
    };
  };
}