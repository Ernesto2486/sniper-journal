"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { dictionaries, languageStorageKey, type Language } from "@/lib/i18n";

type LanguageContextValue = {
  language: Language;
  setLanguage: (language: Language) => void;
};

const LanguageContext = createContext<LanguageContextValue | null>(null);
const translatedAttributes = ["placeholder", "title", "aria-label", "alt"];
const textRecords = new WeakMap<Text, { source: string; rendered: string }>();
const attributeRecords = new WeakMap<Element, Map<string, { source: string; rendered: string }>>();

function isLanguage(value: string | null): value is Language {
  return value === "en" || value === "es";
}

function applyTranslations(root: Node, language: Language) {
  const dictionary = dictionaries[language];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  let node: Node | null = walker.currentNode;

  while (node) {
    if (node.nodeType === Node.TEXT_NODE) {
      const textNode = node as Text;
      const parent = textNode.parentElement;
      if (
        !parent ||
        parent.closest("[data-i18n-skip],script,style,noscript")
      ) {
        node = walker.nextNode();
        continue;
      }

      const record = textRecords.get(textNode) ?? { source: textNode.data, rendered: textNode.data };
      if (textNode.data !== record.rendered) record.source = textNode.data;
      const trimmed = record.source.trim();
      const translated = dictionary[trimmed];
      const rendered = translated ? record.source.replace(trimmed, translated) : record.source;
      if (translated && parent.tagName === "OPTION" && !parent.hasAttribute("value")) {
        const option = parent as HTMLOptionElement;
        option.setAttribute("value", option.value);
      }
      record.rendered = rendered;
      textRecords.set(textNode, record);
      if (textNode.data !== rendered) textNode.data = rendered;
    } else if (node.nodeType === Node.ELEMENT_NODE) {
      const element = node as Element;
      if (!element.closest("[data-i18n-skip]")) {
        const records = attributeRecords.get(element) ?? new Map<string, { source: string; rendered: string }>();
        for (const attribute of translatedAttributes) {
          const current = element.getAttribute(attribute);
          if (current === null) continue;
          const record = records.get(attribute) ?? { source: current, rendered: current };
          if (current !== record.rendered) record.source = current;
          record.rendered = dictionary[record.source] ?? record.source;
          records.set(attribute, record);
          if (current !== record.rendered) element.setAttribute(attribute, record.rendered);
        }
        attributeRecords.set(element, records);
      }
    }

    node = walker.nextNode();
  }
}

export function LanguageProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>("en");
  const activeLanguage = useRef<Language>("en");

  const setLanguage = useCallback((next: Language) => {
    window.localStorage.setItem(languageStorageKey, next);
    activeLanguage.current = next;
    setLanguageState(next);
    document.documentElement.lang = next;
    applyTranslations(document.body, next);
  }, []);

  useEffect(() => {
    const stored = window.localStorage.getItem(languageStorageKey);
    const initial: Language = isLanguage(stored) ? stored : "en";
    activeLanguage.current = initial;
    setLanguageState(initial);
    document.documentElement.lang = initial;
    applyTranslations(document.body, initial);

    const observer = new MutationObserver((mutations) => {
      for (const mutation of mutations) {
        if (mutation.type === "childList") {
          mutation.addedNodes.forEach((addedNode) => applyTranslations(addedNode, activeLanguage.current));
        } else if (mutation.type === "characterData" || mutation.type === "attributes") {
          applyTranslations(mutation.target, activeLanguage.current);
        }
      }
    });
    observer.observe(document.body, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: translatedAttributes });

    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    document.documentElement.lang = language;
    applyTranslations(document.body, language);
  }, [language]);

  const value = useMemo(() => ({ language, setLanguage }), [language, setLanguage]);
  return <LanguageContext.Provider value={value}>{children}</LanguageContext.Provider>;
}

export function useLanguage() {
  const context = useContext(LanguageContext);
  if (!context) throw new Error("useLanguage must be used within LanguageProvider");
  return context;
}
