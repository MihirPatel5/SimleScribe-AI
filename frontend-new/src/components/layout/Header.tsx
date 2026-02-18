import { motion } from 'framer-motion';
import { Menu, User, LogOut } from 'lucide-react';
import { useState } from 'react';
import { StaticLogo } from '../shared/AnimatedLogo';

interface HeaderProps {
  onMenuClick?: () => void;
  onLogout?: () => void;
  userName?: string;
  showMenuButton?: boolean;
}

export function Header({ onMenuClick, onLogout, userName, showMenuButton = true }: HeaderProps) {
  const [showUserMenu, setShowUserMenu] = useState(false);

  return (
    <motion.header
      initial={{ y: -100 }}
      animate={{ y: 0 }}
      transition={{ duration: 0.3 }}
      className="bg-white border-b border-gray-200 sticky top-0 z-40 shadow-sm"
    >
      <div className="flex items-center justify-between h-16 px-4 md:px-6">
        {/* Left: Menu + Logo */}
        <div className="flex items-center gap-4">
          {showMenuButton && (
            <button
              onClick={onMenuClick}
              className="p-2 rounded-md hover:bg-gray-100 transition-colors md:hidden"
            >
              <Menu className="w-6 h-6 text-gray-700" />
            </button>
          )}
          <div className="flex items-center gap-2">
            <StaticLogo size="sm" />
            <span className="text-xl font-bold text-gray-900">SmileScribe AI</span>
          </div>
        </div>

        {/* Right: User Menu */}
        <div className="relative">
          <button
            onClick={() => setShowUserMenu(!showUserMenu)}
            className="flex items-center gap-2 p-2 rounded-md hover:bg-gray-100 transition-colors"
          >
            <User className="w-5 h-5 text-gray-700" />
            {userName && <span className="hidden md:inline text-sm text-gray-700">{userName}</span>}
          </button>

          {/* Dropdown Menu */}
          {showUserMenu && (
            <>
              <div className="fixed inset-0 z-40" onClick={() => setShowUserMenu(false)} />
              <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="absolute right-0 mt-2 w-48 bg-white rounded-lg shadow-lg border border-gray-200 z-50"
              >
                <div className="p-2">
                  <button
                    onClick={() => {
                      setShowUserMenu(false);
                      onLogout?.();
                    }}
                    className="w-full flex items-center gap-2 px-3 py-2 text-sm text-gray-700 hover:bg-gray-100 rounded-md transition-colors"
                  >
                    <LogOut className="w-4 h-4" />
                    Logout
                  </button>
                </div>
              </motion.div>
            </>
          )}
        </div>
      </div>
    </motion.header>
  );
}
