import { AlertCircle } from 'lucide-react';

interface NotFoundPageProps {
  onNavigate: (path: string) => void;
}

export function NotFoundPage({ onNavigate }: NotFoundPageProps) {
  return (
    <div className="mx-auto max-w-md rounded-2xl border border-[#DCE6DF] bg-white p-8 text-center shadow-xs">
      <AlertCircle className="mx-auto h-10 w-10 text-[#D99B16]" />
      <h1 className="mt-3 font-display text-2xl font-bold text-[#0F3D2E]">404 · Page Not Found</h1>
      <p className="mt-2 text-xs text-[#4E685C]">
        The pitch you&apos;re looking for doesn&apos;t exist. Jump back into the live match!
      </p>
      <button
        type="button"
        onClick={() => onNavigate('/')}
        className="mt-5 rounded-xl bg-[#149A5B] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#0F7E4A]"
      >
        Go to Live Match Centre
      </button>
    </div>
  );
}
