import React, { useState, useRef, useEffect } from 'react';
import { Paperclip, X, ArrowRight, Mic, Square } from 'lucide-react';
import { Button } from './Button';
import { Attachment } from '../types';

interface ChatInputProps {
  onSend: (message: string, attachments: Attachment[]) => void;
  isLoading: boolean;
  disabled?: boolean;
  placeholder?: string;
  allowAttachments?: boolean;
  theme: 'light' | 'dark';
}

export const ChatInput: React.FC<ChatInputProps> = ({ 
  onSend, 
  isLoading, 
  disabled, 
  placeholder = "Ask a question...",
  allowAttachments = true,
  theme
}) => {
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [isListening, setIsListening] = useState(false);
  const [speechSupported, setSpeechSupported] = useState(false);
  
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const recognitionRef = useRef<any>(null);

  const isDark = theme === 'dark';

  useEffect(() => {
    // Initialize Speech Recognition
    if (typeof window !== 'undefined') {
      const SpeechRecognition = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
      if (SpeechRecognition) {
        setSpeechSupported(true);
        recognitionRef.current = new SpeechRecognition();
        recognitionRef.current.continuous = true;
        recognitionRef.current.interimResults = true;
        
        // This defaults to the user's navigator language, supporting different languages automatically
        // based on the user's system settings.
        recognitionRef.current.lang = navigator.language || 'en-US';

        recognitionRef.current.onresult = (event: any) => {
          let finalTranscript = '';
          for (let i = event.resultIndex; i < event.results.length; ++i) {
            if (event.results[i].isFinal) {
              finalTranscript += event.results[i][0].transcript;
            }
          }

          if (finalTranscript) {
            setInput(prev => {
              const prefix = prev.length > 0 && !prev.endsWith(' ') ? ' ' : '';
              return prev + prefix + finalTranscript;
            });
          }
        };

        recognitionRef.current.onerror = (event: any) => {
          console.error("Speech recognition error", event.error);
          setIsListening(false);
        };
        
        recognitionRef.current.onend = () => {
             // If it stops naturally, update state. 
             // Note: continuous=true tries to keep going, but network/silence might stop it.
             if (isListening) {
                 // optionally restart here if we want "always on" logic, 
                 // but for UX it's better to let it stop and have user toggle again if needed.
                 setIsListening(false);
             }
        };
      }
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (textareaRef.current) {
      textareaRef.current.style.height = 'auto';
      textareaRef.current.style.height = `${Math.min(textareaRef.current.scrollHeight, 200)}px`;
    }
  }, [input]);

  const toggleListening = (e: React.MouseEvent) => {
    e.preventDefault();
    if (!recognitionRef.current) return;

    if (isListening) {
      recognitionRef.current.stop();
      setIsListening(false);
    } else {
      try {
        recognitionRef.current.start();
        setIsListening(true);
      } catch (err) {
        console.error(err);
        setIsListening(false);
      }
    }
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    if ((!input.trim() && attachments.length === 0) || isLoading) return;
    
    // Stop listening when sending
    if (isListening && recognitionRef.current) {
        recognitionRef.current.stop();
        setIsListening(false);
    }

    onSend(input, attachments);
    setInput('');
    setAttachments([]);
    if (textareaRef.current) textareaRef.current.style.height = 'auto';
  };

  const handleKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      handleSubmit();
    }
  };

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      // Cast Array.from result to File[] to ensure TS knows they are File objects
      const files = Array.from(e.target.files) as File[];
      const newAttachments: Attachment[] = [];

      for (const file of files) {
        try {
          const base64 = await fileToBase64(file);
          // remove data url prefix for API
          const data = base64.split(',')[1];
          newAttachments.push({
            name: file.name,
            mimeType: file.type,
            data: data
          });
        } catch (error) {
          console.error("Error reading file:", error);
        }
      }
      setAttachments(prev => [...prev, ...newAttachments]);
      // Reset input
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const removeAttachment = (index: number) => {
    setAttachments(prev => prev.filter((_, i) => i !== index));
  };

  const fileToBase64 = (file: File): Promise<string> => {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = error => reject(error);
    });
  };

  const bgClass = isDark ? 'bg-[#0f172a]' : 'bg-[#f8fafc]';
  const borderClass = isDark ? 'border-slate-800' : 'border-slate-200';
  const inputContainerBg = isDark ? 'bg-[#111827]' : 'bg-white';
  const inputContainerBorder = isDark ? 'border-slate-700/80' : 'border-slate-200';
  const textColor = isDark ? 'text-slate-200' : 'text-slate-800';
  const placeholderColor = isDark ? 'placeholder-slate-500' : 'placeholder-slate-400';
  const hasContent = input.trim() || attachments.length > 0;

  return (
    <div className={`w-full ${bgClass} px-4 pb-4 pt-2 border-t ${borderClass}`}>
      <div className="max-w-4xl mx-auto relative">
        {attachments.length > 0 && (
          <div className="flex gap-2 mb-2 overflow-x-auto pb-2">
            {attachments.map((att, i) => (
              <div key={i} className={`flex items-center gap-2 text-xs px-3 py-1.5 rounded-full border ${isDark ? 'bg-violet-500/10 text-violet-300 border-violet-500/25' : 'bg-violet-50 text-violet-700 border-violet-200'}`}>
                <Paperclip size={11} className="flex-shrink-0" />
                <span className="truncate max-w-[150px]">{att.name}</span>
                <button onClick={() => removeAttachment(i)} className="hover:text-red-400 flex-shrink-0">
                  <X size={12} />
                </button>
              </div>
            ))}
          </div>
        )}

        <form onSubmit={handleSubmit} className={`relative flex items-end gap-2 ${inputContainerBg} rounded-2xl border ${inputContainerBorder} p-1.5 transition-all duration-200 focus-within:border-violet-500/60 focus-within:ring-2 focus-within:ring-violet-500/20 shadow-lg ${isDark ? 'shadow-black/30' : 'shadow-slate-200/80'}`}>
          {allowAttachments && (
            <div className="pb-1 pl-1">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className={`p-2.5 rounded-xl transition-all ${isDark ? 'text-slate-500 hover:text-violet-400 hover:bg-violet-500/10' : 'text-slate-400 hover:text-violet-600 hover:bg-violet-50'}`}
                disabled={isLoading || disabled}
              >
                <Paperclip size={18} />
              </button>
              <input
                type="file"
                ref={fileInputRef}
                className="hidden"
                multiple
                onChange={handleFileSelect}
                accept=".pdf,.doc,.docx,.txt,.jpg,.jpeg,.png"
              />
            </div>
          )}

          <textarea
            ref={textareaRef}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder={isListening ? "🎙 Listening..." : placeholder}
            className={`w-full bg-transparent ${textColor} ${placeholderColor} resize-none border-none focus:ring-0 py-3 px-2 min-h-[52px] max-h-[200px] overflow-y-auto scrollbar-hide text-sm md:text-base`}
            rows={1}
            disabled={disabled}
          />

          <div className="pb-1 pr-1 flex gap-1.5">
            {speechSupported && (
              <button
                type="button"
                onClick={toggleListening}
                className={`p-2.5 rounded-xl transition-all ${
                  isListening
                    ? 'bg-red-500/15 text-red-400 ring-1 ring-red-500/30 animate-pulse'
                    : (isDark ? 'text-slate-500 hover:text-rose-400 hover:bg-rose-500/10' : 'text-slate-400 hover:text-rose-600 hover:bg-rose-50')
                }`}
                disabled={isLoading || disabled}
                title="Voice Input"
              >
                {isListening ? <Square size={18} fill="currentColor" /> : <Mic size={18} />}
              </button>
            )}

            <Button
              type="submit"
              disabled={!hasContent || disabled || isLoading}
              className={`!p-2.5 rounded-xl transition-all shadow-md ${
                hasContent && !isLoading
                  ? 'bg-gradient-to-r from-violet-600 to-indigo-600 text-white hover:from-violet-500 hover:to-indigo-500 shadow-indigo-500/30 hover:shadow-indigo-500/50 hover:scale-105 active:scale-95'
                  : (isDark ? 'bg-slate-800 text-slate-600' : 'bg-slate-100 text-slate-400')
              }`}
            >
              {isLoading
                ? <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                : <ArrowRight size={20} />
              }
            </Button>
          </div>
        </form>
      </div>
    </div>
  );
};