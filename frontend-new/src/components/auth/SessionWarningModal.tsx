import { Modal } from '../ui/modal';
import { Button } from '../ui/button';
import { AlertTriangle } from 'lucide-react';

interface SessionWarningModalProps {
  isOpen: boolean;
  timeRemaining: number;
  onExtend: () => void;
  onLogout: () => void;
}

export function SessionWarningModal({
  isOpen,
  timeRemaining,
  onExtend,
  onLogout,
}: SessionWarningModalProps) {
  const minutes = Math.floor(timeRemaining / 60);
  const seconds = timeRemaining % 60;

  return (
    <Modal
      isOpen={isOpen}
      onClose={onExtend}
      title="Session Expiring Soon"
      size="sm"
      showCloseButton={false}
    >
      <div className="text-center">
        <AlertTriangle className="w-12 h-12 text-yellow-500 mx-auto mb-4" />
        <p className="text-gray-700 mb-4">
          Your session will expire in{' '}
          <span className="font-bold text-red-600">
            {minutes}:{seconds.toString().padStart(2, '0')}
          </span>
        </p>
        <p className="text-sm text-gray-600 mb-6">
          For your security, you'll be logged out due to inactivity.
        </p>
        <div className="flex gap-3 justify-center">
          <Button variant="outline" onClick={onLogout}>
            Logout Now
          </Button>
          <Button onClick={onExtend}>Stay Logged In</Button>
        </div>
      </div>
    </Modal>
  );
}
