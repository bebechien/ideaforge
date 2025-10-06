import React, { useState, useCallback, useEffect, useRef } from 'react';
import { generateGameIdeas, generateImage, generateCharacterProfile, continueChat, refineCharacters, suggestCoreUpdate } from './services/geminiService';
import type { GameIdea, CharacterProfile, ChatMessage } from './types';
import { View, DeepDiveTab } from './types';
import { GENRES, TONES, SCENARIO_PERSONAS } from './constants';
import { WandSparklesIcon, BookOpenIcon, BrainCircuitIcon, PencilIcon, HelpCircleIcon, UploadIcon, DownloadIcon, TrashIcon, LightbulbIcon } from './components/icons';
import Spinner from './components/Spinner';
import Modal from './components/Modal';

type CoreUpdateSuggestion = {
    title: string;
    hook: string;
};

const DEEP_DIVE_HELP_CONTENT = {
    title: "How to use Deep Dive Chat",
    content: (
        <div className="space-y-4 text-gray-300">
            <p>This is your direct line to a creative game design assistant. Treat it like a collaborator to expand on your core idea.</p>
            <p className="font-semibold text-gray-100">You can ask it to:</p>
            <ul className="list-disc list-inside space-y-2 pl-2">
                <li>Flesh out the world's lore or a character's backstory.</li>
                <li>Brainstorm names for locations, items, or abilities.</li>
                <li>Suggest side-quests related to your unique mechanic.</li>
                <li>Identify potential design challenges or player frustrations.</li>
                <li>Write sample dialogue between characters.</li>
            </ul>
            <p className="font-semibold text-gray-100">Example Prompts:</p>
            <ul className="list-disc list-inside space-y-2 pl-2 text-sm italic">
                <li>"Give me three potential plot twists for my story."</li>
                <li>"Describe the main antagonist's lair in detail."</li>
                <li>"What are some ways players could exploit the core mechanic?"</li>
            </ul>
        </div>
    )
};

const SCENARIO_TESTER_HELP_CONTENT = {
    title: "How to use Scenario Tester",
    content: (
        <div className="space-y-4 text-gray-300">
            <p>This tool lets you test your game concept against different perspectives by role-playing with an AI persona.</p>
            <p className="font-semibold text-gray-100">How it works:</p>
            <ul className="list-disc list-inside space-y-2 pl-2">
                <li><strong className="text-gray-200">Select a Persona:</strong> Choose a persona from the dropdown. Each one has a different bias (e.g., a skeptical player, an excited fan, a marketing expert).</li>
                <li><strong className="text-gray-200">Pitch Your Game:</strong> Start the conversation by pitching your game idea.</li>
                <li><strong className="text-gray-200">See Their Reaction:</strong> The AI will respond in character, giving you feedback from that specific point of view. Use this to find weaknesses, refine your hook, and understand your target audience.</li>
            </ul>
            <p className="font-semibold text-gray-100">Example Opening:</p>
            <p className="text-sm italic pl-2">"Here's my idea: It's a cozy farming sim set in a cyberpunk city where you grow bio-luminescent crops to sell on the black market. What do you think?"</p>
        </div>
    )
};


