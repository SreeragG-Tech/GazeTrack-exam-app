import React from 'react';
import ExamDashboard from './components/ExamDashboard';

export default function App() {
  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex flex-col font-sans antialiased relative">
      {/* Dynamic Background Accents */}
      <div className="absolute top-0 left-0 right-0 h-96 bg-gradient-to-b from-emerald-950/15 to-transparent pointer-events-none z-0"></div>

      {/* Main Content Area */}
      <main className="relative z-10 flex-grow max-w-7xl w-full mx-auto px-4 sm:px-6 py-4 flex flex-col gap-4">
        <ExamDashboard />
      </main>
    </div>
  );
}
