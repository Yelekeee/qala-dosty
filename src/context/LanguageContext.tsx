
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
    createContext,
    ReactNode,
    useContext,
    useEffect,
    useState,
} from 'react';

export type Language = 'kk' | 'ru';

interface LanguageContextType {
  language: Language;
  setLanguage: (language: Language) => Promise<void>;
  isReady: boolean;
}

const LANGUAGE_STORAGE_KEY = 'qala_dosty_language';

const LanguageContext = createContext<LanguageContextType | undefined>(
  undefined
);

interface LanguageProviderProps {
  children: ReactNode;
}

export function LanguageProvider({ children }: LanguageProviderProps) {
  const [language, setCurrentLanguage] = useState<Language>('kk');
  const [isReady, setIsReady] = useState(false);

  useEffect(() => {
    const loadLanguage = async () => {
      try {
        const savedLanguage = await AsyncStorage.getItem(
          LANGUAGE_STORAGE_KEY
        );

        if (savedLanguage === 'kk' || savedLanguage === 'ru') {
          setCurrentLanguage(savedLanguage);
        }
      } catch (error) {
        console.log('Тілді жүктеу қатесі:', error);
      } finally {
        setIsReady(true);
      }
    };

    loadLanguage();
  }, []);

  const setLanguage = async (newLanguage: Language) => {
    setCurrentLanguage(newLanguage);

    try {
      await AsyncStorage.setItem(LANGUAGE_STORAGE_KEY, newLanguage);
    } catch (error) {
      console.log('Тілді сақтау қатесі:', error);
    }
  };

  return (
    <LanguageContext.Provider
      value={{ language, setLanguage, isReady }}
    >
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  const context = useContext(LanguageContext);

  if (!context) {
    throw new Error(
      'useLanguage LanguageProvider ішінде қолданылуы керек'
    );
  }

  return context;
}
