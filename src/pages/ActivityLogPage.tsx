import React, { useEffect, useState } from 'react';
import { History } from 'lucide-react';
import { db } from '../db/database';
import type { ActivityLog } from '../types/models';

export const ActivityLogPage: React.FC = () => {
  const [logs, setLogs] = useState<ActivityLog[]>([]);

  useEffect(() => {
    db.activity_logs.orderBy('createdAt').reverse().limit(200).toArray().then(setLogs);
  }, []);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Activity Log</h1>
        <p className="text-sm text-slate-500">Local audit trail of administrative & financial actions</p>
      </div>

      <div className="bg-white rounded-xl border border-slate-200 shadow-sm overflow-hidden">
        {logs.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-500 flex flex-col items-center gap-2">
            <History className="w-8 h-8 text-slate-300" />
            No activity recorded yet.
          </div>
        ) : (
          <div className="divide-y divide-slate-100">
            {logs.map((log) => (
              <div key={log.id} className="px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
                <div>
                  <span className="inline-block px-2 py-0.5 text-[10px] font-bold uppercase bg-slate-100 text-slate-700 rounded mr-2">
                    {log.action}
                  </span>
                  <span className="text-sm text-slate-800">{log.summary}</span>
                </div>
                <span className="text-xs text-slate-400">
                  {new Date(log.createdAt).toLocaleString()}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
