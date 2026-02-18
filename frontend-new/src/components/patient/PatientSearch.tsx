import { useState } from 'react';
import { Search, UserPlus, SlidersHorizontal } from 'lucide-react';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { motion, AnimatePresence } from 'framer-motion';

interface PatientSearchProps {
  onSearch: (query: string) => void;
  onAddPatient: () => void;
}

export function PatientSearch({ onSearch, onAddPatient }: PatientSearchProps) {
  const [isFilterOpen, setIsFilterOpen] = useState(false);

  return (
    <div className="space-y-4">
      <div className="flex flex-col md:flex-row gap-4">
        <div className="relative flex-1 group">
          <Search className="absolute left-4 top-1/2 -translate-y-1/2 w-5 h-5 text-slate-400 group-focus-within:text-blue-500 transition-colors" />
          <Input
            className="pl-12 h-14 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 rounded-2xl shadow-sm focus:ring-4 focus:ring-blue-500/10 transition-all text-lg"
            placeholder="Search by name, email, or patient ID..."
            onChange={(e) => onSearch(e.target.value)}
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant="ghost"
            onClick={() => setIsFilterOpen(!isFilterOpen)}
            className={`h-14 px-6 rounded-2xl font-bold gap-2 border border-slate-200 dark:border-slate-800 transition-all ${isFilterOpen ? 'bg-blue-50 text-blue-600 border-blue-200' : 'bg-white dark:bg-slate-900'}`}
          >
            <SlidersHorizontal className="w-5 h-5" />
            Filters
          </Button>
          <Button
            onClick={onAddPatient}
            className="h-14 px-8 rounded-2xl bg-blue-600 hover:bg-blue-700 text-white font-bold gap-2 shadow-lg shadow-blue-500/20 active:scale-95 transition-all"
          >
            <UserPlus className="w-5 h-5" />
            New Patient
          </Button>
        </div>
      </div>

      <AnimatePresence>
        {isFilterOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            className="overflow-hidden"
          >
            <div className="p-6 bg-slate-50 dark:bg-slate-900/50 rounded-2xl border border-slate-100 dark:border-slate-800 grid grid-cols-1 md:grid-cols-3 gap-6">
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                  Status
                </label>
                <select className="w-full h-11 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 font-medium focus:ring-2 focus:ring-blue-500 outline-none">
                  <option>All Statuses</option>
                  <option>Active</option>
                  <option>Inactive</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                  Sort By
                </label>
                <select className="w-full h-11 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 font-medium focus:ring-2 focus:ring-blue-500 outline-none">
                  <option>Recently Visited</option>
                  <option>A-Z</option>
                  <option>Patient ID</option>
                </select>
              </div>
              <div className="space-y-2">
                <label className="text-sm font-bold text-slate-500 uppercase tracking-wider">
                  Last Visit
                </label>
                <select className="w-full h-11 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl px-4 font-medium focus:ring-2 focus:ring-blue-500 outline-none">
                  <option>Any Time</option>
                  <option>This Week</option>
                  <option>This Month</option>
                  <option>This Year</option>
                </select>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
