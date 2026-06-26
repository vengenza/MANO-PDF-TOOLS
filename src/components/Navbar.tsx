import React, { useState } from 'react';
import { Tool } from '../types';
import { getText, getToolText, Locale, locales } from '../i18n';
import { tools } from '../toolsData';

interface NavbarProps {
  locale: Locale;
  setLocale: (value: Locale) => void;
  onToolSelect: (tool: Tool) => void;
  onHome: () => void;
}

const Navbar: React.FC<NavbarProps> = ({ locale, setLocale, onToolSelect, onHome }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const [activeDropdown, setActiveDropdown] = useState<string | null>(null);
  const tr = (fr: string, en: string, ar?: string) => (locale === 'en' ? en : locale === 'ar' ? (ar ?? fr) : fr);
  const menuGroups = [
    {
      label: getText(locale, 'categories').organize,
      items: tools.filter((t) => t.category === 'organize'),
    },
    {
      label: getText(locale, 'categories')['convert-from'],
      items: tools.filter((t) => t.category === 'convert-from'),
    },
    {
      label: getText(locale, 'categories')['convert-to'],
      items: tools.filter((t) => t.category === 'convert-to'),
    },
    {
      label: getText(locale, 'categories').edit,
      items: tools.filter((t) => t.category === 'edit'),
    },
    {
      label: getText(locale, 'categories').security,
      items: tools.filter((t) => t.category === 'security'),
    },
  ];

  return (
    <header className="bg-white border-b border-gray-200 sticky top-0 z-50 shadow-sm">
      <div className="max-w-7xl mx-auto px-4 sm:px-6">
        <div className="flex items-center justify-between h-14">
          {/* Logo */}
          <button
            onClick={onHome}
            className="flex items-center gap-2 font-extrabold text-xl text-red-600 hover:text-red-700 transition-colors"
          >
            <span className="text-2xl">📄</span>
            <span>MANO <span className="text-gray-800">PDF TOOLS</span></span>
          </button>

          {/* Desktop Nav */}
          <nav className="hidden lg:flex items-center gap-1">
            {menuGroups.map((group) => (
              <div
                key={group.label}
                className="relative"
                onMouseEnter={() => setActiveDropdown(group.label)}
                onMouseLeave={() => setActiveDropdown(null)}
              >
                <button className="flex items-center gap-1 px-3 py-2 text-sm font-medium text-gray-700 hover:text-red-600 hover:bg-red-50 rounded-md transition-colors">
                  {group.label}
                  <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 9l-7 7-7-7" />
                  </svg>
                </button>
                {activeDropdown === group.label && (
                  <div className="absolute top-full left-0 mt-0 w-56 bg-white border border-gray-200 rounded-lg shadow-xl z-50 py-1">
                    {group.items.map((tool) => (
                      (() => {
                        const localizedTool = getToolText(locale, tool);
                        return (
                      <button
                        key={tool.id}
                        onClick={() => { onToolSelect(tool); setActiveDropdown(null); }}
                        className="w-full flex items-center gap-3 px-4 py-2.5 text-sm text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors text-left"
                      >
                        <span className="text-base">{tool.icon}</span>
                        <span>{localizedTool.name}</span>
                      </button>
                        );
                      })()
                    ))}
                  </div>
                )}
              </div>
            ))}
          </nav>

          {/* Right actions */}
          <div className="hidden lg:flex items-center gap-3">
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="text-sm border border-gray-300 rounded-md px-2 py-1.5 text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
              aria-label={tr('Langue', 'Language', 'اللغة')}
            >
              {locales.filter((item) => item.code === 'fr' || item.code === 'en').map((item) => (
                <option key={item.code} value={item.code}>{item.label}</option>
              ))}
            </select>
          </div>

          {/* Mobile hamburger */}
          <button
            className="lg:hidden p-2 rounded-md text-gray-600 hover:text-red-600 hover:bg-red-50"
            onClick={() => setMenuOpen(!menuOpen)}
          >
            {menuOpen ? (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" />
              </svg>
            ) : (
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Menu */}
      {menuOpen && (
        <div className="lg:hidden border-t border-gray-200 bg-white max-h-[80vh] overflow-y-auto">
          <div className="px-4 py-3 border-b border-gray-100">
            <label className="block text-xs font-semibold text-gray-400 uppercase tracking-wider mb-1">
              {tr('Langue', 'Language', 'اللغة')}
            </label>
            <select
              value={locale}
              onChange={(e) => setLocale(e.target.value as Locale)}
              className="w-full text-sm border border-gray-300 rounded-md px-2 py-2 text-gray-700 bg-white focus:outline-none focus:ring-2 focus:ring-red-500"
              aria-label={tr('Langue', 'Language', 'اللغة')}
            >
              {locales.filter((item) => item.code === 'fr' || item.code === 'en').map((item) => (
                <option key={item.code} value={item.code}>{item.label}</option>
              ))}
            </select>
          </div>
          {menuGroups.map((group) => (
            <div key={group.label} className="border-b border-gray-100">
              <div className="px-4 py-2 text-xs font-semibold text-gray-400 uppercase tracking-wider bg-gray-50">
                {group.label}
              </div>
              {group.items.map((tool) => (
                (() => {
                  const localizedTool = getToolText(locale, tool);
                  return (
                <button
                  key={tool.id}
                  onClick={() => { onToolSelect(tool); setMenuOpen(false); }}
                  className="w-full flex items-center gap-3 px-4 py-3 text-sm text-gray-700 hover:bg-red-50 hover:text-red-600 transition-colors text-left"
                >
                  <span>{tool.icon}</span>
                  <span>{localizedTool.name}</span>
                </button>
                  );
                })()
              ))}
            </div>
          ))}
        </div>
      )}
    </header>
  );
};

export default Navbar;