// Main Application Component
const App: React.FC = () => {
    const [view, setView] = useState<View>(View.GENERATOR);
    const [isLoading, setIsLoading] = useState(false);
    const [loadingText, setLoadingText] = useState("Generating...");
    const [error, setError] = useState<string | null>(null);

    // Generator State
    const [genre, setGenre] = useState(GENRES[0]);
    const [keywords, setKeywords] = useState("Cyberpunk, Farming, Cozy");
    const [tone, setTone] = useState(TONES[0]);
    const [generatedIdeas, setGeneratedIdeas] = useState<Omit<GameIdea, 'id'>[]>([]);

    // Repository & Deep Dive State
    const [savedIdeas, setSavedIdeas] = useState<GameIdea[]>([]);
    const [selectedIdea, setSelectedIdea] = useState<GameIdea | null>(null);
    const [deepDiveTab, setDeepDiveTab] = useState<DeepDiveTab>(DeepDiveTab.OVERVIEW);
    
    // Modal State
    const [isCharacterModalOpen, setIsCharacterModalOpen] = useState(false);
    const [selectedCharacter, setSelectedCharacter] = useState<CharacterProfile | null>(null);
    const [isHelpModalOpen, setIsHelpModalOpen] = useState(false);
    const [helpModalContent, setHelpModalContent] = useState<{ title: string; content: React.ReactNode } | null>(null);

    // Chat State
    const [chatInput, setChatInput] = useState("");
    const [isChatLoading, setIsChatLoading] = useState(false);
    const [scenarioPersona, setScenarioPersona] = useState(SCENARIO_PERSONAS[0]);

    // Bidirectional Refinement State
    const [isAwaitingRefinement, setIsAwaitingRefinement] = useState(false);
    const [isSuggestionModalOpen, setIsSuggestionModalOpen] = useState(false);
    const [coreUpdateSuggestion, setCoreUpdateSuggestion] = useState<CoreUpdateSuggestion | null>(null);


    const handleGenerateIdeas = useCallback(async () => {
        setIsLoading(true);
        setLoadingText("Forging new worlds...");
        setError(null);
        setGeneratedIdeas([]);
        try {
            const ideas = await generateGameIdeas(genre, keywords, tone);
            setGeneratedIdeas(ideas);
        } catch (e: any) {
            setError(e.message || "An unknown error occurred.");
        } finally {
            setIsLoading(false);
        }
    }, [genre, keywords, tone]);

    const handleSaveIdea = (ideaToSave: Omit<GameIdea, 'id'>) => {
        const newIdea: GameIdea = {
            ...ideaToSave,
            id: `idea-${Date.now()}`,
            characters: [],
            deepDiveHistory: [],
            scenarioHistory: []
        };
        setSavedIdeas(prev => [...prev, newIdea]);
        setSelectedIdea(newIdea);
        setView(View.DEEP_DIVE);
        setDeepDiveTab(DeepDiveTab.OVERVIEW);
    };
    
    const handleSelectIdea = (idea: GameIdea) => {
        setSelectedIdea(idea);
        setView(View.DEEP_DIVE);
        setDeepDiveTab(DeepDiveTab.OVERVIEW);
        setIsAwaitingRefinement(false);
    };

    const handleUpdateIdea = useCallback((ideaId: string, newDetails: Partial<GameIdea>) => {
        const updateFn = (i: GameIdea) => i.id === ideaId ? { ...i, ...newDetails } : i;
        setSavedIdeas(prev => prev.map(updateFn));
        setSelectedIdea(prev => (prev && prev.id === ideaId ? { ...prev, ...newDetails } : prev));
    }, []);

    const handleSaveChanges = useCallback((ideaId: string, newDetails: Partial<GameIdea>) => {
        const originalIdea = savedIdeas.find(i => i.id === ideaId);
        if (!originalIdea) return;
        
        const coreElementsChanged = newDetails.title !== originalIdea.title ||
                                  newDetails.hook !== originalIdea.hook ||
                                  newDetails.coreLoop !== originalIdea.coreLoop ||
                                  newDetails.uniqueMechanic !== originalIdea.uniqueMechanic;
        
        handleUpdateIdea(ideaId, newDetails);
        
        if (coreElementsChanged) {
            setIsAwaitingRefinement(true);
        }
    }, [handleUpdateIdea, savedIdeas]);

    const handleRefineDependents = useCallback(async () => {
        if (!selectedIdea) return;
        
        const hasCharacters = selectedIdea.characters && selectedIdea.characters.length > 0;
        
        if (!hasCharacters) {
            alert("No characters to refine. Chat histories will be cleared.");
            handleUpdateIdea(selectedIdea.id, { deepDiveHistory: [], scenarioHistory: [] });
            setIsAwaitingRefinement(false);
            return;
        }
        
        if (!window.confirm("This will revise all existing characters, regenerate their art, and clear chat histories to match the new concept. This may take a moment. Proceed?")) {
            return;
        }

        setIsLoading(true);
        setLoadingText("Revising characters...");
        setError(null);
        setIsAwaitingRefinement(false);

        try {
            const revisedProfilesData = await refineCharacters(selectedIdea, selectedIdea.characters);
            
            const updatedCharacters: CharacterProfile[] = [];
            
            for (const revisedData of revisedProfilesData) {
                setLoadingText(`Visualizing ${revisedData.name}...`);
                const originalChar = selectedIdea.characters.find(c => c.name === revisedData.name);
                const characterArtUrl = await generateImage(revisedData.image_prompt_suggestion);

                if (originalChar) {
                    updatedCharacters.push({
                        ...originalChar,
                        ...revisedData,
                        characterArtUrl,
                    });
                }
            }
            
            const finalCharacters = selectedIdea.characters
                .map(ogChar => updatedCharacters.find(updChar => updChar.id === ogChar.id) || ogChar)
                .filter(char => updatedCharacters.some(updChar => updChar.id === char.id));

            handleUpdateIdea(selectedIdea.id, {
                characters: finalCharacters.length > 0 ? finalCharacters : selectedIdea.characters,
                deepDiveHistory: [],
                scenarioHistory: []
            });

        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
        }
    }, [selectedIdea, handleUpdateIdea]);

    const handleSuggestCoreUpdate = useCallback(async (contextSource: 'characters' | 'deepDive' | 'scenario') => {
        if (!selectedIdea) return;

        let context = "";
        if (contextSource === 'characters' && selectedIdea.characters && selectedIdea.characters.length > 0) {
            context = "Based on the following characters: " + selectedIdea.characters.map(c => `${c.name} (${c.role}): ${c.personality}`).join('. ');
        } else if (contextSource === 'deepDive' && selectedIdea.deepDiveHistory && selectedIdea.deepDiveHistory.length > 0) {
            context = "Based on this conversation: " + selectedIdea.deepDiveHistory.slice(-4).map(m => `${m.role}: ${m.text}`).join('\n');
        } else if (contextSource === 'scenario' && selectedIdea.scenarioHistory && selectedIdea.scenarioHistory.length > 0) {
            context = "Based on this scenario test: " + selectedIdea.scenarioHistory.slice(-4).map(m => `${m.role}: ${m.text}`).join('\n');
        }

        if (!context.trim()) {
            alert("Not enough context to generate suggestions.");
            return;
        }

        setIsLoading(true);
        setLoadingText("Analyzing for new ideas...");
        setError(null);
        try {
            const suggestion = await suggestCoreUpdate(selectedIdea, context);
            setCoreUpdateSuggestion(suggestion);
            setIsSuggestionModalOpen(true);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
        }
    }, [selectedIdea]);

    const handleUpdateCharacter = useCallback((characterId: string, newDetails: Partial<CharacterProfile>) => {
        if (!selectedIdea) return;
        
        const updatedCharacters = selectedIdea.characters?.map(c => 
            c.id === characterId ? { ...c, ...newDetails } : c
        );

        const updateIdeaFn = (i: GameIdea) => i.id === selectedIdea.id ? { ...i, characters: updatedCharacters } : i;

        setSavedIdeas(prev => prev.map(updateIdeaFn));
        setSelectedIdea(prev => prev ? { ...prev, characters: updatedCharacters } : null);
        setSelectedCharacter(prev => prev && prev.id === characterId ? { ...prev, ...newDetails } : prev);

    }, [selectedIdea]);

    const handleGenerateArt = useCallback(async (ideaId: string, promptOverride?: string) => {
        const idea = savedIdeas.find(i => i.id === ideaId);
        if (!idea) return;

        setIsLoading(true);
        setLoadingText("Visualizing concept...");
        setError(null);
        try {
            const prompt = promptOverride || `${idea.title}, ${idea.hook}. Style: cinematic, atmospheric, digital painting.`;
            const imageUrl = await generateImage(prompt);
            
            const updateIdea = (i: GameIdea) => i.id === ideaId ? { ...i, conceptArtUrl: imageUrl } : i;
            setSavedIdeas(savedIdeas.map(updateIdea));
            if (selectedIdea?.id === ideaId) {
                setSelectedIdea(prev => prev ? { ...prev, conceptArtUrl: imageUrl } : null);
            }
        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
        }
    }, [savedIdeas, selectedIdea]);

    const handleGenerateCharacter = useCallback(async (ideaId: string, role: string) => {
        const idea = savedIdeas.find(i => i.id === ideaId);
        if (!idea) return;

        setIsLoading(true);
        setLoadingText("Creating character profile...");
        setError(null);
        try {
            const profileData = await generateCharacterProfile(idea, role);
            
            setLoadingText("Visualizing character...");
            const characterArtUrl = await generateImage(profileData.image_prompt_suggestion);

            const newCharacter: CharacterProfile = {
                ...profileData,
                id: `char-${Date.now()}`,
                characterArtUrl,
            };
            
            const updateIdea = (i: GameIdea) => i.id === ideaId ? { ...i, characters: [...(i.characters || []), newCharacter] } : i;
            setSavedIdeas(savedIdeas.map(updateIdea));
            if (selectedIdea?.id === ideaId) {
                setSelectedIdea(prev => prev ? { ...prev, characters: [...(prev.characters || []), newCharacter] } : null);
            }

        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsLoading(false);
        }
    }, [savedIdeas, selectedIdea]);
    
    const handleRegenerateCharacterArt = useCallback(async (characterId: string) => {
        if (!selectedIdea) return;
        const character = selectedIdea.characters?.find(c => c.id === characterId);
        if (!character) return;

        setIsLoading(true);
        setLoadingText("Re-imagining character...");
        setError(null);
        try {
            const imageUrl = await generateImage(character.image_prompt_suggestion);
            
            const updateCharacter = (c: CharacterProfile) => c.id === characterId ? { ...c, characterArtUrl: imageUrl } : c;
            
            const updatedCharacters = selectedIdea.characters?.map(updateCharacter);

            const updateIdea = (i: GameIdea) => i.id === selectedIdea.id ? { ...i, characters: updatedCharacters } : i;
            
            setSavedIdeas(savedIdeas.map(updateIdea));
            setSelectedIdea(prev => prev ? { ...prev, characters: updatedCharacters } : null);
            setSelectedCharacter(prev => prev?.id === characterId ? {...prev, characterArtUrl: imageUrl} : prev);

        } catch(e:any) {
             setError(e.message);
        } finally {
            setIsLoading(false);
        }
    }, [selectedIdea, savedIdeas]);

    const handleDeleteCharacter = useCallback((characterId: string) => {
        if (!selectedIdea) return;
        if (!window.confirm("Are you sure you want to delete this character? This action cannot be undone.")) {
            return;
        }

        const updatedCharacters = selectedIdea.characters?.filter(c => c.id !== characterId);
        const updateIdeaFn = (i: GameIdea) => i.id === selectedIdea.id ? { ...i, characters: updatedCharacters } : i;

        setSavedIdeas(prev => prev.map(updateIdeaFn));
        setSelectedIdea(prev => prev ? { ...prev, characters: updatedCharacters } : null);

        if (selectedCharacter?.id === characterId) {
            setIsCharacterModalOpen(false);
            setSelectedCharacter(null);
        }
    }, [selectedIdea, savedIdeas, selectedCharacter]);

    const handleChatSubmit = useCallback(async (type: 'deepDive' | 'scenario') => {
        if (!chatInput.trim() || !selectedIdea) return;

        const historyKey = type === 'deepDive' ? 'deepDiveHistory' : 'scenarioHistory';
        const currentHistory = selectedIdea[historyKey] || [];
        
        const newUserMessage: ChatMessage = { role: 'user', text: chatInput };
        const updatedHistory = [...currentHistory, newUserMessage];

        const updateIdeaState = (updatedHistory: ChatMessage[], modelResponse?: string) => {
             const finalHistory = modelResponse ? [...updatedHistory, { role: 'model', text: modelResponse } as ChatMessage] : updatedHistory;
             const updateFn = (i: GameIdea) => i.id === selectedIdea.id ? { ...i, [historyKey]: finalHistory } : i;
             setSavedIdeas(prev => prev.map(updateFn));
             setSelectedIdea(prev => prev ? { ...prev, [historyKey]: finalHistory } : null);
        }
        
        updateIdeaState(updatedHistory);
        setChatInput("");
        setIsChatLoading(true);

        try {
            const systemInstruction = type === 'scenario' ? `You are acting as: ${scenarioPersona}. Stay in character.` : "You are a helpful game design assistant.";
            const responseText = await continueChat(chatInput, currentHistory, systemInstruction);
            updateIdeaState(updatedHistory, responseText);
        } catch (e: any) {
            setError(e.message);
        } finally {
            setIsChatLoading(false);
        }
    }, [chatInput, selectedIdea, scenarioPersona, savedIdeas]);

    const handleOpenHelp = (type: 'deepDive' | 'scenario') => {
        if (type === 'deepDive') {
            setHelpModalContent(DEEP_DIVE_HELP_CONTENT);
        } else {
            setHelpModalContent(SCENARIO_TESTER_HELP_CONTENT);
        }
        setIsHelpModalOpen(true);
    };

    const handleExportIdeas = useCallback(() => {
        if (savedIdeas.length === 0) {
            alert("There are no ideas to export.");
            return;
        }
        const jsonString = `data:text/json;charset=utf-8,${encodeURIComponent(
          JSON.stringify(savedIdeas, null, 2)
        )}`;
        const link = document.createElement("a");
        link.href = jsonString;
        link.download = "ideaforge_export.json";
        link.click();
    }, [savedIdeas]);

    const handleImportIdeas = (event: React.ChangeEvent<HTMLInputElement>) => {
        const file = event.target.files?.[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            try {
                const content = e.target?.result as string;
                const imported: GameIdea[] = JSON.parse(content);
                if (!Array.isArray(imported)) throw new Error("File is not a valid JSON array.");
                
                const existingIds = new Set(savedIdeas.map(idea => idea.id));
                const newIdeas = imported.filter(idea => idea.id && !existingIds.has(idea.id));

                if (newIdeas.length > 0) {
                    setSavedIdeas(prev => [...prev, ...newIdeas]);
                    alert(`Imported ${newIdeas.length} new ideas.`);
                } else {
                    alert("No new ideas found to import. Ideas may already exist in your repository.");
                }
            } catch (error: any) {
                setError(`Import failed: ${error.message}`);
            }
        };
        reader.readAsText(file);
        event.target.value = ''; // Reset file input
    };

    const renderView = () => {
        switch (view) {
            case View.REPOSITORY:
                return <RepositoryView ideas={savedIdeas} onSelectIdea={handleSelectIdea} setView={setView} onImport={handleImportIdeas} onExport={handleExportIdeas} />;
            case View.DEEP_DIVE:
                return selectedIdea ? (
                    <DeepDiveView 
                        idea={selectedIdea} 
                        setView={setView} 
                        tab={deepDiveTab} 
                        setTab={setDeepDiveTab}
                        onGenerateArt={handleGenerateArt}
                        onSaveChanges={handleSaveChanges}
                        isAwaitingRefinement={isAwaitingRefinement}
                        onRefineDependents={handleRefineDependents}
                        onDismissRefinement={() => setIsAwaitingRefinement(false)}
                        onGenerateCharacter={handleGenerateCharacter}
                        onDeleteCharacter={handleDeleteCharacter}
                        onViewCharacter={(char) => { setSelectedCharacter(char); setIsCharacterModalOpen(true); }}
                        chatInput={chatInput}
                        setChatInput={setChatInput}
                        isChatLoading={isChatLoading}
                        onChatSubmit={handleChatSubmit}
                        scenarioPersona={scenarioPersona}
                        setScenarioPersona={setScenarioPersona}
                        onOpenHelp={handleOpenHelp}
                        onSuggestCoreUpdate={handleSuggestCoreUpdate}
                        isLoading={isLoading}
                        loadingText={loadingText}
                    />
                ) : null;
            case View.GENERATOR:
            default:
                return (
                    <GeneratorView
                        genre={genre} setGenre={setGenre}
                        keywords={keywords} setKeywords={setKeywords}
                        tone={tone} setTone={setTone}
                        onGenerate={handleGenerateIdeas}
                        isLoading={isLoading}
                        loadingText={loadingText}
                        results={generatedIdeas}
                        onSave={handleSaveIdea}
                    />
                );
        }
    };

    return (
        <div className="min-h-screen bg-dark-bg text-gray-200 flex flex-col">
            <header className="p-4 border-b border-dark-border flex justify-between items-center">
                <div className="flex items-center gap-3">
                    <BrainCircuitIcon className="w-8 h-8 text-brand-cyan" />
                    <h1 className="text-2xl font-bold font-display tracking-wider">IdeaForge</h1>
                </div>
                <nav className="flex items-center gap-4">
                     <NavButton icon={<WandSparklesIcon />} text="Generator" onClick={() => setView(View.GENERATOR)} active={view === View.GENERATOR} />
                     <NavButton icon={<BookOpenIcon />} text="Repository" onClick={() => setView(View.REPOSITORY)} active={view === View.REPOSITORY} />
                </nav>
            </header>
            <main className="flex-grow p-4 md:p-8">
                {error && <div className="bg-red-900 border border-red-500 text-red-200 p-4 rounded-md mb-4 animate-fade-in">{error}</div>}
                {renderView()}
            </main>
            {isCharacterModalOpen && selectedCharacter && selectedIdea && (
                <CharacterDetailModal
                    character={selectedCharacter}
                    gameTitle={selectedIdea.title}
                    isOpen={isCharacterModalOpen}
                    onClose={() => setIsCharacterModalOpen(false)}
                    onRegenerateArt={() => handleRegenerateCharacterArt(selectedCharacter.id)}
                    onUpdateCharacter={handleUpdateCharacter}
                    onDeleteCharacter={handleDeleteCharacter}
                    isArtLoading={isLoading && loadingText.includes('character')}
                />
            )}
            {isHelpModalOpen && helpModalContent && (
                 <Modal isOpen={isHelpModalOpen} onClose={() => setIsHelpModalOpen(false)} title={helpModalContent.title}>
                    {helpModalContent.content}
                </Modal>
            )}
            {isSuggestionModalOpen && coreUpdateSuggestion && selectedIdea && (
                <CoreUpdateSuggestionModal
                    isOpen={isSuggestionModalOpen}
                    onClose={() => setIsSuggestionModalOpen(false)}
                    currentIdea={selectedIdea}
                    suggestion={coreUpdateSuggestion}
                    onApply={(newTitle, newHook) => {
                        handleSaveChanges(selectedIdea.id, { title: newTitle, hook: newHook });
                        setIsSuggestionModalOpen(false);
                    }}
                />
            )}
        </div>
    );
};

