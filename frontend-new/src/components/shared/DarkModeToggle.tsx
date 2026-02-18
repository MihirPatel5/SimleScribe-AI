import { Moon, Sun } from 'lucide-react';
import { useUIStore } from '@/lib/store/uiStore';
import { motion } from 'framer-motion';

export function DarkModeToggle() {
  const { darkMode, toggleDarkMode } = useUIStore();

  return (
    <motion.button
      whileHover={{ scale: 1.05 }}
      whileTap={{ scale: 0.95 }}
      onClick={toggleDarkMode}
      className="p-2 rounded-md hover:bg-gray-100 dark:hover:bg-gray-800 transition-colors"
      aria-label="Toggle dark mode"
    >
      {darkMode ? (
        <Sun className="w-5 h-5 text-yellow-500" />
      ) : (
        <Moon className="w-5 h-5 text-gray-700" />
      )}
    </motion.button>
  );
}
