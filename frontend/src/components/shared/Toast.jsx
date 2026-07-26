import React from 'react';
import { useToast } from '../../context/ToastContext';
import { CheckCircle, XCircle, Info, AlertTriangle } from 'lucide-react';

const Toast = () => {
  const { toasts } = useToast();

  if (toasts.length === 0) {
    return null;
  }

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col space-y-2">
      {toasts.map(toast => (
        <div key={toast.id} className="flex w-64 items-start space-x-3 rounded-lg border p-4 shadow-lg">
          <div className="flex-shrink-0 flex h-5 w-5 items-center justify-center">
            {toast.type === 'success' && <CheckCircle className="h-5 w-5 text-green-500" />}
            {toast.type === 'error' && <XCircle className="h-5 w-5 text-red-500" />}
            {toast.type === 'info' && <Info className="h-5 w-5 text-blue-500" />}
            {toast.type === 'warning' && <AlertTriangle className="h-5 w-5 text-yellow-500" />}
          </div>
          <div>
            <p className="text-sm font-medium text-left">{toast.message}</p>
            <button className="ml-1 flex h-4 w-4 items-center justify-center rounded-full hover:bg-gray-200"
              onClick={() => {
                // Remove toast by ID - we'd need a removeToast function in context
                // For now, we'll rely on the auto-remove timeout
              }}
            >
              <XCircle className="h-3 w-3 text-gray-400" />
            </button>
          </div>
        </div>
      ))}
    </div>
  );
};

export default Toast;