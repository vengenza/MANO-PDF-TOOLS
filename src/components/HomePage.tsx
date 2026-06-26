import React, { useState } from 'react';
import { Tool } from '../types';
import { tools, categories } from '../toolsData';
import { getText, getToolText, Locale } from '../i18n';
import { isToolDisabledBecauseServerMissing } from '../toolAvailability';

interface HomePageProps {
  locale: Locale;
  setLocale: (value: Locale) => void;
  onToolSelect: (tool: Tool) => void;
}

const HomePage: React.FC<HomePageProps> = ({ locale, setLocale, onToolSelect }) => {
  const [activeCategory, setActiveCategory] = useState('all');
  const [search, setSearch] = useState('');
  const tr = (fr: string, en: string, ar?: string) => (locale === 'en' ? en : locale === 'ar' ? (ar ?? fr) : fr);
  const filtered = tools.filter((t) => {
    const localizedTool = getToolText(locale, t);
    const matchCat = activeCategory === 'all' || t.category === activeCategory;
    const matchSearch =
      localizedTool.name.toLowerCase().includes(search.toLowerCase()) ||
      localizedTool.description.toLowerCase().includes(search.toLowerCase());
    return matchCat && matchSearch;
  });

  return (
    <div className="min-h-screen bg-gray-50">
      {/* Hero */}
      <section className="bg-gradient-to-br from-red-600 via-red-500 to-orange-500 text-white py-16 px-4">
        <div className="max-w-4xl mx-auto text-center">
          <div className="mb-6 flex justify-center">
            <div className="inline-flex items-center gap-1 rounded-full bg-white/15 p-1 backdrop-blur border border-white/25">
              {([
                { code: 'fr' as const, label: 'FR' },
                { code: 'en' as const, label: 'EN' },
              ]).map((lang) => (
                <button
                  key={lang.code}
                  onClick={() => setLocale(lang.code)}
                  className={`px-4 py-1.5 rounded-full text-xs font-bold tracking-wide transition-colors ${
                    locale === lang.code
                      ? 'bg-white text-red-600 shadow'
                      : 'text-white/90 hover:bg-white/20'
                  }`}
                  aria-label={`${tr('Choisir la langue', 'Choose language')} ${lang.label}`}
                >
                  {lang.label}
                </button>
              ))}
            </div>
          </div>
          <h1 className="text-4xl sm:text-5xl font-extrabold mb-4 leading-tight">
            {getText(locale, 'heroTitlePart1')}<br className="hidden sm:block" /> {getText(locale, 'heroTitlePart2')}
          </h1>
          <p className="text-red-100 text-lg sm:text-xl max-w-2xl mx-auto mb-8">
            {getText(locale, 'heroSubtitle')}
          </p>

          {/* Search */}
          <div className="relative max-w-md mx-auto">
            <svg className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-gray-400" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-4.35-4.35M17 11A6 6 0 1 1 5 11a6 6 0 0 1 12 0z" />
            </svg>
            <input
              type="text"
              placeholder={getText(locale, 'searchPlaceholder')}
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              className="w-full pl-12 pr-4 py-3 rounded-xl text-gray-800 text-sm focus:outline-none focus:ring-2 focus:ring-white shadow-lg"
            />
          </div>
        </div>
      </section>

      {/* Stats bar */}
      <div className="bg-white border-b border-gray-200">
        <div className="max-w-7xl mx-auto px-4 py-3 flex flex-wrap justify-center gap-6 text-sm text-gray-600">
          {getText(locale, 'stats').map((s: { icon: string; text: string }) => (
            <div key={s.text} className="flex items-center gap-1.5 font-medium">
              <span>{s.icon}</span>
              <span>{s.text}</span>
            </div>
          ))}
        </div>
      </div>

      {/* Category Filter */}
      <div className="sticky top-14 bg-white border-b border-gray-200 z-30 shadow-sm">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex gap-1 overflow-x-auto py-2 scrollbar-hide">
            {categories.map((cat) => (
              <button
                key={cat.id}
                onClick={() => setActiveCategory(cat.id)}
                className={`px-4 py-1.5 rounded-full text-sm font-medium whitespace-nowrap transition-colors ${
                  activeCategory === cat.id
                    ? 'bg-red-600 text-white'
                    : 'text-gray-600 hover:bg-gray-100'
                }`}
              >
                {(getText(locale, 'categories') as Record<string, string>)[cat.id] ?? cat.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Tools Grid */}
      <main className="max-w-7xl mx-auto px-4 py-10">
        {filtered.length === 0 ? (
          <div className="text-center py-20 text-gray-400">
            <div className="text-5xl mb-4">🔍</div>
            <p className="text-lg">{getText(locale, 'noToolFound')} "{search}"</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
            {filtered.map((tool) => (
              (() => {
                const localizedTool = getToolText(locale, tool);
                return (
              <button
                key={tool.id}
                onClick={() => onToolSelect(tool)}
                className={`group flex flex-col items-center text-center p-6 rounded-2xl border-2 ${tool.bgColor} ${tool.borderColor} hover:shadow-lg hover:-translate-y-1 transition-all duration-200 cursor-pointer`}
              >
                <div className="text-4xl mb-3 group-hover:scale-110 transition-transform duration-200">
                  {tool.icon}
                </div>
                <div className="flex items-center gap-2">
                  <h3 className={`font-bold text-sm mb-1 ${tool.color}`}>{localizedTool.name}</h3>
                  {isToolDisabledBecauseServerMissing(tool) && (
                    <span className="text-[10px] uppercase tracking-[.18em] bg-yellow-100 text-yellow-800 rounded-full px-2 py-0.5">
                      {getText(locale, 'toolNewBadge')}
                    </span>
                  )}
                </div>
                <p className="text-xs text-gray-500 leading-relaxed">{localizedTool.description}</p>
              </button>
                );
              })()
            ))}
          </div>
        )}

        {/* Visual explanation for image background removal */}
        <div className="mt-16 bg-gradient-to-r from-fuchsia-50 to-purple-50 rounded-3xl border border-fuchsia-200 p-6 sm:p-8 shadow-sm">
          <div className="grid grid-cols-1 lg:grid-cols-[1.1fr_0.9fr] gap-8 items-center">
            <div>
              <div className="inline-flex items-center gap-2 rounded-full bg-white px-3 py-1 text-sm font-semibold text-fuchsia-700 shadow-sm">
                <span>🖼️</span>
                <span>{tr('Nouveau', 'New', 'جديد')}</span>
              </div>
              <h2 className="text-2xl font-bold text-gray-800 mt-4">{getText(locale, 'visualTitle')}</h2>
              <p className="text-gray-600 mt-3 leading-relaxed">
                {getText(locale, 'visualDescription')}
              </p>
              <div className="mt-5 flex flex-wrap gap-3">
                <button
                  onClick={() => onToolSelect(tools.find((tool) => tool.id === 'remove-background')!)}
                  className="px-5 py-2.5 rounded-xl bg-red-600 text-white font-semibold shadow-sm hover:bg-red-700 transition-colors"
                >
                  {getText(locale, 'visualButton')}
                </button>
                <div className="px-4 py-2.5 rounded-xl border border-gray-200 bg-white text-sm text-gray-600">
                  ✅ {getText(locale, 'visualBadge')}
                </div>
              </div>
            </div>
            <div className="rounded-2xl border border-white/70 bg-white p-4 shadow-sm">
              <div className="grid grid-cols-3 gap-3 text-center text-sm text-gray-600">
                <div className="rounded-xl bg-red-50 p-3">
                  <div className="text-3xl mb-2">📤</div>
                  <p className="font-semibold text-gray-700">{getText(locale, 'steps')[0].label}</p>
                </div>
                <div className="rounded-xl bg-orange-50 p-3">
                  <div className="text-3xl mb-2">🧠</div>
                  <p className="font-semibold text-gray-700">{getText(locale, 'steps')[1].label}</p>
                </div>
                <div className="rounded-xl bg-green-50 p-3">
                  <div className="text-3xl mb-2">⬇️</div>
                  <p className="font-semibold text-gray-700">{getText(locale, 'steps')[2].label}</p>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Info Section */}
        <div className="mt-20 grid grid-cols-1 md:grid-cols-3 gap-8">
          {getText(locale, 'infoCards').map((item: { title: string; desc: string }) => (
            <div key={item.title} className="bg-white rounded-2xl p-6 border border-gray-200 shadow-sm text-center">
              <div className="text-4xl mb-4">{item.icon}</div>
              <h3 className="font-bold text-gray-800 mb-2">{item.title}</h3>
              <p className="text-gray-500 text-sm leading-relaxed">{item.desc}</p>
            </div>
          ))}
        </div>

        {/* How it works */}
        <div className="mt-16 bg-white rounded-2xl border border-gray-200 shadow-sm p-8">
          <h2 className="text-2xl font-bold text-center text-gray-800 mb-8">{getText(locale, 'howTitle')}</h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            {getText(locale, 'howSteps').map((s: { title: string; desc: string }, index: number) => (
              <div key={s.title} className="flex flex-col items-center text-center">
                <div className="w-12 h-12 rounded-full bg-red-100 text-red-600 font-bold text-lg flex items-center justify-center mb-3">
                  {index + 1}
                </div>
                <div className="text-3xl mb-2">{['📁','📤','⬇️'][index]}</div>
                <h3 className="font-semibold text-gray-800 mb-1">{s.title}</h3>
                <p className="text-sm text-gray-500">{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </main>

      {/* Footer */}
      <footer className="bg-gray-900 text-gray-400 py-10 mt-16">
        <div className="max-w-7xl mx-auto px-4">
          <div className="flex flex-col md:flex-row items-center justify-between gap-4">
            <div className="flex items-center gap-2 text-white font-bold text-lg">
              <span className="text-2xl">📄</span>
              <span>MANO <span className="text-red-400">PDF TOOLS</span></span>
            </div>
            <p className="text-sm">© {new Date().getFullYear()} MANO PDF TOOLS - {tr('Tous droits réservés', 'All rights reserved', 'جميع الحقوق محفوظة')}</p>
            <div className="flex gap-4 text-sm">
              <a href="#" className="hover:text-white transition-colors">{getText(locale, 'footerPrivacy')}</a>
              <a href="#" className="hover:text-white transition-colors">{getText(locale, 'footerTerms')}</a>
              <a href="#" className="hover:text-white transition-colors">{getText(locale, 'footerContact')}</a>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default HomePage;
