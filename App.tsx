import React, { useState, useEffect, useRef } from 'react';
import { Sidebar } from './components/Sidebar';
import { ChatMessage } from './components/ChatMessage';
import { ChatInput } from './components/ChatInput';
import { Button } from './components/Button';
import { sendMessageStream, resetChat, initializeChat, generateVideo, downloadVideo, generateExamContent, explainConcept } from './services/geminiService';
import { saveSession, getSessionsByView, saveResources, getResources, deleteSession } from './services/storageService';
import { Message, Role, AppView, Resource, Attachment, ChatSession, StudentLevel } from './types';
import { INITIAL_GREETING, ADMIN_GREETING, LIVE_SEMINAR_GREETING, ADMIN_INSTRUCTION, QUIZ_INSTRUCTION, buildSystemInstruction, EXAM_SYSTEM_INSTRUCTION } from './constants';
import { Menu, FolderPlus, Folder, Plus, Trash2, Globe, FileText } from 'lucide-react';
import { MarkdownRenderer } from './utils/markdownUtils';

const App: React.FC = () => {
  const [currentView, setCurrentView] = useState<AppView>(AppView.LECTURE_HALL);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [resources, setResources] = useState<Resource[]>([]);
  const [theme, setTheme] = useState<'light' | 'dark'>('dark');
  const [studentLevel, setStudentLevel] = useState<StudentLevel>('intermediate');
  const [examRefineInput, setExamRefineInput] = useState('');

  // View specific states
  const [chatMessages, setChatMessages] = useState<Message[]>([{ id: 'init', role: Role.MODEL, content: INITIAL_GREETING, timestamp: Date.now() }]);
  const [isLoading, setIsLoading] = useState(false);

  // History State
  const [sessions, setSessions] = useState<ChatSession[]>([]);
  const [currentSessionId, setCurrentSessionId] = useState<string | null>(null);

  // Exam Center State
  const [selectedExamFolder, setSelectedExamFolder] = useState<string>('');

  // Resources View State
  const [activeResourceFolder, setActiveResourceFolder] = useState<string>('all');

  // Visualizer State
  const [visualizerInput, setVisualizerInput] = useState('');
  const [visualizerState, setVisualizerState] = useState<'idle' | 'analyzing' | 'generating' | 'downloading' | 'complete'>('idle');
  const [explanation, setExplanation] = useState<string | null>(null);
  const [videoUrl, setVideoUrl] = useState<string | null>(null);
  const [visualizerContextFolder, setVisualizerContextFolder] = useState<string>('all');

  // Initialize with env var so deployed apps work immediately
  const [hasApiKey, setHasApiKey] = useState(!!process.env.API_KEY);

  const messagesEndRef = useRef<HTMLDivElement>(null);

  // Check API Key on mount (Specifically for AI Studio/IDX environments)
  useEffect(() => {
    if ('aistudio' in window) {
      (window as any).aistudio.hasSelectedApiKey().then((has: boolean) => setHasApiKey(has));
    }
  }, []);

  // Load Resources on Mount
  useEffect(() => {
    const loadResources = async () => {
      const loaded = await getResources();
      setResources(loaded);
    };
    loadResources();
  }, []);

  // Update Sessions list when View Changes
  useEffect(() => {
    const initView = async () => {
      await refreshSessionList();
      handleNewChat(false); // Reset to new chat state by default on view change
    };
    initView();
  }, [currentView]);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [chatMessages, isLoading]);

  // Re-init Gemini session when student level changes so new messages use the updated depth
  useEffect(() => {
    resetChat();
    const instruction =
      currentView === AppView.ADMIN_HUB ? ADMIN_INSTRUCTION
        : currentView === AppView.LIVE_SEMINAR ? QUIZ_INSTRUCTION
          : buildSystemInstruction(studentLevel);
    initializeChat(instruction);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [studentLevel]);

  const refreshSessionList = async () => {
    const loadedSessions = await getSessionsByView(currentView);
    setSessions(loadedSessions);
  };

  const toggleTheme = () => {
    setTheme(prev => prev === 'dark' ? 'light' : 'dark');
  };

  const initChatContext = () => {
    resetChat();
    let instruction = buildSystemInstruction(studentLevel);
    if (currentView === AppView.ADMIN_HUB) instruction = ADMIN_INSTRUCTION;
    if (currentView === AppView.LIVE_SEMINAR) instruction = QUIZ_INSTRUCTION;
    initializeChat(instruction);
  };

  const handleNewChat = (shouldInitContext = true) => {
    setCurrentSessionId(null);
    setSelectedExamFolder(''); // Reset exam folder selection
    if (shouldInitContext) initChatContext();

    // Set initial greeting based on view
    let initialMsg = INITIAL_GREETING;
    if (currentView === AppView.ADMIN_HUB) initialMsg = ADMIN_GREETING;
    if (currentView === AppView.LIVE_SEMINAR) initialMsg = LIVE_SEMINAR_GREETING;
    if (currentView === AppView.EXAM_CENTER) {
      setChatMessages([]); // Exam center starts blank until generated
    } else {
      setChatMessages([{ id: Date.now().toString(), role: Role.MODEL, content: initialMsg, timestamp: Date.now() }]);
    }
  };

  const handleSelectSession = (session: ChatSession) => {
    setCurrentSessionId(session.id);
    setChatMessages(session.messages);
    setSidebarOpen(false);

    // Restore Gemini Context
    resetChat();
    let instruction = buildSystemInstruction(studentLevel);
    if (currentView === AppView.ADMIN_HUB) instruction = ADMIN_INSTRUCTION;

    initializeChat(instruction);
  };

  const handleDeleteSession = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    await deleteSession(id);
    await refreshSessionList();
    if (currentSessionId === id) {
      handleNewChat();
    }
  };

  const saveCurrentSession = async (messages: Message[]) => {
    // Determine title
    let title = "New Chat";
    const userMsg = messages.find(m => m.role === Role.USER);
    if (userMsg) {
      title = userMsg.content.slice(0, 30) + (userMsg.content.length > 30 ? '...' : '');
    } else if (messages.length > 0 && messages[0].content) {
      // Fallback for exam center where model starts
      title = messages[0].content.slice(0, 30) + "...";
    }

    const sessionId = currentSessionId || Date.now().toString();

    const session: ChatSession = {
      id: sessionId,
      title,
      view: currentView,
      messages,
      lastModified: Date.now()
    };

    await saveSession(session);
    if (!currentSessionId) setCurrentSessionId(sessionId);
    await refreshSessionList();
  };

  const handleSendMessage = async (text: string, attachments: Attachment[]) => {
    const userMessage: Message = {
      id: Date.now().toString(),
      role: Role.USER,
      content: text,
      timestamp: Date.now(),
      attachments
    };

    // Optimistic update
    const updatedMessages = [...chatMessages, userMessage];
    setChatMessages(updatedMessages);
    setIsLoading(true);

    const aiMessageId = (Date.now() + 1).toString();
    const aiMessagePlaceholder: Message = {
      id: aiMessageId,
      role: Role.MODEL,
      content: '',
      isStreaming: true,
      timestamp: Date.now(),
    };

    setChatMessages((prev) => [...prev, aiMessagePlaceholder]);

    try {
      let fullResponse = "";
      // Initialize context if this is the first message of a new session
      if (!currentSessionId && chatMessages.length <= 1) {
        initChatContext();
      }

      const stream = sendMessageStream(text, attachments);

      for await (const chunk of stream) {
        fullResponse += chunk;
        setChatMessages((prev) =>
          prev.map((msg) =>
            msg.id === aiMessageId ? { ...msg, content: fullResponse } : msg
          )
        );
      }

      const finalMessages = updatedMessages.concat([{
        ...aiMessagePlaceholder,
        content: fullResponse,
        isStreaming: false
      }]);

      setChatMessages(finalMessages);

      // Save Session
      await saveCurrentSession(finalMessages);

    } catch (error: any) {
      console.error(error);
      const detail = error?.message || error?.toString() || 'Unknown error';
      const errorMsg = {
        id: Date.now().toString(),
        role: Role.MODEL,
        content: `⚠️ **Error:** ${detail}\n\n*Check your \`GEMINI_API_KEY\` in \`.env.local\` and ensure the model name is correct.*`,
        timestamp: Date.now()
      };
      setChatMessages((prev) => [...prev.filter(m => m.id !== aiMessageId), errorMsg]);
    } finally {
      setIsLoading(false);
    }
  };

  // --- Resource Hub Logic ---
  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>, parentId: string | null) => {
    if (!e.target.files || e.target.files.length === 0) return;
    const files = Array.from(e.target.files);

    const readFile = (file: File): Promise<Resource> =>
      new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => {
          const base64 = (reader.result as string).split(',')[1];
          resolve({
            id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
            name: file.name,
            type: 'file',
            parentId,
            content: base64,
            mimeType: file.type,
            createdAt: Date.now()
          });
        };
        reader.onerror = reject;
        reader.readAsDataURL(file);
      });

    const newResources = await Promise.all(files.map(readFile));
    const updated = [...resources, ...newResources];
    setResources(updated);
    await saveResources(updated);
    e.target.value = ''; // reset so the same files can be re-selected
  };

  const createFolder = async () => {
    const name = prompt("Folder Name:");
    if (name) {
      const newFolder: Resource = {
        id: Date.now().toString(),
        name,
        type: 'folder',
        parentId: null,
        createdAt: Date.now()
      };
      const updated = [...resources, newFolder];
      setResources(updated);
      await saveResources(updated);
    }
  };

  const deleteResource = async (id: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!confirm("Are you sure?")) return;
    const updated = resources.filter(r => r.id !== id && r.parentId !== id);
    setResources(updated);
    await saveResources(updated);
  };

  // --- Exam Center Logic ---

  const generateExam = async () => {
    if (!selectedExamFolder) return;
    setIsLoading(true);
    setChatMessages([]);
    setCurrentSessionId(null);

    try {
      const files = resources.filter(r => r.parentId === selectedExamFolder && r.type === 'file');

      if (files.length === 0) {
        alert("No files found in this folder. Please upload lecture notes or past papers first.");
        setIsLoading(false);
        return;
      }

      const attachments: Attachment[] = files.map(f => ({
        name: f.name,
        mimeType: f.mimeType || 'text/plain',
        data: f.content || ''
      }));

      const examContent = await generateExamContent(attachments, studentLevel);

      // Seed the chat session with the exam context so refinements stay in exam mode
      initializeChat(EXAM_SYSTEM_INSTRUCTION, [
        { role: 'user', parts: [{ text: 'Generate a mock exam paper based on the attached study materials.' }] },
        { role: 'model', parts: [{ text: examContent || '' }] },
      ]);

      const examMsg: Message = {
        id: 'exam-1',
        role: Role.MODEL,
        content: examContent || "Failed to generate exam.",
        timestamp: Date.now()
      };

      setChatMessages([examMsg]);

      // Save Exam Session immediately
      const folderName = resources.find(r => r.id === selectedExamFolder)?.name || "Exam";
      const session: ChatSession = {
        id: Date.now().toString(),
        title: `Mock Exam: ${folderName}`,
        view: AppView.EXAM_CENTER,
        messages: [examMsg],
        lastModified: Date.now()
      };
      await saveSession(session);
      setCurrentSessionId(session.id);
      await refreshSessionList();

    } catch (e) {
      console.error(e);
      alert("Failed to generate exam");
    } finally {
      setIsLoading(false);
    }
  };

  // --- Visualizer Logic ---
  const handleConnectKey = async () => {
    if ('aistudio' in window) {
      try {
        await (window as any).aistudio.openSelectKey();
        setHasApiKey(true);
      } catch (e) {
        console.error("Key selection failed", e);
      }
    } else {
      alert("Please ensure a valid API_KEY is set in your environment variables with billing enabled for Veo.");
    }
  };

  const handleVisualizerSubmit = async () => {
    if (!visualizerInput || visualizerState !== 'idle' && visualizerState !== 'complete') return;

    // Ensure we have a valid key if possible
    if (!hasApiKey) {
      await handleConnectKey();
      // If still no key after attempt, stop
      if (!hasApiKey && !process.env.API_KEY) return;
    }

    setVisualizerState('analyzing');
    setExplanation(null);
    setVideoUrl(null);

    try {
      // Step 1: Explain and generate prompt with context
      const contextFiles = visualizerContextFolder === 'all'
        ? resources.filter(r => r.type === 'file')
        : resources.filter(r => r.parentId === visualizerContextFolder && r.type === 'file');

      const result = await explainConcept(visualizerInput, contextFiles);
      setExplanation(result.explanation);

      // Step 2: Generate Video using Veo HQ
      if (result.videoPrompt) {
        setVisualizerState('generating');
        const videoUri = await generateVideo(result.videoPrompt);

        if (videoUri) {
          setVisualizerState('downloading');
          const blobUrl = await downloadVideo(videoUri);
          setVideoUrl(blobUrl);
        }
      }

      setVisualizerState('complete');
    } catch (e: any) {
      console.error(e);
      if (e.message?.includes("Requested entity was not found") || e.message?.includes("404")) {
        setHasApiKey(false); // Force re-auth
        alert("Your API Key may not have access to Veo or is invalid. Please select a valid Paid Key.");
      } else {
        alert("Visualizer failed. Please try again.");
      }
      setVisualizerState('idle');
    }
  };

  const isDark = theme === 'dark';

  // --- Render Views ---

  // Per-view accent config used across headers
  const VIEW_ACCENT: Record<string, { gradient: string; shadow: string; emptyIcon: string; label: string }> = {
    [AppView.LECTURE_HALL]: { gradient: 'from-violet-500 to-indigo-600', shadow: 'shadow-violet-500/20', emptyIcon: '🎓', label: 'Ready to explain...' },
    [AppView.ADMIN_HUB]: { gradient: 'from-emerald-500 to-green-600', shadow: 'shadow-emerald-500/20', emptyIcon: '⚙️', label: 'Ready for tasks...' },
    [AppView.LIVE_SEMINAR]: { gradient: 'from-rose-500 to-pink-600', shadow: 'shadow-rose-500/20', emptyIcon: '🎤', label: 'Start a short quiz...' },
  };

  // 1. LECTURE HALL VIEW
  const renderLectureHall = () => {
    const title = currentView === AppView.ADMIN_HUB ? "Admin Hub"
      : currentView === AppView.LIVE_SEMINAR ? "Short Quiz"
        : "Lecture Hall";
    const subtitle = currentView === AppView.ADMIN_HUB ? "Administrative Assistant"
      : currentView === AppView.LIVE_SEMINAR ? "Short Quiz Session"
        : "Active Seminar";
    const accent = VIEW_ACCENT[currentView] || VIEW_ACCENT[AppView.LECTURE_HALL];

    return (
      <div className={`flex flex-col h-full w-full ${isDark ? 'bg-[#0a0e1a]' : 'bg-[#f8fafc]'}`}>
        {/* Header */}
        <div className={`h-16 flex items-center justify-between px-6 border-b ${isDark ? 'bg-[#070b15] border-white/5' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center gap-3">
            <div className={`w-1 h-8 rounded-full bg-gradient-to-b ${accent.gradient} shadow-sm ${accent.shadow}`} />
            <div>
              <h2 className={`font-bold text-lg leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>{title}</h2>
              <p className={`text-[10px] font-bold tracking-widest uppercase bg-gradient-to-r ${accent.gradient} bg-clip-text text-transparent`}>{subtitle}</p>
            </div>
          </div>

          <Button
            onClick={() => handleNewChat(true)}
            className={`bg-gradient-to-r ${accent.gradient} text-white text-xs px-3 py-2 h-9 rounded-xl flex items-center gap-2 shadow-lg ${accent.shadow} hover:opacity-90 active:scale-95 transition-all`}
          >
            <Plus size={14} />
            <span className="hidden sm:inline">New Chat</span>
            <span className="sm:hidden">New</span>
          </Button>
        </div>

        {/* Chat Area */}
        <div className={`flex-1 overflow-y-auto w-full flex flex-col ${isDark ? 'bg-[#0a0e1a]' : 'bg-[#f8fafc]'}`}>
          {chatMessages.length === 0 && (
            <div className="flex-1 flex flex-col items-center justify-center text-slate-500">
              <div className={`w-16 h-16 rounded-2xl mb-4 flex items-center justify-center bg-gradient-to-br ${accent.gradient} opacity-20 text-3xl`}>
                {accent.emptyIcon}
              </div>
              <p className="text-xs uppercase tracking-widest opacity-40">{accent.label}</p>
            </div>
          )}
          {chatMessages.map((msg) => (
            <ChatMessage key={msg.id} message={msg} theme={theme} />
          ))}
          <div ref={messagesEndRef} className="h-4" />
        </div>

        {/* Input */}
        <div className={`${isDark ? 'bg-[#0a0e1a]' : 'bg-[#f8fafc]'}`}>
          <ChatInput
            onSend={handleSendMessage}
            isLoading={isLoading}
            placeholder={currentView === AppView.ADMIN_HUB ? "Draft email, create schedule..."
              : currentView === AppView.LIVE_SEMINAR ? "Type your answer..."
                : "Ask a question..."}
            theme={theme}
          />
        </div>
      </div>
    );
  };

  // 2. EXAM CENTER VIEW (Responsive Split View)
  const renderExamCenter = () => {
    const folders = resources.filter(r => r.type === 'folder');

    return (
      <div className={`flex flex-col md:flex-row h-full w-full overflow-hidden ${isDark ? 'bg-[#0a0e1a]' : 'bg-[#f8fafc]'}`}>
        {/* Left Panel: Configuration */}
        <div className={`w-full md:w-80 flex-shrink-0 border-b md:border-b-0 md:border-r flex flex-col p-4 md:p-6 h-auto md:h-full overflow-y-auto max-h-[40vh] md:max-h-full ${isDark ? 'bg-[#070b15] border-white/5' : 'bg-white border-slate-200'}`}>
          <div className="mb-4 md:mb-8 flex items-center gap-3">
            <div className="w-1 h-8 rounded-full bg-gradient-to-b from-amber-500 to-orange-500 shadow-sm shadow-amber-500/20 flex-shrink-0" />
            <div>
              <h2 className={`text-base font-bold leading-tight ${isDark ? 'text-white' : 'text-slate-900'}`}>Configuration</h2>
              <p className="text-[10px] font-bold tracking-widest uppercase bg-gradient-to-r from-amber-500 to-orange-500 bg-clip-text text-transparent">Exam Center</p>
            </div>
          </div>

          <div className="space-y-4 md:space-y-5">
            <div>
              <label className={`block text-xs font-bold mb-2 uppercase tracking-wide ${isDark ? 'text-slate-400' : 'text-slate-600'}`}>📁 Source Folder</label>
              <select
                className={`w-full border rounded-xl p-3 outline-none transition-all text-sm ${isDark ? 'bg-slate-800/80 border-slate-700/80 text-white' : 'bg-slate-50 border-slate-200 text-slate-700'} focus:ring-2 focus:ring-amber-500/50 focus:border-amber-500/60`}
                value={selectedExamFolder}
                onChange={(e) => setSelectedExamFolder(e.target.value)}
              >
                <option value="">— Select Folder —</option>
                {folders.map(f => (
                  <option key={f.id} value={f.id}>{f.name}</option>
                ))}
              </select>
            </div>

            <Button
              className={`w-full py-3 md:py-4 rounded-xl font-bold shadow-lg text-white transition-all active:scale-95 ${selectedExamFolder && !isLoading ? 'bg-gradient-to-r from-amber-500 to-orange-500 hover:from-amber-400 hover:to-orange-400 shadow-amber-500/30' : (isDark ? 'bg-slate-800 shadow-black/20' : 'bg-slate-200 shadow-slate-900/10')}`}
              disabled={!selectedExamFolder || isLoading}
              onClick={generateExam}
              isLoading={isLoading}
            >
              ✨ Generate Exam
            </Button>
          </div>
        </div>

        {/* Right Panel: Examination Desk */}
        <div className={`exam-print-area flex-1 flex flex-col overflow-hidden relative ${isDark ? 'bg-[#0a0e1a]' : 'bg-[#f8fafc]'}`}>
          <div className={`no-print h-12 md:h-14 flex items-center justify-between px-4 md:px-8 border-b ${isDark ? 'bg-[#070b15] border-white/5' : 'bg-white border-slate-200'}`}>
            <span className="text-[10px] font-bold text-slate-500 uppercase tracking-widest">📄 Examination Desk</span>
            <button
              className="text-xs font-bold px-3 py-1.5 rounded-lg bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-md shadow-amber-500/20 hover:opacity-90 active:scale-95 transition-all"
              onClick={() => window.print()}
            >
              Print / Save PDF
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 md:p-8 relative">
            {chatMessages.length > 0 ? (
              <div className={`exam-paper-content max-w-3xl mx-auto min-h-full rounded-2xl shadow-sm border p-6 md:p-12 ${isDark ? 'bg-[#111827] border-white/8 text-slate-200' : 'bg-white border-slate-200 text-slate-900'}`}>
                {chatMessages.map(msg => (
                  <div key={msg.id} className="prose prose-slate max-w-none">
                    <MarkdownRenderer content={msg.content} variant={theme} />
                  </div>
                ))}
              </div>
            ) : (
              <div className="absolute inset-0 flex flex-col items-center justify-center text-slate-400">
                <div className="w-16 h-16 rounded-2xl mb-4 flex items-center justify-center bg-gradient-to-br from-amber-500 to-orange-500 opacity-20 text-3xl">📝</div>
                <p className="text-sm font-medium text-center px-4 opacity-50">Select a folder and generate an exam paper</p>
              </div>
            )}
            <div ref={messagesEndRef} className="h-8" />
          </div>

          {chatMessages.length > 0 && (
            <div className={`no-print p-4 border-t ${isDark ? 'bg-[#070b15] border-white/5' : 'bg-white border-slate-200'}`}>
              <div className="max-w-3xl mx-auto flex gap-2">
                <input
                  className={`flex-1 border rounded-xl px-4 py-3 text-sm outline-none transition-all ${isDark ? 'bg-slate-800/80 border-slate-700/80 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-200'} focus:ring-2 focus:ring-amber-500/40 focus:border-amber-500/60`}
                  placeholder="Refine paper… e.g. 'Add 10 more MCQ questions'"
                  value={examRefineInput}
                  onChange={(e) => setExamRefineInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && examRefineInput.trim()) {
                      handleSendMessage(examRefineInput, []);
                      setExamRefineInput('');
                    }
                  }}
                />
                <Button
                  className="bg-gradient-to-r from-amber-500 to-orange-500 text-white px-4 md:px-6 rounded-xl font-bold shadow-md shadow-amber-500/20 hover:opacity-90 active:scale-95 transition-all disabled:opacity-40 disabled:cursor-not-allowed"
                  disabled={!examRefineInput.trim() || isLoading}
                  onClick={() => {
                    if (examRefineInput.trim()) {
                      handleSendMessage(examRefineInput, []);
                      setExamRefineInput('');
                    }
                  }}
                >Update</Button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  // 3. RESOURCES VIEW (Responsive Master-Detail)
  const renderResources = () => {
    const folders = resources.filter(r => r.type === 'folder');
    const activeFiles = activeResourceFolder === 'all'
      ? resources.filter(r => r.type === 'file')
      : resources.filter(r => r.parentId === activeResourceFolder);

    const activeFolderName = activeResourceFolder === 'all'
      ? 'All Files'
      : (folders.find(f => f.id === activeResourceFolder)?.name || 'Files');

    return (
      <div className={`flex flex-col md:flex-row h-full w-full overflow-hidden ${isDark ? 'bg-[#0f172a] text-slate-200' : 'bg-[#f8fafc] text-slate-800'}`}>
        {/* Left Panel: Folders */}
        <div className={`w-full md:w-64 flex-shrink-0 border-b md:border-b-0 md:border-r flex flex-col p-4 h-auto md:h-full overflow-y-auto max-h-[30vh] md:max-h-full ${isDark ? 'bg-[#0b1120] border-slate-800' : 'bg-white border-slate-200'}`}>
          <div className="flex items-center justify-between mb-4 md:mb-6 px-2">
            <h2 className="text-xs font-bold text-slate-400 uppercase tracking-widest">Folders</h2>
            <button onClick={createFolder} className="text-primary-600 hover:bg-primary-50 p-1 rounded transition-colors">
              <Plus size={16} />
            </button>
          </div>

          <div className="flex flex-row md:flex-col gap-2 md:gap-1 overflow-x-auto md:overflow-visible pb-2 md:pb-0">
            <button
              onClick={() => setActiveResourceFolder('all')}
              className={`flex-shrink-0 md:w-full flex items-center px-4 py-2 md:py-3 rounded-xl transition-all text-sm font-medium ${activeResourceFolder === 'all' ? (isDark ? 'bg-primary-900/30 text-primary-400' : 'bg-primary-50 text-primary-700') : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-50')}`}
            >
              <Globe size={18} className={`mr-2 md:mr-3 ${activeResourceFolder === 'all' ? 'text-primary-500' : 'text-slate-400'}`} />
              All
            </button>
            {folders.map(f => (
              <button
                key={f.id}
                onClick={() => setActiveResourceFolder(f.id)}
                className={`flex-shrink-0 md:w-full flex items-center px-4 py-2 md:py-3 rounded-xl transition-all text-sm font-medium group relative ${activeResourceFolder === f.id ? 'bg-primary-600 text-white shadow-lg shadow-primary-500/30' : (isDark ? 'text-slate-400 hover:bg-slate-800' : 'text-slate-600 hover:bg-slate-50')}`}
              >
                <Folder size={18} className={`mr-2 md:mr-3 ${activeResourceFolder === f.id ? 'text-white' : 'text-slate-400 group-hover:text-amber-400'}`} />
                <span className="truncate flex-1 text-left">{f.name}</span>
                {activeResourceFolder !== f.id && (
                  <Trash2 size={14} className="opacity-0 group-hover:opacity-100 text-slate-400 hover:text-red-500" onClick={(e) => deleteResource(f.id, e)} />
                )}
              </button>
            ))}
          </div>
        </div>

        {/* Right Panel: File Grid */}
        <div className={`flex-1 flex flex-col overflow-hidden ${isDark ? 'bg-[#0f172a]' : 'bg-[#f8fafc]'}`}>
          <div className={`h-auto md:h-24 py-4 md:py-0 border-b px-4 md:px-8 flex flex-col md:flex-row md:items-center justify-between gap-4 ${isDark ? 'bg-[#0a0f1d] border-slate-800' : 'bg-white border-slate-200'}`}>
            <div>
              <h2 className={`text-xl md:text-2xl font-bold ${isDark ? 'text-white' : 'text-slate-900'}`}>{activeFolderName}</h2>
              <p className="text-xs font-medium text-slate-400 uppercase tracking-wide mt-1">{activeFiles.length} Resources</p>
            </div>
            <label className="bg-gradient-to-r from-sky-500 to-blue-500 hover:from-sky-400 hover:to-blue-400 text-white px-6 py-3 rounded-xl font-semibold shadow-lg shadow-sky-500/20 cursor-pointer transition-all active:scale-95 flex items-center justify-center gap-2">
              <input type="file" multiple className="hidden" onChange={(e) => handleFileUpload(e, activeResourceFolder === 'all' ? null : activeResourceFolder)} />
              <Plus size={18} /> Upload Files
            </label>
          </div>

          <div className="p-4 md:p-8 flex-1 overflow-y-auto">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
              {activeFiles.map(file => (
                <div key={file.id} className={`p-4 rounded-xl border shadow-sm hover:shadow-md transition-shadow group relative ${isDark ? 'bg-[#1e293b] border-slate-700' : 'bg-white border-slate-100'}`}>
                  <div className="flex items-start gap-3">
                    <div className={`w-10 h-10 rounded-lg flex items-center justify-center text-primary-600 flex-shrink-0 ${isDark ? 'bg-slate-800' : 'bg-primary-50'}`}>
                      <FileText size={20} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className={`text-sm font-semibold truncate ${isDark ? 'text-slate-200' : 'text-slate-900'}`} title={file.name}>{file.name}</h3>
                      <p className="text-xs text-slate-400 mt-0.5 uppercase">{file.mimeType?.split('/')[1] || 'FILE'}</p>
                    </div>
                  </div>
                  <button
                    onClick={(e) => deleteResource(file.id, e)}
                    className="absolute top-2 right-2 p-1.5 text-slate-300 hover:text-red-500 rounded-lg hover:bg-red-50 opacity-0 group-hover:opacity-100 transition-all"
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
              {activeFiles.length === 0 && (
                <div className="col-span-full py-12 flex flex-col items-center justify-center text-slate-400 border-2 border-dashed border-slate-200 rounded-xl">
                  <FolderPlus size={48} className="mb-4 opacity-20" />
                  <p>No files in this folder yet.</p>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    );
  };

  const renderVisualizer = () => {
    if (!hasApiKey) {
      return (
        <div className={`flex flex-col items-center justify-center h-full p-12 text-center ${isDark ? 'bg-[#0f172a]' : 'bg-white'}`}>
          <div className={`w-20 h-20 rounded-full flex items-center justify-center mb-6 ${isDark ? 'bg-slate-800' : 'bg-indigo-50'}`}>
            <span className="text-4xl">🔑</span>
          </div>
          <h2 className={`text-2xl font-extrabold mb-4 ${isDark ? 'text-white' : 'text-slate-900'}`}>Paid API Key Required</h2>
          <p className="text-slate-500 mb-8 max-w-md">Veo video generation requires a billing-enabled Google Cloud project.</p>
          <button
            onClick={handleConnectKey}
            className="bg-primary-600 text-white px-10 py-4 rounded-2xl font-bold hover:bg-primary-700 shadow-lg shadow-primary-600/20 transition-all active:scale-95"
          >
            Connect Paid Key
          </button>
        </div>
      );
    }

    const folders = resources.filter(r => r.type === 'folder');

    return (
      <div className={`p-4 md:p-10 w-full h-full flex flex-col overflow-y-auto ${isDark ? 'bg-[#0f172a]' : 'bg-slate-100'}`}>
        <div className="w-full max-w-7xl mx-auto flex-1 flex flex-col pb-10">

          {/* Header Card */}
          <div className={`rounded-[2.5rem] p-6 lg:p-8 mb-6 shadow-xl border flex flex-col gap-6 shrink-0 ${isDark ? 'bg-[#1e293b] border-slate-700' : 'bg-white border-slate-100'}`}>
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div>
                <h2 className={`text-2xl font-extrabold ${isDark ? 'text-white' : 'text-slate-900'}`}>Concept Visualizer</h2>
                <p className="text-slate-500 text-xs font-medium uppercase tracking-widest mt-1">Explain Anything with AI</p>
              </div>
              <div className={`flex items-center gap-3 p-2 rounded-2xl border ${isDark ? 'bg-slate-800 border-slate-700' : 'bg-slate-50 border-slate-100'}`}>
                <span className="text-[10px] font-bold text-slate-400 uppercase tracking-widest pl-2">Context Source:</span>
                <select
                  value={visualizerContextFolder}
                  onChange={(e) => setVisualizerContextFolder(e.target.value)}
                  className={`border text-xs font-bold px-4 py-2 rounded-xl focus:ring-2 focus:ring-primary-500 outline-none ${isDark ? 'bg-[#1e293b] border-slate-600 text-white' : 'bg-white border-slate-200 text-slate-800'}`}
                >
                  <option value="all">🌐 Full Library (Optional)</option>
                  {folders.map(f => <option key={f.id} value={f.id}>📂 {f.name}</option>)}
                </select>
              </div>
            </div>

            <div className="flex flex-col lg:flex-row gap-4">
              <input
                className={`flex-1 border rounded-2xl px-5 py-5 focus:ring-2 focus:ring-primary-500 outline-none transition-all text-sm font-medium ${isDark ? 'bg-slate-800 border-slate-700 text-white placeholder-slate-500' : 'bg-slate-50 border-slate-200 text-slate-900 placeholder-slate-400'}`}
                placeholder="E.g., How does a jet engine generate thrust?"
                value={visualizerInput}
                onChange={(e) => setVisualizerInput(e.target.value)}
                onKeyDown={(e) => e.key === 'Enter' && handleVisualizerSubmit()}
              />
              <button
                onClick={handleVisualizerSubmit}
                disabled={!visualizerInput || (visualizerState !== 'idle' && visualizerState !== 'complete')}
                className={`px-10 py-4 rounded-2xl font-bold shadow-xl transition-all disabled:opacity-50 active:scale-95 flex items-center justify-center gap-2 ${isDark ? 'bg-white text-slate-900 hover:bg-slate-200' : 'bg-slate-900 text-white hover:bg-primary-600'}`}
              >
                {visualizerState === 'idle' || visualizerState === 'complete' ? 'Explain & Visualize' : (
                  <>
                    <div className={`w-4 h-4 border-2 border-t-transparent rounded-full animate-spin ${isDark ? 'border-slate-900' : 'border-white'}`}></div>
                    {visualizerState === 'analyzing' && 'Analyzing...'}
                    {visualizerState === 'generating' && 'Rendering...'}
                    {visualizerState === 'downloading' && 'Finalizing...'}
                  </>
                )}
              </button>
            </div>
          </div>

          {/* Main Content Grid */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 flex-1 min-h-0">

            {/* Left Panel: Expert Explanation */}
            <div className={`rounded-[2.5rem] border shadow-lg overflow-hidden flex flex-col p-8 lg:p-10 h-[500px] lg:h-auto ${isDark ? 'bg-[#1e293b] border-slate-700' : 'bg-white border-slate-100'}`}>
              <h3 className="text-[10px] font-bold text-slate-400 uppercase tracking-[0.2em] mb-6">Expert Explanation</h3>

              <div className="flex-1 overflow-y-auto max-w-none pr-4 custom-scrollbar">
                {explanation ? (
                  <div className={`prose max-w-none animate-in fade-in slide-in-from-bottom-4 duration-500 ${isDark ? 'prose-invert' : 'prose-slate'}`}>
                    {/* Display text as simple paragraphs since it is a script now */}
                    <p className="text-lg leading-relaxed">{explanation}</p>
                  </div>
                ) : (
                  <div className="h-full flex flex-col items-center justify-center text-slate-300">
                    <span className="text-7xl mb-4 opacity-20">📖</span>
                    <p className="font-bold uppercase tracking-widest text-xs opacity-60">Waiting for a concept...</p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Panel: Cinematic Visualization */}
            <div className={`rounded-[2.5rem] border relative flex items-center justify-center overflow-hidden shadow-2xl h-[500px] lg:h-auto ${isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-900 border-slate-800'}`}>
              {videoUrl ? (
                <div className="relative w-full h-full">
                  <video
                    src={videoUrl}
                    className="w-full h-full object-contain bg-black"
                    controls
                    playsInline
                  />
                </div>
              ) : (
                <div className="text-center p-12">
                  <span className="text-7xl block mb-6 opacity-10">🎬</span>
                  <p className="font-bold text-slate-600 uppercase tracking-widest text-xs">Cinematic visualization will appear here</p>
                  {(visualizerState === 'generating' || visualizerState === 'downloading') && (
                    <div className="mt-8 flex flex-col items-center">
                      <div className="w-12 h-12 border-4 border-primary-500 border-t-transparent rounded-full animate-spin mb-4"></div>
                      <p className="text-primary-500 font-bold animate-pulse tracking-widest uppercase text-[10px]">
                        {visualizerState === 'generating' ? 'Dreaming up visuals (Veo HQ takes ~1-2 mins)...' : 'Downloading Final Video...'}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Status Overlay during initial text analysis */}
              {visualizerState === 'analyzing' && (
                <div className="absolute top-6 left-6 bg-primary-600 text-white px-4 py-2 rounded-full text-[10px] font-bold flex items-center gap-2 shadow-lg animate-bounce">
                  <div className="w-2 h-2 bg-white rounded-full animate-ping"></div>
                  Writing Script & Prompts...
                </div>
              )}
            </div>

          </div>

          <div className="mt-6 text-center">
            <p className="text-xs text-slate-500">
              Note: Using Google Veo 3.1 HQ Model.
              <a href="https://ai.google.dev/gemini-api/docs/billing" target="_blank" rel="noreferrer" className="underline ml-1 hover:text-slate-400">Billing Info</a>
            </p>
          </div>

        </div>
      </div>
    );
  };

  return (
    <div className={`flex h-screen font-sans overflow-hidden ${isDark ? 'bg-[#0f172a] text-slate-200' : 'bg-white text-slate-800'}`}>
      <Sidebar
        currentView={currentView}
        onChangeView={setCurrentView}
        isOpen={sidebarOpen}
        onClose={() => setSidebarOpen(false)}
        sessions={sessions}
        currentSessionId={currentSessionId}
        onSelectSession={handleSelectSession}
        onNewChat={() => handleNewChat(true)}
        onDeleteSession={handleDeleteSession}
        theme={theme}
        toggleTheme={toggleTheme}
        studentLevel={studentLevel}
        onSetStudentLevel={setStudentLevel}
      />

      <div className="flex-1 flex flex-col h-full relative w-full">
        {/* Mobile Header */}
        <div className={`md:hidden h-16 border-b flex items-center px-4 justify-between ${isDark ? 'bg-[#0f172a] border-slate-800' : 'bg-white border-slate-200'}`}>
          <span className="font-bold">AI Professor</span>
          <button onClick={() => setSidebarOpen(true)} className="p-2 text-slate-400">
            <Menu />
          </button>
        </div>

        <main className="flex-1 overflow-hidden flex flex-col">
          {currentView === AppView.LECTURE_HALL && renderLectureHall()}
          {currentView === AppView.ADMIN_HUB && renderLectureHall()}
          {currentView === AppView.RESOURCE && renderResources()}
          {currentView === AppView.EXAM_CENTER && renderExamCenter()}
          {currentView === AppView.VISUALIZER && renderVisualizer()}
          {currentView === AppView.LIVE_SEMINAR && renderLectureHall()}
        </main>
      </div>
    </div>
  );
};

export default App;