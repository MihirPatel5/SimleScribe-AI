import { Card } from '@/components/ui/card';
import { Building2, ChevronRight, Plus } from 'lucide-react';
import { cn } from '@/lib/utils';
import { motion } from 'framer-motion';

import type { Workplace } from '@/lib/api/workplace';

interface WorkplaceSelectionProps {
  workplaces: Workplace[];
  onSelect: (workplace: Workplace) => void;
  onAdd: () => void;
  isLoading: boolean;
}

export const WorkplaceSelection: React.FC<WorkplaceSelectionProps> = ({ workplaces, onSelect, onAdd, isLoading: _isLoading }) => {

  return (
    <div className="space-y-6">
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        {workplaces.map((workplace, index) => (
          <motion.div
            key={`${workplace.id}-${index}`}
            whileHover={{ scale: 1.02 }}
            whileTap={{ scale: 0.98 }}
          >
            <Card
              onClick={() => onSelect(workplace)}
              className={cn(
                "p-6 cursor-pointer border-2 border-transparent hover:border-blue-500 transition-all group relative overflow-hidden",
                "bg-white/50 backdrop-blur-sm"
              )}
            >
              <div className="flex items-center gap-4">
                <div className="p-3 rounded-xl bg-blue-50 text-blue-600 group-hover:bg-blue-600 group-hover:text-white transition-colors">
                  <Building2 className="w-6 h-6" />
                </div>
                <div className="flex-1">
                  <h3 className="font-bold text-slate-900">{workplace.name}</h3>
                  <p className="text-sm text-slate-500">{workplace.notification_email || 'No email set'}</p>
                </div>
                <ChevronRight className="w-5 h-5 text-slate-300 group-hover:text-blue-500 transition-colors" />
              </div>
            </Card>
          </motion.div>
        ))}

        <motion.div whileHover={{ scale: 1.02 }} whileTap={{ scale: 0.98 }}>
          <Card
            onClick={onAdd}
            className="p-6 cursor-pointer border-2 border-dashed border-slate-200 hover:border-blue-500 hover:bg-blue-50/30 transition-all flex flex-col items-center justify-center gap-3 h-full min-h-[120px]"
          >
            <div className="p-2 rounded-full bg-slate-100 text-slate-400 group-hover:bg-blue-100 group-hover:text-blue-600">
              <Plus className="w-6 h-6" />
            </div>
            <span className="font-bold text-slate-600">Add New Workplace</span>
          </Card>
        </motion.div>
      </div>
    </div>
  );
};
