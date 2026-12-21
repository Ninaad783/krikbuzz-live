import { AlertCircle } from 'lucide-react';

interface NotFoundPageProps {
  onNavigate: (path: string) => void;
}

export function NotFoundPage({ onNavigate }: NotFoundPageProps) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-slate-800 bg-slate-900/80 p-8 text-center">
      <AlertCircle className="mx-auto h-10 w-10 text-orange-400" />
      <h1 className="mt-3 font-display text-2xl font-bold text-white">404 · Page Not Found</h1>
      <p className="mt-2 text-xs text-slate-400">
        The pitch you&apos;re looking for doesn&apos;t exist. Jump back into the live match!
      </p>
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="mt-5 rounded-xl bg-emerald-500 px-5 py-2.5 text-xs font-semibold text-slate-950 hover:bg-emerald-400"
      >
        Go to Live Match Centre
      </button>
    </div>
  );
}
