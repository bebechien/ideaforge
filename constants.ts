import { Type } from "@google/genai";

export const GENRES = [
  "Sci-Fi", "Fantasy", "Cyberpunk", "Steampunk", "Horror", "Mystery", 
  "Adventure", "RPG", "Strategy", "Simulation", "Farming", "Cozy"
];

export const TONES = [
  "Serious", "Comedic", "Gritty", "Whimsical", "Epic", "Surreal", "Noir"
];

export const SCENARIO_PERSONAS = [
    "The Game's Antagonist", "A Skeptical Player", "An Excited Fan", "A Marketing Expert", "A Game Journalist"
];

export const GAME_IDEA_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING, description: "A catchy and evocative title for the game." },
        coreLoop: { type: Type.STRING, description: "A one-sentence summary of the main gameplay loop." },
        primaryGenre: { type: Type.STRING, description: "The main genre of the game." },
        uniqueMechanic: { type: Type.STRING, description: "A detailed description of a unique gameplay mechanic that sets this game apart." },
        targetPlatform: { type: Type.STRING, description: "The ideal platform for this game (e.g., PC, Console, Mobile)." },
        hook: { type: Type.STRING, description: "A 1-2 sentence pitch that grabs attention." },
    },
    required: ["title", "coreLoop", "primaryGenre", "uniqueMechanic", "targetPlatform", "hook"],
};

export const CHARACTER_PROFILE_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        name: { type: Type.STRING, description: "The character's full name." },
        role: { type: Type.STRING, description: "The character's role in the game (e.g., Protagonist, Antagonist, Mentor, Sidekick)." },
        personality: { type: Type.STRING, description: "A summary of the character's key personality traits." },
        brief_backstory: { type: Type.STRING, description: "A concise backstory explaining their origins and motivations." },
        key_physical_traits: { type: Type.STRING, description: "Distinctive physical features that would be important for concept art." },
        motivation: { type: Type.STRING, description: "What drives this character to act within the game's story." },
        image_prompt_suggestion: { type: Type.STRING, description: "A detailed, descriptive prompt for an AI image generator to create this character's portrait. Should include style suggestions like 'digital painting, concept art, character sheet'." },
    },
    required: ["name", "role", "personality", "brief_backstory", "key_physical_traits", "motivation", "image_prompt_suggestion"],
};

export const CORE_UPDATE_SUGGESTION_SCHEMA = {
    type: Type.OBJECT,
    properties: {
        title: { type: Type.STRING, description: "A new, catchy, and evocative title for the game based on the provided context." },
        hook: { type: Type.STRING, description: "A new 1-2 sentence pitch that grabs attention, revised based on the provided context." },
    },
    required: ["title", "hook"],
};
