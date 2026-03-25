import { motion, AnimatePresence } from 'framer-motion';
import { Home, Users, FileText, Settings, X, ChevronRight, BookTemplate, Shield, Package, Languages, Activity, Activity as Pulse } from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { cn } from '@/lib/utils/cn';

interface SidebarProps {
  isOpen: boolean;
  onClose: () => void;
}

import { useAuthStore } from '@/lib/store/authStore';

const menuItems = [
  { icon: Home, label: 'Dashboard', path: '/dashboard' },
  { icon: Users, label: 'Patients', path: '/dashboard/patients' },
  { icon: Shield, label: 'Dentists', path: '/dashboard/dentists' },
  { icon: FileText, label: 'New Note', path: '/notes/new' },
  { icon: BookTemplate, label: 'Templates', path: '/dashboard/templates' },
  { icon: Settings, label: 'Preferences', path: '/dashboard/preferences' },
];

const adminItems = [
  { icon: Shield, label: 'User Management', path: '/admin/users' },
  { icon: Shield, label: 'Admin Management', path: '/admin/admins' },
  { icon: Package, label: 'Product Catalog', path: '/admin/products' },
  { icon: Languages, label: 'Vocabularies', path: '/admin/vocabulary' },
  { icon: FileText, label: 'Placeholders', path: '/admin/placeholders' },
  { icon: Activity, label: 'Template Wizard', path: '/admin/template-wizard' },
  { icon: Activity, label: 'System Analytics', path: '/admin/analytics' },
  { icon: Pulse, label: 'Uptime & Health', path: '/admin/monitoring' },
];

const ADMIN_ROLES = ['Super Admin', 'Support Staff', 'Content Manager', 'Billing Manager'];

export function Sidebar({ isOpen, onClose }: SidebarProps) {
  const user = useAuthStore((state) => state.user);
  const isSidebarAdmin = user?.role && ADMIN_ROLES.includes(user.role);

  return (
    <>
      {/* Mobile Overlay */}
      <AnimatePresence>
        {isOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
            className="fixed inset-0 bg-black/50 z-40 md:hidden"
          />
        )}
      </AnimatePresence>

      {/* Sidebar */}
      <motion.aside
        initial={{ x: -280 }}
        animate={{ x: isOpen ? 0 : -280 }}
        transition={{ type: 'spring', damping: 25, stiffness: 200 }}
        className={cn(
          'fixed left-0 top-0 h-full w-64 bg-white border-r border-gray-200 z-50',
          'md:sticky md:top-16 md:h-[calc(100vh-4rem)] md:translate-x-0'
        )}
      >
        {/* Close Button (Mobile) */}
        <div className="flex items-center justify-between p-4 border-b border-gray-200 md:hidden">
          <span className="text-lg font-semibold text-gray-900">Menu</span>
          <button onClick={onClose} className="p-2 rounded-md hover:bg-gray-100 transition-colors">
            <X className="w-5 h-5 text-gray-700" />
          </button>
        </div>

        {/* Navigation */}
        <nav className="p-4 space-y-6">
          <div className="space-y-1">
            <p className="px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Main Menu</p>
            {menuItems.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                onClick={() => onClose()}
                className={({ isActive }) =>
                  cn(
                    'flex items-center gap-3 px-3 py-2 rounded-md transition-all group',
                    isActive ? 'bg-blue-50 text-blue-600' : 'text-gray-700 hover:bg-gray-100'
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    <item.icon className={cn('w-5 h-5', isActive && 'text-blue-600')} />
                    <span className="flex-1">{item.label}</span>
                    <ChevronRight
                      className={cn(
                        'w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity',
                        isActive && 'opacity-100'
                      )}
                    />
                  </>
                )}
              </NavLink>
            ))}
          </div>

          {/* Admin Menu (Only for Admins) */}
          {isSidebarAdmin && (
            <div className="space-y-1">
              <p className="px-3 text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2">Administration</p>
              {adminItems.map((item) => (
                <NavLink
                  key={item.path}
                  to={item.path}
                  onClick={() => onClose()}
                  className={({ isActive }) =>
                    cn(
                      'flex items-center gap-3 px-3 py-2 rounded-md transition-all group',
                      isActive ? 'bg-orange-50 text-orange-600' : 'text-gray-700 hover:bg-gray-100'
                    )
                  }
                >
                  {({ isActive }) => (
                    <>
                      <item.icon className={cn('w-5 h-5', isActive && 'text-orange-600')} />
                      <span className="flex-1">{item.label}</span>
                      <ChevronRight
                        className={cn(
                          'w-4 h-4 opacity-0 group-hover:opacity-100 transition-opacity',
                          isActive && 'opacity-100'
                        )}
                      />
                    </>
                  )}
                </NavLink>
              ))}
            </div>
          )}
        </nav>
      </motion.aside>
    </>
  );
}