// Sub-components defined in the same file to adhere to structure guidelines
const NavButton: React.FC<{ icon: React.ReactNode; text: string; onClick: () => void; active: boolean; }> = ({ icon, text, onClick, active }) => (
    <button onClick={onClick} className={`flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200 ${active ? 'bg-brand-cyan text-gray-900 shadow-lg' : 'bg-dark-card hover:bg-dark-border'}`}>
        {icon}
        <span className="font-semibold hidden md:inline">{text}</span>
    </button>
);

const GeneratorView: React.FC<{
    genre: string; setGenre: (g: string) => void;
    keywords: string; setKeywords: (k: string) => void;
    tone: string; setTone: (t: string) => void;
    onGenerate: () => void;
    isLoading: boolean; loadingText: string;
    results: Omit<GameIdea, 'id'>[]; onSave: (idea: Omit<GameIdea, 'id'>) => void;
}> = ({ genre, setGenre, keywords, setKeywords, tone, setTone, onGenerate, isLoading, loadingText, results, onSave }) => (
    <div className="grid grid-cols-1 lg:grid-cols-3 gap-8 animate-fade-in">
        <div className="lg:col-span-1 bg-dark-card p-6 rounded-lg border border-dark-border flex flex-col gap-6">
            <h2 className="text-2xl font-bold font-display text-brand-cyan">Concept Engine</h2>
            <div>
                <label className="block mb-2 font-semibold text-gray-400">Genre</label>
                <select value={genre} onChange={e => setGenre(e.target.value)} className="w-full p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none">
                    {GENRES.map(g => <option key={g} value={g}>{g}</option>)}
                </select>
            </div>
            <div>
                <label className="block mb-2 font-semibold text-gray-400">Keywords (2-3)</label>
                <input type="text" value={keywords} onChange={e => setKeywords(e.target.value)} className="w-full p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none" />
            </div>
             <div>
                <label className="block mb-2 font-semibold text-gray-400">Tone / Style</label>
                <select value={tone} onChange={e => setTone(e.target.value)} className="w-full p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none">
                    {TONES.map(t => <option key={t} value={t}>{t}</option>)}
                </select>
            </div>
            <button onClick={onGenerate} disabled={isLoading} className="w-full bg-brand-cyan text-gray-900 font-bold py-3 px-4 rounded-md hover:bg-opacity-80 transition-all duration-200 disabled:bg-gray-500 flex items-center justify-center gap-2">
                <WandSparklesIcon /> {isLoading ? 'Generating...' : 'Brainstorm Ideas'}
            </button>
        </div>
        <div className="lg:col-span-2">
            {isLoading ? <div className="flex justify-center items-center h-full"><Spinner text={loadingText} /></div> :
            <div className="grid grid-cols-1 gap-6">
                {results.map((idea, index) => (
                    <div key={index} className="bg-dark-card p-6 rounded-lg border border-dark-border animate-slide-in-up" style={{ animationDelay: `${index * 100}ms` }}>
                        <h3 className="text-xl font-bold font-display text-brand-cyan mb-2">{idea.title}</h3>
                        <p className="text-gray-400 mb-4"><strong className="text-gray-200">Hook:</strong> {idea.hook}</p>
                        <p className="mb-1"><strong className="text-gray-300">Core Loop:</strong> {idea.coreLoop}</p>
                        <p className="mb-1"><strong className="text-gray-300">Unique Mechanic:</strong> {idea.uniqueMechanic}</p>
                        <p className="text-sm text-gray-500">Genre: {idea.primaryGenre} | Platform: {idea.targetPlatform}</p>
                        <div className="mt-4">
                            <button onClick={() => onSave(idea)} className="bg-purple-600 hover:bg-purple-500 text-white font-bold py-2 px-4 rounded-md transition-colors">
                                Save & Refine
                            </button>
                        </div>
                    </div>
                ))}
            </div>
            }
        </div>
    </div>
);

