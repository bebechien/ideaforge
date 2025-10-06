
export interface GameIdea {
  id: string;
  title: string;
  coreLoop: string;
  primaryGenre: string;
  uniqueMechanic: string;
  targetPlatform: string;
  hook: string;
  conceptArtUrl?: string;
  characters?: CharacterProfile[];
  deepDiveHistory?: ChatMessage[];
  scenarioHistory?: ChatMessage[];
}

export interface CharacterProfile {
  id: string;
  name: string;
  role: string;
  personality: string;
  brief_backstory: string;
  key_physical_traits: string;
  motivation: string;
  image_prompt_suggestion: string;
  characterArtUrl?: string;
}

export interface ChatMessage {
    role: 'user' | 'model';
    text: string;
}

export enum View {
  GENERATOR = 'GENERATOR',
  REPOSITORY = 'REPOSITORY',
  DEEP_DIVE = 'DEEP_DIVE',
}

export enum DeepDiveTab {
  OVERVIEW = 'OVERVIEW',
  CHARACTERS = 'CHARACTERS',
  DEEP_DIVE_CHAT = 'DEEP_DIVE_CHAT',
  SCENARIO_TESTER = 'SCENARIO_TESTER',
}
