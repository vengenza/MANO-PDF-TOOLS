import React, { useState } from 'react';
import { Tool, AppView } from './types';
import Navbar from './components/Navbar';
import HomePage from './components/HomePage';
import ToolPage from './components/ToolPage';
import { Locale, locales } from './i18n';

const App: React.FC = () => {
  const [view, setView] = useState<AppView>('home');
  const [selectedTool, setSelectedTool] = useState<Tool | null>(null);
  const [locale, setLocale] = useState<Locale>('fr');
  const dir = locales.find((item) => item.code === locale)?.dir || 'ltr';

  const handleToolSelect = (tool: Tool) => {
    setSelectedTool(tool);
    setView('tool');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleHome = () => {
    setView('home');
    setSelectedTool(null);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen font-sans bg-gray-50" dir={dir}>
      <Navbar locale={locale} setLocale={setLocale} onToolSelect={handleToolSelect} onHome={handleHome} />
      {view === 'home' ? (
        <HomePage locale={locale} setLocale={setLocale} onToolSelect={handleToolSelect} />
      ) : selectedTool ? (
        <ToolPage locale={locale} tool={selectedTool} onBack={handleHome} />
      ) : null}
    </div>
  );
};

export default App;