const RepositoryView: React.FC<{
    ideas: GameIdea[];
    onSelectIdea: (idea: GameIdea) => void;
    setView: (view: View) => void;
    onImport: (event: React.ChangeEvent<HTMLInputElement>) => void;
    onExport: () => void;
}> = ({ ideas, onSelectIdea, setView, onImport, onExport }) => {
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleImportClick = () => {
        fileInputRef.current?.click();
    };

    return (
        <div className="animate-fade-in">
             <input
                type="file"
                ref={fileInputRef}
                onChange={onImport}
                accept=".json"
                className="hidden"
            />
            <div className="flex justify-between items-center mb-6">
                <h2 className="text-3xl font-bold font-display text-brand-cyan">Idea Repository</h2>
                <div className="flex gap-4">
                    <button onClick={handleImportClick} className="flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200 bg-dark-card hover:bg-dark-border">
                        <UploadIcon className="w-5 h-5" />
                        <span className="font-semibold hidden md:inline">Import</span>
                    </button>
                    <button onClick={onExport} className="flex items-center gap-2 px-4 py-2 rounded-md transition-all duration-200 bg-dark-card hover:bg-dark-border">
                        <DownloadIcon className="w-5 h-5" />
                        <span className="font-semibold hidden md:inline">Export All</span>
                    </button>
                </div>
            </div>

            {ideas.length === 0 ? (
                <div className="text-center py-20">
                    <h2 className="text-3xl font-bold font-display text-gray-500">Your Repository is Empty</h2>
                    <p className="text-gray-600 mt-4">Import an existing file or go to the Generator to forge your first game idea!</p>
                    <button onClick={() => setView(View.GENERATOR)} className="mt-6 bg-brand-cyan text-gray-900 font-bold py-3 px-6 rounded-md hover:bg-opacity-80 transition-colors">
                        Start Generating
                    </button>
                </div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                    {ideas.map(idea => (
                        <div key={idea.id} onClick={() => onSelectIdea(idea)} className="bg-dark-card rounded-lg border border-dark-border overflow-hidden cursor-pointer transition-all duration-300 hover:border-brand-cyan hover:shadow-2xl hover:scale-105">
                            <div className="h-40 bg-gray-900 flex items-center justify-center">
                                {idea.conceptArtUrl ? <img src={idea.conceptArtUrl} alt={idea.title} className="w-full h-full object-cover" /> : <WandSparklesIcon className="w-16 h-16 text-gray-700"/>}
                            </div>
                            <div className="p-4">
                                <h3 className="text-lg font-bold font-display">{idea.title}</h3>
                                <p className="text-sm text-gray-400 mt-1 line-clamp-2">{idea.hook}</p>
                                <div className="text-xs mt-2 text-gray-500 flex justify-between">
                                   <span>{idea.primaryGenre}</span>
                                   <span>{idea.characters?.length || 0} Characters</span>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
};

const DeepDiveView: React.FC<{
    idea: GameIdea; setView: (view: View) => void;
    tab: DeepDiveTab; setTab: (tab: DeepDiveTab) => void;
    onGenerateArt: (id: string) => void;
    onSaveChanges: (id: string, details: Partial<GameIdea>) => void;
    isAwaitingRefinement: boolean;
    onRefineDependents: () => void;
    onDismissRefinement: () => void;
    onGenerateCharacter: (id: string, role: string) => void;
    onDeleteCharacter: (id: string) => void;
    onViewCharacter: (char: CharacterProfile) => void;
    chatInput: string; setChatInput: (s: string) => void; isChatLoading: boolean; onChatSubmit: (type: 'deepDive' | 'scenario') => void;
    scenarioPersona: string; setScenarioPersona: (p: string) => void;
    onOpenHelp: (type: 'deepDive' | 'scenario') => void;
    onSuggestCoreUpdate: (contextSource: 'characters' | 'deepDive' | 'scenario') => void;
    isLoading: boolean; loadingText: string;
}> = ({ idea, setView, tab, setTab, onGenerateArt, onSaveChanges, isAwaitingRefinement, onRefineDependents, onDismissRefinement, onGenerateCharacter, onDeleteCharacter, onViewCharacter, chatInput, setChatInput, isChatLoading, onChatSubmit, scenarioPersona, setScenarioPersona, onOpenHelp, onSuggestCoreUpdate, isLoading, loadingText }) => (
    <div className="animate-fade-in">
        <button onClick={() => setView(View.REPOSITORY)} className="text-brand-cyan hover:underline mb-4">&larr; Back to Repository</button>
        <div className="bg-dark-card p-6 rounded-lg border border-dark-border mb-6">
            <h2 className="text-3xl font-bold font-display text-brand-cyan">{idea.title}</h2>
            <p className="text-gray-400 mt-2">{idea.hook}</p>
        </div>
        
        <div className="flex border-b border-dark-border mb-6">
            {Object.values(DeepDiveTab).map(t => (
                 <button key={t} onClick={() => setTab(t)} className={`px-4 py-2 font-semibold transition-colors ${tab === t ? 'text-brand-cyan border-b-2 border-brand-cyan' : 'text-gray-500 hover:text-gray-300'}`}>
                    {t.replace(/_/g, ' ')}
                 </button>
            ))}
        </div>

        <div>
            {tab === DeepDiveTab.OVERVIEW && <OverviewTab idea={idea} onGenerateArt={onGenerateArt} onSaveChanges={onSaveChanges} isAwaitingRefinement={isAwaitingRefinement} onRefineDependents={onRefineDependents} onDismissRefinement={onDismissRefinement} />}
            {tab === DeepDiveTab.CHARACTERS && <CharactersTab idea={idea} onGenerateCharacter={onGenerateCharacter} onViewCharacter={onViewCharacter} onDeleteCharacter={onDeleteCharacter} onSuggestCoreUpdate={() => onSuggestCoreUpdate('characters')} isLoading={isLoading} loadingText={loadingText}/>}
            {tab === DeepDiveTab.DEEP_DIVE_CHAT && <ChatTab type="deepDive" history={idea.deepDiveHistory || []} input={chatInput} setInput={setChatInput} isLoading={isChatLoading} onSubmit={onChatSubmit} onHelpClick={() => onOpenHelp('deepDive')} onSuggestCoreUpdate={() => onSuggestCoreUpdate('deepDive')} />}
            {tab === DeepDiveTab.SCENARIO_TESTER && <ChatTab type="scenario" history={idea.scenarioHistory || []} input={chatInput} setInput={setChatInput} isLoading={isChatLoading} onSubmit={onChatSubmit} persona={scenarioPersona} setPersona={setScenarioPersona} onHelpClick={() => onOpenHelp('scenario')} onSuggestCoreUpdate={() => onSuggestCoreUpdate('scenario')} />}
        </div>
    </div>
);

const EditableField = ({ label, name, value, isEditing, children }: { label: string, name: string, value: string, isEditing: boolean, children: React.ReactNode}) => (
    <div>
        <label className="font-semibold text-gray-100">{label}</label>
        {isEditing ? children : <p className="text-gray-300">{value}</p>}
    </div>
);

const OverviewTab: React.FC<{idea: GameIdea; onGenerateArt: (id: string) => void; onSaveChanges: (id: string, details: Partial<GameIdea>) => void; isAwaitingRefinement: boolean; onRefineDependents: () => void; onDismissRefinement: () => void;}> = ({idea, onGenerateArt, onSaveChanges, isAwaitingRefinement, onRefineDependents, onDismissRefinement}) => {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState(idea);

    useEffect(() => {
        setFormData(idea);
    }, [idea]);

    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({...prev, [name]: value}));
    };

    const handleSave = () => {
        onSaveChanges(idea.id, formData);
        setIsEditing(false);
    };

    const handleCancel = () => {
        setFormData(idea);
        setIsEditing(false);
    };
    
    return (
        <div className="animate-slide-in-up">
             {isAwaitingRefinement && (
                <div className="bg-purple-900 border border-purple-600 text-purple-200 p-4 rounded-md mb-6 flex justify-between items-center animate-fade-in">
                    <div>
                        <h4 className="font-bold">Core Concept Updated</h4>
                        <p className="text-sm">Revise characters and lore to match the new vision?</p>
                    </div>
                    <div className="flex gap-2">
                        <button onClick={onRefineDependents} className="bg-brand-cyan text-gray-900 text-sm font-bold py-1 px-3 rounded-md hover:bg-opacity-80">Revise</button>
                        <button onClick={onDismissRefinement} className="bg-dark-border text-gray-300 text-sm font-bold py-1 px-3 rounded-md hover:bg-opacity-80">Dismiss</button>
                    </div>
                </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div>
                    <div className="flex justify-between items-center mb-4">
                        <h3 className="text-xl font-bold font-display text-brand-cyan">Core Details</h3>
                        {!isEditing ? (
                            <button onClick={() => setIsEditing(true)} className="text-gray-400 hover:text-white p-1 rounded-full hover:bg-dark-border transition-colors">
                                <PencilIcon className="w-5 h-5" />
                            </button>
                        ) : (
                            <div className="flex gap-2">
                                <button onClick={handleSave} className="bg-brand-cyan text-gray-900 text-sm font-bold py-1 px-3 rounded-md hover:bg-opacity-80">Save</button>
                                <button onClick={handleCancel} className="bg-dark-border text-gray-300 text-sm font-bold py-1 px-3 rounded-md hover:bg-opacity-80">Cancel</button>
                            </div>
                        )}
                    </div>
                     <div className="space-y-4">
                        <EditableField label="Title" name="title" value={formData.title} isEditing={isEditing}>
                           <input type="text" name="title" value={formData.title} onChange={handleChange} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                        </EditableField>
                        <EditableField label="Hook (Short Pitch)" name="hook" value={formData.hook} isEditing={isEditing}>
                           <textarea name="hook" value={formData.hook} onChange={handleChange} rows={2} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                        </EditableField>
                        <EditableField label="Genre" name="primaryGenre" value={formData.primaryGenre} isEditing={isEditing}>
                           <input type="text" name="primaryGenre" value={formData.primaryGenre} onChange={handleChange} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                        </EditableField>
                        <EditableField label="Platform" name="targetPlatform" value={formData.targetPlatform} isEditing={isEditing}>
                           <input type="text" name="targetPlatform" value={formData.targetPlatform} onChange={handleChange} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                        </EditableField>
                        <EditableField label="Core Loop" name="coreLoop" value={formData.coreLoop} isEditing={isEditing}>
                           <textarea name="coreLoop" value={formData.coreLoop} onChange={handleChange} rows={2} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                        </EditableField>
                        <EditableField label="Unique Mechanic" name="uniqueMechanic" value={formData.uniqueMechanic} isEditing={isEditing}>
                           <textarea name="uniqueMechanic" value={formData.uniqueMechanic} onChange={handleChange} rows={4} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                        </EditableField>
                     </div>
                </div>
                <div>
                    <h3 className="text-xl font-bold font-display text-brand-cyan mb-4">Concept Art</h3>
                    <div className="aspect-video bg-gray-900 rounded-lg border border-dark-border mb-4 flex items-center justify-center">
                       {idea.conceptArtUrl ? <img src={idea.conceptArtUrl} alt="Concept Art" className="w-full h-full object-contain"/> : <p className="text-gray-600">No art generated yet.</p>}
                    </div>
                    <button onClick={() => onGenerateArt(idea.id)} className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-2 px-4 rounded-md transition-colors">
                        {idea.conceptArtUrl ? 'Regenerate Art' : 'Generate Concept Art'}
                    </button>
                </div>
            </div>
        </div>
    );
};

const CharactersTab: React.FC<{
    idea: GameIdea;
    onGenerateCharacter: (id: string, role: string) => void;
    onViewCharacter: (char: CharacterProfile) => void;
    onDeleteCharacter: (id: string) => void;
    onSuggestCoreUpdate: () => void;
    isLoading: boolean;
    loadingText: string;
}> = ({ idea, onGenerateCharacter, onViewCharacter, onDeleteCharacter, onSuggestCoreUpdate, isLoading, loadingText }) => {
    const [isAddCharacterOpen, setIsAddCharacterOpen] = useState(false);
    const characterRoles = ["Protagonist", "Antagonist", "Mentor", "Sidekick", "Supporting Character", "Rival"];

    const handleAddCharacter = (role: string) => {
        onGenerateCharacter(idea.id, role);
        setIsAddCharacterOpen(false);
    };

    const isCharacterLoading = isLoading && loadingText.toLowerCase().includes('character');

    return (
        <div className="animate-slide-in-up">
            <div className="flex justify-between items-center mb-6">
                <h3 className="text-xl font-bold font-display text-brand-cyan">Characters</h3>
                <div className="flex items-center gap-2">
                    <button
                        onClick={onSuggestCoreUpdate}
                        disabled={isLoading || !idea.characters || idea.characters.length === 0}
                        className="text-gray-400 hover:text-brand-cyan transition-colors p-2 rounded-md hover:bg-dark-border disabled:text-gray-600 disabled:cursor-not-allowed"
                        aria-label="Suggest Core Update from Characters"
                        title="Suggest Core Update from Characters"
                    >
                        <LightbulbIcon className="w-5 h-5"/>
                    </button>
                    <div className="relative">
                        <button
                            onClick={() => setIsAddCharacterOpen(prev => !prev)}
                            disabled={isLoading}
                            className="bg-brand-cyan text-gray-900 font-bold py-2 px-4 rounded-md hover:bg-opacity-80 transition-colors flex items-center gap-2 disabled:bg-gray-500 disabled:cursor-not-allowed"
                        >
                            {isCharacterLoading ? 'Creating...' : '+ Add Character'}
                            <svg className={`w-4 h-4 transition-transform ${isAddCharacterOpen ? 'rotate-180' : ''}`} fill="none" stroke="currentColor" viewBox="0 0 24 24" xmlns="http://www.w3.org/2000/svg"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth="2" d="M19 9l-7 7-7-7"></path></svg>
                        </button>
                        {isAddCharacterOpen && !isLoading && (
                            <div className="absolute right-0 mt-2 w-48 bg-dark-card border border-dark-border rounded-md shadow-lg z-10 animate-fade-in">
                                <ul className="py-1">
                                    {characterRoles.map(role => (
                                        <li key={role}>
                                            <button
                                                onClick={() => handleAddCharacter(role)}
                                                className="w-full text-left px-4 py-2 text-sm text-gray-300 hover:bg-dark-border hover:text-white transition-colors"
                                            >
                                                {role}
                                            </button>
                                        </li>
                                    ))}
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {idea.characters && idea.characters.length > 0 ? (
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
                    {idea.characters.map(char => (
                        <div key={char.id} className="bg-dark-bg rounded-lg border border-dark-border overflow-hidden cursor-pointer group relative transition-all hover:border-brand-cyan">
                            <button
                                onClick={(e) => { e.stopPropagation(); onDeleteCharacter(char.id); }}
                                className="absolute top-2 right-2 z-10 p-1.5 bg-dark-card bg-opacity-60 rounded-full text-gray-400 hover:text-red-400 hover:bg-opacity-90 transition-all opacity-0 group-hover:opacity-100"
                                aria-label={`Delete ${char.name}`}
                            >
                                <TrashIcon className="w-4 h-4" />
                            </button>
                            <div onClick={() => onViewCharacter(char)}>
                                <div className="aspect-square bg-gray-900 flex items-center justify-center">
                                    {char.characterArtUrl ? <img src={char.characterArtUrl} alt={char.name} className="w-full h-full object-cover transition-transform group-hover:scale-110" /> : <p className="text-gray-600">Art</p>}
                                </div>
                                <div className="p-3">
                                    <h4 className="font-bold truncate">{char.name}</h4>
                                    <p className="text-sm text-gray-400">{char.role}</p>
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            ) : (
                <p className="text-center text-gray-500 py-10">No characters have been created for this concept yet.</p>
            )}
        </div>
    );
};


const ChatTab: React.FC<{
    type: 'deepDive' | 'scenario';
    history: ChatMessage[];
    input: string;
    setInput: (s: string) => void;
    isLoading: boolean;
    onSubmit: (type: 'deepDive' | 'scenario') => void;
    onHelpClick: () => void;
    onSuggestCoreUpdate: () => void;
    persona?: string;
    setPersona?: (p: string) => void;
}> = ({ type, history, input, setInput, isLoading, onSubmit, onHelpClick, onSuggestCoreUpdate, persona, setPersona }) => (
    <div className="flex flex-col h-[60vh] bg-dark-bg border border-dark-border rounded-lg animate-slide-in-up">
        <div className="flex-grow p-4 overflow-y-auto space-y-4">
            {history.map((msg, i) => (
                <div key={i} className={`flex items-end gap-2 ${msg.role === 'user' ? 'justify-end' : 'justify-start'}`}>
                    <div className={`max-w-xl p-3 rounded-lg ${msg.role === 'user' ? 'bg-purple-800 text-white' : 'bg-dark-card text-gray-300'}`}>
                        <p className="whitespace-pre-wrap">{msg.text}</p>
                    </div>
                </div>
            ))}
            {isLoading && (
                 <div className="flex items-end gap-2 justify-start">
                    <div className="max-w-xl p-3 rounded-lg bg-dark-card">
                       <div className="flex items-center gap-2">
                         <div className="w-2 h-2 bg-brand-cyan rounded-full animate-pulse"></div>
                         <div className="w-2 h-2 bg-brand-cyan rounded-full animate-pulse" style={{animationDelay: '0.2s'}}></div>
                         <div className="w-2 h-2 bg-brand-cyan rounded-full animate-pulse" style={{animationDelay: '0.4s'}}></div>
                       </div>
                    </div>
                </div>
            )}
        </div>
        <div className="p-4 border-t border-dark-border">
            {type === 'scenario' && setPersona && (
                 <div className="mb-2">
                    <label className="text-sm font-semibold text-gray-400">Persona:</label>
                    <select value={persona} onChange={e => setPersona(e.target.value)} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md text-sm">
                        {SCENARIO_PERSONAS.map(p => <option key={p} value={p}>{p}</option>)}
                    </select>
                 </div>
            )}
            <div className="flex gap-2 items-center">
                 <button onClick={onHelpClick} className="text-gray-500 hover:text-brand-cyan transition-colors" aria-label="Help" title="Help">
                    <HelpCircleIcon className="w-6 h-6"/>
                </button>
                <button onClick={onSuggestCoreUpdate} className="text-gray-500 hover:text-brand-cyan transition-colors" aria-label="Suggest Core Update" title="Suggest Core Update">
                    <LightbulbIcon className="w-6 h-6"/>
                </button>
                <input 
                    type="text" 
                    value={input} 
                    onChange={e => setInput(e.target.value)}
                    onKeyPress={e => e.key === 'Enter' && onSubmit(type)}
                    placeholder={type === 'deepDive' ? 'Ask for details...' : 'Your response...'}
                    className="flex-grow p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"
                    disabled={isLoading}
                />
                <button onClick={() => onSubmit(type)} disabled={isLoading || !input.trim()} className="bg-brand-cyan text-gray-900 font-bold py-2 px-4 rounded-md hover:bg-opacity-80 transition-colors disabled:bg-gray-500">
                    Send
                </button>
            </div>
        </div>
    </div>
);

const CharacterDetailModal: React.FC<{
    character: CharacterProfile; gameTitle: string; isOpen: boolean; onClose: () => void; onRegenerateArt: () => void; isArtLoading: boolean;
    onUpdateCharacter: (characterId: string, newDetails: Partial<CharacterProfile>) => void;
    onDeleteCharacter: (characterId: string) => void;
}> = ({ character, gameTitle, isOpen, onClose, onRegenerateArt, isArtLoading, onUpdateCharacter, onDeleteCharacter }) => {
    const [isEditing, setIsEditing] = useState(false);
    const [formData, setFormData] = useState(character);

    useEffect(() => {
        setFormData(character);
        setIsEditing(false); // Reset editing state when character changes
    }, [character]);
    
    const handleChange = (e: React.ChangeEvent<HTMLInputElement | HTMLTextAreaElement>) => {
        const { name, value } = e.target;
        setFormData(prev => ({...prev, [name]: value}));
    };

    const handleSave = () => {
        onUpdateCharacter(character.id, formData);
        setIsEditing(false);
    };

    const handleCancel = () => {
        setFormData(character);
        setIsEditing(false);
    };

    return (
    <Modal isOpen={isOpen} onClose={onClose} title={isEditing ? 'Edit Character' : character.name}>
        <div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div>
                     <div className="aspect-square bg-gray-900 rounded-lg border border-dark-border mb-4 flex items-center justify-center">
                        {isArtLoading ? <Spinner text="Visualizing..."/> : (
                            character.characterArtUrl ? <img src={character.characterArtUrl} alt={character.name} className="w-full h-full object-cover rounded-lg"/> : <p className="text-gray-600">No art available.</p>
                        )}
                     </div>
                     <button onClick={onRegenerateArt} disabled={isArtLoading || isEditing} className="w-full bg-purple-600 hover:bg-purple-500 text-white font-bold py-2 px-4 rounded-md transition-colors disabled:bg-gray-500">
                        {isArtLoading ? 'Working...' : 'Regenerate Art'}
                     </button>
                </div>
                <div className="space-y-4 text-gray-300">
                    <div className="flex justify-between items-start">
                        <div>
                            {isEditing ? (
                                <div>
                                    <label className="font-semibold text-gray-100">Name</label>
                                    <input type="text" name="name" value={formData.name} onChange={handleChange} className="w-full mt-1 p-2 bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                                </div>
                            ) : (
                               <h3 className="text-lg font-bold border-b border-dark-border pb-2">Role: <span className="text-brand-cyan font-normal">{character.role} in {gameTitle}</span></h3>
                            )}
                        </div>
                        {!isEditing ? (
                            <button onClick={() => setIsEditing(true)} className="text-gray-400 hover:text-white p-1 rounded-full hover:bg-dark-border transition-colors -mr-2 -mt-1 flex-shrink-0">
                                <PencilIcon className="w-5 h-5" />
                            </button>
                        ) : (
                            <div className="flex gap-2 flex-shrink-0 ml-4">
                                <button onClick={handleSave} className="bg-brand-cyan text-gray-900 text-sm font-bold py-1 px-3 rounded-md hover:bg-opacity-80">Save</button>
                                <button onClick={handleCancel} className="bg-dark-border text-gray-300 text-sm font-bold py-1 px-3 rounded-md hover:bg-opacity-80">Cancel</button>
                            </div>
                        )}
                    </div>

                    {Object.keys(formData).filter(k => !['id', 'name', 'characterArtUrl', 'image_prompt_suggestion'].includes(k)).map(key => {
                        const label = key.replace(/_/g, ' ').replace(/\b\w/g, l => l.toUpperCase());
                        const value = formData[key as keyof CharacterProfile] as string;
                        const isTextArea = ['brief_backstory', 'personality', 'motivation', 'key_physical_traits'].includes(key);

                        return (
                            <div key={key}>
                                <h4 className="font-semibold text-gray-100">{label}</h4>
                                {isEditing ? (
                                    isTextArea ? (
                                        <textarea name={key} value={value} onChange={handleChange} rows={3} className="w-full mt-1 p-2 text-sm bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                                    ) : (
                                        <input type="text" name={key} value={value} onChange={handleChange} className="w-full mt-1 p-2 text-sm bg-gray-900 border border-dark-border rounded-md focus:ring-2 focus:ring-brand-cyan focus:outline-none"/>
                                    )
                                ) : (
                                    <p className="text-sm">{value}</p>
                                )}
                            </div>
                        );
                    })}
                </div>
            </div>
            {!isEditing && (
                 <div className="mt-6 pt-4 border-t border-dark-border flex justify-end">
                    <button 
                        onClick={() => onDeleteCharacter(character.id)} 
                        className="text-sm font-semibold text-red-500 hover:text-red-400 transition-colors flex items-center gap-2"
                        disabled={isArtLoading}
                    >
                        <TrashIcon className="w-4 h-4" /> Delete Character
                    </button>
                </div>
            )}
        </div>
    </Modal>
)};

const CoreUpdateSuggestionModal: React.FC<{
    isOpen: boolean; onClose: () => void;
    currentIdea: GameIdea;
    suggestion: CoreUpdateSuggestion;
    onApply: (newTitle: string, newHook: string) => void;
}> = ({ isOpen, onClose, currentIdea, suggestion, onApply }) => (
    <Modal isOpen={isOpen} onClose={onClose} title="Core Concept Suggestion">
        <div className="space-y-6">
            <div>
                <h3 className="font-bold text-lg text-brand-cyan mb-2">Suggested Update</h3>
                <p className="text-sm text-gray-400">Based on your latest refinements, the AI suggests updating your core concept:</p>
            </div>

            <div className="grid grid-cols-2 gap-4 text-sm">
                <div className="bg-dark-bg p-3 rounded-md border border-dark-border">
                    <label className="block font-semibold text-gray-500 mb-1">Current Title</label>
                    <p>{currentIdea.title}</p>
                </div>
                 <div className="bg-purple-900/30 p-3 rounded-md border border-purple-700">
                    <label className="block font-semibold text-purple-400 mb-1">Suggested Title</label>
                    <p className="text-purple-200">{suggestion.title}</p>
                </div>
                <div className="bg-dark-bg p-3 rounded-md border border-dark-border">
                    <label className="block font-semibold text-gray-500 mb-1">Current Hook</label>
                    <p>{currentIdea.hook}</p>
                </div>
                <div className="bg-purple-900/30 p-3 rounded-md border border-purple-700">
                    <label className="block font-semibold text-purple-400 mb-1">Suggested Hook</label>
                    <p className="text-purple-200">{suggestion.hook}</p>
                </div>
            </div>

            <div className="flex justify-end gap-4 pt-4 border-t border-dark-border">
                <button onClick={onClose} className="bg-dark-border text-gray-300 font-bold py-2 px-4 rounded-md hover:bg-opacity-80">
                    Discard
                </button>
                <button onClick={() => onApply(suggestion.title, suggestion.hook)} className="bg-brand-cyan text-gray-900 font-bold py-2 px-4 rounded-md hover:bg-opacity-80">
                    Apply & Refine
                </button>
            </div>
        </div>
    </Modal>
);

export default App;
