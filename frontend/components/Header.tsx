'use client';

import { getUserId } from '@/lib/api';
import { useEffect, useState } from 'react';

export default function Header() {
  const [userId, setUserId] = useState<string>('');

  useEffect(() => {
    setUserId(getUserId());
  }, []);

  return (
    <header className="bg-white border-b border-tissue-border shadow-sm">
      <div className="container mx-auto px-4 py-5">
        <div className="flex items-center justify-between">
          <div>
            <h1 className="text-2xl font-bold text-tissue-dark">Radiology Image Viewer</h1>
            <p className="text-sm text-tissue-primary font-medium">UPenn Tissue Lab</p>
          </div>
          <div className="text-right">
            <p className="text-xs text-gray-500 mb-1">Session ID</p>
            <p className="text-xs font-mono bg-tissue-light px-3 py-1.5 rounded-md border border-tissue-border text-tissue-dark">
              {userId}
            </p>
          </div>
        </div>
      </div>
    </header>
  );
}
