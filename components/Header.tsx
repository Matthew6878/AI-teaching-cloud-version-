import React from 'react';
import { GraduationCap, BookOpen, Menu } from 'lucide-react';

export const Header: React.FC = () => {
  return (
    <header className="sticky top-0 z-20 w-full bg-[#0f172a]/80 backdrop-blur-md border-b border-slate-800">
      <div className="max-w-3xl mx-auto px-4 h-16 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="bg-primary-600/10 p-2 rounded-lg">
            <GraduationCap className="text-primary-400" size={24} />
          </div>
          <div>
            <h1 className="font-bold text-slate-100 text-lg leading-tight tracking-tight">AI Professor</h1>
            <p className="text-xs text-slate-500 font-medium">AI Lecturer & Tutor</p>
          </div>
        </div>

        <div className="flex items-center gap-3">
          <button className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors hidden sm:block">
            <BookOpen size={20} />
          </button>
          <div className="w-px h-6 bg-slate-800 hidden sm:block"></div>
          <button className="p-2 text-slate-400 hover:text-slate-200 hover:bg-slate-800 rounded-lg transition-colors">
            <Menu size={20} />
          </button>
        </div>
      </div>
    </header>
  );
};