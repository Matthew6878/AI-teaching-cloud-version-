import React from 'react';
import { Message, Role } from '../types';
import { MarkdownRenderer } from '../utils/markdownUtils';
import { User, Sparkles, Paperclip } from 'lucide-react';

interface ChatMessageProps {
  message: Message;
  theme: 'light' | 'dark';
}

export const ChatMessage: React.FC<ChatMessageProps> = ({ message, theme }) => {
  const isUser = message.role === Role.USER;
  const isDark = theme === 'dark';

  if (isUser) {
    return (
      <div className={`w-full flex justify-end py-3 px-4 md:px-8 ${isDark ? 'border-b border-white/5' : 'border-b border-slate-100'}`}>
        <div className="max-w-[78%] flex flex-col items-end gap-1.5">
          {/* Attachments */}
          {message.attachments && message.attachments.length > 0 && (
            <div className="flex flex-wrap gap-1.5 justify-end">
              {message.attachments.map((att, i) => (
                <div key={i} className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs bg-indigo-500/15 border border-indigo-500/25 text-indigo-300">
                  <Paperclip size={11} />
                  <span className="truncate max-w-[140px]">{att.name}</span>
                </div>
              ))}
            </div>
          )}
          {/* Bubble */}
          <div className="bg-gradient-to-br from-violet-600 to-indigo-600 text-white px-4 py-3 rounded-2xl rounded-tr-sm shadow-lg shadow-indigo-900/30 text-sm leading-relaxed">
            <p className="whitespace-pre-wrap">{message.content}</p>
          </div>
          {/* Label */}
          <div className="flex items-center gap-1.5 pr-0.5">
            <span className="text-[10px] text-slate-500 font-medium">You</span>
            <div className="w-5 h-5 rounded-full bg-gradient-to-br from-violet-500 to-indigo-600 flex items-center justify-center shadow-sm">
              <User size={10} className="text-white" />
            </div>
          </div>
        </div>
      </div>
    );
  }

  // AI message
  return (
    <div className={`w-full py-5 px-4 md:px-8 ${isDark ? 'border-b border-white/5' : 'border-b border-slate-100'}`}>
      <div className="max-w-3xl mx-auto flex gap-4">
        {/* Avatar */}
        <div className="flex-shrink-0 flex flex-col items-center gap-1.5">
          <div className="w-8 h-8 rounded-xl flex items-center justify-center bg-gradient-to-br from-violet-500 to-indigo-600 shadow-md shadow-indigo-900/30">
            <Sparkles size={14} className="text-white" />
          </div>
        </div>
        {/* Content */}
        <div className="flex-1 min-w-0">
          <div className="text-xs font-bold mb-2 bg-gradient-to-r from-violet-400 to-indigo-400 bg-clip-text text-transparent">
            AI Professor
          </div>
          <div className={`prose max-w-none text-sm leading-relaxed ${isDark ? 'prose-invert text-slate-200' : 'prose-slate text-slate-800'}`}>
            <MarkdownRenderer content={message.content} variant={theme} />
            {message.isStreaming && (
              <span className="inline-block w-1.5 h-4 ml-0.5 align-middle rounded-sm bg-gradient-to-b from-violet-400 to-indigo-500 animate-pulse" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
