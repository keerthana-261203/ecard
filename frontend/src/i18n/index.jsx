import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import english from './en.js';
import tamil from './ta.js';

const resources = { en: english, ta: tamil };
const textSources = new WeakMap();
const attributeSources = new WeakMap();
const LanguageContext = createContext(null);
export const translateText = (text, language = 'en') => resources[language]?.[String(text).trim()] || String(text);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    try { return localStorage.getItem('ecard-language') === 'ta' ? 'ta' : 'en'; }
    catch { return 'en'; }
  });
  const setLanguage = value => setLanguageState(value === 'ta' ? 'ta' : 'en');
  const context = useMemo(() => ({ language, setLanguage }), [language]);
  useEffect(() => {
    document.documentElement.lang = language === 'ta' ? 'ta' : 'en';
    try { localStorage.setItem('ecard-language', language); } catch { /* preference is optional */ }
  }, [language]);
  return <LanguageContext.Provider value={context}>
    {children}
    <TranslationObserver language={language}/>
  </LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error('useLanguage must be used inside LanguageProvider.');
  return context;
}

export function LanguageSelector() {
  const { language, setLanguage } = useLanguage();
  const [open, setOpen] = useState(false);
  const current = language === 'ta' ? '\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD' : 'English';
  return <div className="language-selector" onBlur={event => { if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false); }}>
    <button type="button" className="language-selector-trigger" aria-label="Language" aria-haspopup="listbox" aria-expanded={open} onClick={() => setOpen(value => !value)}>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="17" height="17" fill="none" stroke="currentColor" strokeWidth="1.6"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a15 15 0 0 1 0 18M12 3a15 15 0 0 0 0 18"/></svg>
      <span>{current}</span><svg className="language-chevron" aria-hidden="true" viewBox="0 0 16 16"><path d="m3.5 5.75 4.5 4.5 4.5-4.5"/></svg>
    </button>
    {open && <div className="language-selector-menu" role="listbox" aria-label="Language">
      <button type="button" role="option" aria-selected={language === 'en'} className={language === 'en' ? 'selected' : ''} onClick={() => { setLanguage('en'); setOpen(false); }}>English</button>
      <button type="button" role="option" aria-selected={language === 'ta'} className={language === 'ta' ? 'selected' : ''} onClick={() => { setLanguage('ta'); setOpen(false); }}>{'\u0BA4\u0BAE\u0BBF\u0BB4\u0BCD'}</button>
    </div>}
  </div>;
}

function TranslationObserver({ language }) {
  useEffect(() => {
    const root = document.body;
    const excludedUserContent = element => element?.closest?.('[data-user-content],script,style');
    const localizeText = node => {
      const parent = node.parentElement;
      if (!parent || excludedUserContent(parent) || parent.closest('textarea,input')) return;
      const current = node.nodeValue;
      const previous = textSources.get(node);
      const source = previous && current === previous.rendered ? previous.source : current;
      const trimmed = source.trim();
      if (!trimmed) return;
      const localized = resources[language]?.[trimmed] || trimmed;
      const replacement = source.replace(trimmed, localized);
      textSources.set(node, { source, rendered: replacement });
      if (node.nodeValue !== replacement) node.nodeValue = replacement;
    };
    const localizeAttributes = element => {
      if (excludedUserContent(element)) return;
      for (const name of ['placeholder', 'title', 'aria-label', 'alt']) {
        if (!element.hasAttribute(name)) continue;
        let values = attributeSources.get(element);
        if (!values) { values = new Map(); attributeSources.set(element, values); }
        const current = element.getAttribute(name);
        const previous = values.get(name);
        const source = previous && current === previous.rendered ? previous.source : current;
        const localized = resources[language]?.[source.trim()] || source;
        values.set(name, { source, rendered: localized });
        if (current !== localized) element.setAttribute(name, localized);
      }
    };
    const scan = node => {
      if (node.nodeType === Node.TEXT_NODE) { localizeText(node); return; }
      if (node.nodeType !== Node.ELEMENT_NODE && node !== root) return;
      if (node.nodeType === Node.ELEMENT_NODE) localizeAttributes(node);
      const walker = document.createTreeWalker(node, NodeFilter.SHOW_TEXT);
      while (walker.nextNode()) localizeText(walker.currentNode);
      if (node.querySelectorAll) node.querySelectorAll('[placeholder],[title],[aria-label],[alt]').forEach(localizeAttributes);
    };
    scan(root);
    const observer = new MutationObserver(records => {
      for (const record of records) {
        if (record.type === 'characterData') localizeText(record.target);
        else if (record.type === 'attributes') localizeAttributes(record.target);
        else record.addedNodes.forEach(scan);
      }
    });
    observer.observe(root, { subtree: true, childList: true, characterData: true, attributes: true, attributeFilter: ['placeholder', 'title', 'aria-label', 'alt'] });
    return () => observer.disconnect();
  }, [language]);
  return null;
}
