import { GoogleGenAI, Type } from "@google/genai";
import { GAME_IDEA_SCHEMA, CHARACTER_PROFILE_SCHEMA, CORE_UPDATE_SUGGESTION_SCHEMA } from '../constants';
import type { GameIdea, CharacterProfile, ChatMessage } from '../types';

const ai = new GoogleGenAI({ apiKey: process.env.API_KEY as string });

export const generateGameIdeas = async (genre: string, keywords: string, tone: string): Promise<Omit<GameIdea, 'id'>[]> => {
    const prompt = `Genre: ${genre}. Keywords: ${keywords}. Desired Tone/Style: ${tone}.`;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                systemInstruction: "You are a Creative Game Design Consultant specializing in innovative concept development. Your goal is to combine the provided genre and keywords into 3 distinct, compelling game concepts. Output ONLY a parsable JSON array of 3 objects, with each object adhering to the provided schema.",
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: GAME_IDEA_SCHEMA,
                },
            },
        });
        
        const jsonText = response.text.trim();
        const ideas = JSON.parse(jsonText);
        
        if (!Array.isArray(ideas) || ideas.length === 0) {
            throw new Error("AI did not return a valid array of ideas.");
        }
        return ideas;

    } catch (error) {
        console.error("Error generating game ideas:", error);
        throw new Error("Failed to generate game ideas. The AI may be busy or the request was malformed.");
    }
};

export const generateImage = async (prompt: string): Promise<string> => {
    try {
        const response = await ai.models.generateImages({
            model: 'imagen-4.0-generate-001',
            prompt: `award-winning concept art, ${prompt}`,
            config: {
                numberOfImages: 1,
                outputMimeType: 'image/jpeg',
                aspectRatio: '16:9',
            },
        });

        if (response.generatedImages && response.generatedImages.length > 0) {
            const base64ImageBytes: string = response.generatedImages[0].image.imageBytes;
            return `data:image/jpeg;base64,${base64ImageBytes}`;
        } else {
            throw new Error("No image was generated.");
        }
    } catch (error) {
        console.error("Error generating image:", error);
        throw new Error("Failed to generate image. Please try again.");
    }
};


export const generateCharacterProfile = async (gameIdea: GameIdea, role: string): Promise<Omit<CharacterProfile, 'id'>> => {
    const prompt = `Based on the game idea '${gameIdea.title}' where the core loop is '${gameIdea.coreLoop}', generate a detailed profile for a ${role} character.`;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                systemInstruction: "You are a master storyteller and character designer. Generate a single, detailed character profile based on the provided game concept. Output ONLY a single parsable JSON object adhering to the provided schema.",
                responseMimeType: "application/json",
                responseSchema: CHARACTER_PROFILE_SCHEMA,
            },
        });
        
        const jsonText = response.text.trim();
        const profile = JSON.parse(jsonText);
        return profile;

    } catch (error) {
        console.error("Error generating character profile:", error);
        throw new Error("Failed to generate character profile.");
    }
};

export const refineCharacters = async (gameIdea: GameIdea, characters: CharacterProfile[]): Promise<Omit<CharacterProfile, 'id' | 'characterArtUrl'>[]> => {
    const prompt = `The core concept for the game '${gameIdea.title}' has been updated.
    New Core Loop: '${gameIdea.coreLoop}'.
    New Hook: '${gameIdea.hook}'.
    New Unique Mechanic: '${gameIdea.uniqueMechanic}'.

    Please revise the following character profiles to align with this new direction. Retain their original names and roles if possible, but update their backstories, motivations, and physical traits to fit the new game concept. Also, generate a new 'image_prompt_suggestion' for each revised character.

    Existing Characters:
    ${JSON.stringify(characters.map(({ name, role }) => ({ name, role })), null, 2)}

    Output ONLY a parsable JSON array of revised character objects, adhering to the standard character profile schema. Do not include id or characterArtUrl.`;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                systemInstruction: "You are a Creative Director, skilled at adapting existing creative assets to a new vision. Revise the provided characters to fit the updated game concept.",
                responseMimeType: "application/json",
                responseSchema: {
                    type: Type.ARRAY,
                    items: CHARACTER_PROFILE_SCHEMA,
                },
            },
        });
        
        const jsonText = response.text.trim();
        const revisedProfiles = JSON.parse(jsonText);
        
        if (!Array.isArray(revisedProfiles)) {
            throw new Error("AI did not return a valid array of character profiles.");
        }
        return revisedProfiles;

    } catch (error) {
        console.error("Error refining characters:", error);
        throw new Error("Failed to refine characters.");
    }
};


export const suggestCoreUpdate = async (gameIdea: GameIdea, context: string): Promise<{ title: string; hook: string; }> => {
    const prompt = `Given the original game concept:
    Title: ${gameIdea.title}
    Hook: ${gameIdea.hook}

    And the following new creative developments (from a brainstorming session or new character):
    Context: "${context}"

    Suggest a revised 'title' and 'hook' that better reflect these new developments. The new title and hook should be compelling and concise.`;

    try {
        const response = await ai.models.generateContent({
            model: 'gemini-2.5-flash',
            contents: prompt,
            config: {
                systemInstruction: "You are a sharp-witted Game Producer with a knack for marketing. Your task is to analyze new creative ideas and distill them into a powerful, marketable title and hook.",
                responseMimeType: "application/json",
                responseSchema: CORE_UPDATE_SUGGESTION_SCHEMA,
            },
        });
        
        const jsonText = response.text.trim();
        const suggestion = JSON.parse(jsonText);
        return suggestion;
    } catch (error) {
        console.error("Error suggesting core update:", error);
        throw new Error("Failed to suggest core update.");
    }
};

const buildChatHistory = (history: ChatMessage[]) => {
    return history.map(msg => ({
        role: msg.role,
        parts: [{ text: msg.text }]
    }));
};

export const continueChat = async (prompt: string, history: ChatMessage[], systemInstruction?: string): Promise<string> => {
    try {
        const chat = ai.chats.create({
            model: 'gemini-2.5-flash',
            config: {
                systemInstruction: systemInstruction,
            },
            history: buildChatHistory(history),
        });

        const response = await chat.sendMessage({ message: prompt });
        return response.text;
    } catch (error) {
        console.error("Error in chat:", error);
        throw new Error("Failed to get a response from the AI.");
    }
};
