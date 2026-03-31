import React from 'react';

// A lightweight markdown renderer component for the chat
// This avoids heavy dependencies like react-markdown for this specific demo constraint
// while still providing nice formatting for code, lists, and bold text.

interface MarkdownProps {
  content: string;
  variant?: 'dark' | 'light';
}

export const MarkdownRenderer: React.FC<MarkdownProps> = ({ content, variant = 'dark' }) => {
  if (!content) return null;

  // Split by code blocks first
  const parts = content.split(/(```[\s\S]*?```)/g);
  
  const textColor = variant === 'dark' ? 'text-slate-200' : 'text-slate-900';
  const headerColor = variant === 'dark' ? 'text-slate-100' : 'text-slate-900';

  return (
    <div className={`space-y-3 text-sm md:text-base leading-relaxed break-words ${textColor}`}>
      {parts.map((part, index) => {
        if (part.startsWith('```')) {
          // Code block
          const match = part.match(/```(\w+)?\n([\s\S]*?)```/);
          const language = match ? match[1] : '';
          const code = match ? match[2] : part.replace(/```/g, '');
          
          const containerClass = variant === 'dark' 
             ? "rounded-lg overflow-hidden my-4 border border-slate-700 bg-[#0d1117]"
             : "rounded-lg overflow-hidden my-4 border border-slate-200 bg-slate-50";
             
          const headerClass = variant === 'dark'
             ? "bg-slate-800 px-4 py-1 text-xs text-slate-400 font-mono border-b border-slate-700"
             : "bg-slate-200 px-4 py-1 text-xs text-slate-600 font-mono border-b border-slate-300";

          const codeClass = variant === 'dark'
             ? "p-4 overflow-x-auto text-slate-300 font-mono text-sm"
             : "p-4 overflow-x-auto text-slate-800 font-mono text-sm";

          return (
            <div key={index} className={containerClass}>
              {language && (
                <div className={headerClass}>
                  {language}
                </div>
              )}
              <pre className={codeClass}>
                <code>{code}</code>
              </pre>
            </div>
          );
        } else {
          // Regular text processing
          // Handle paragraphs
          const paragraphs = part.split(/\n\n+/);
          return (
            <React.Fragment key={index}>
              {paragraphs.map((para, pIndex) => {
                if (!para.trim()) return null;

                // Handle Horizontal Rule
                if (para.match(/^[\*\-]{3,}$/)) {
                    return <hr key={pIndex} className={`my-6 border-t ${variant === 'dark' ? 'border-slate-700' : 'border-slate-200'}`} />;
                }

                // Handle lists
                if (para.match(/^[\*\-]\s/m) || para.match(/^\d+\.\s/m)) {
                   const lines = para.split('\n');
                   const listItems = lines.map((line, lIndex) => {
                      const listMatch = line.match(/^([\*\-]|\d+\.)\s+(.*)/);
                      if (listMatch) {
                        return (
                          <li key={lIndex} className="ml-4 pl-1 marker:text-primary-400">
                             <InlineText text={listMatch[2]} variant={variant} />
                          </li>
                        );
                      }
                      return <div key={lIndex}><InlineText text={line} variant={variant} /></div>;
                   });
                   return <ul key={pIndex} className="list-disc ml-4 space-y-1">{listItems}</ul>;
                }

                // Handle headers
                if (para.startsWith('#')) {
                   const headerLevel = para.match(/^#+/)?.[0].length || 1;
                   const text = para.replace(/^#+\s/, '');
                   const Tag = `h${Math.min(headerLevel + 2, 6)}` as React.ElementType; // h1 -> h3 visually
                   return <Tag key={pIndex} className={`font-bold mt-4 mb-2 text-lg ${headerColor}`}><InlineText text={text} variant={variant} /></Tag>
                }

                return (
                  <p key={pIndex} className="mb-2 last:mb-0">
                    <InlineText text={para} variant={variant} />
                  </p>
                );
              })}
            </React.Fragment>
          );
        }
      })}
    </div>
  );
};

// Helper for inline styles (bold, italic, code)
const InlineText: React.FC<{ text: string, variant: 'dark' | 'light' }> = ({ text, variant }) => {
  // Simple parser for **bold**, *italic*, `code`
  // We use a regex to tokenise
  const parts = text.split(/(\*\*.*?\*\*|`.*?`|\*.*?\*)/g);
  
  const boldClass = variant === 'dark' ? "font-semibold text-primary-200" : "font-semibold text-primary-600";
  const codeClass = variant === 'dark' 
      ? "bg-slate-700/50 px-1.5 py-0.5 rounded text-primary-300 font-mono text-sm"
      : "bg-slate-100 px-1.5 py-0.5 rounded text-primary-700 font-mono text-sm border border-slate-200";
  const italicClass = variant === 'dark' ? "text-slate-300 italic" : "text-slate-600 italic";

  return (
    <>
      {parts.map((part, i) => {
        if (part.startsWith('**') && part.endsWith('**')) {
          return <strong key={i} className={boldClass}>{part.slice(2, -2)}</strong>;
        }
        if (part.startsWith('`') && part.endsWith('`')) {
          return <code key={i} className={codeClass}>{part.slice(1, -1)}</code>;
        }
        if (part.startsWith('*') && part.endsWith('*')) {
          return <em key={i} className={italicClass}>{part.slice(1, -1)}</em>;
        }
        return part;
      })}
    </>
  );
};